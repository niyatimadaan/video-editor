/**
 * Error Recovery Utilities
 * 
 * Provides error recovery strategies and retry mechanisms for the YouTube Video Editor.
 * Implements automatic recovery for transient failures and graceful degradation.
 */

import { errorLoggingService, ErrorContext } from '../services/errorLoggingService';

export interface RetryOptions {
  maxAttempts: number;
  baseDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
  retryableErrors?: string[];
  onRetry?: (attempt: number, error: Error) => void;
}

export interface CircuitBreakerOptions {
  failureThreshold: number;
  resetTimeout: number;
  monitoringPeriod: number;
}

export interface FallbackOptions<T> {
  fallbackValue?: T;
  fallbackFunction?: () => Promise<T> | T;
  logFallback?: boolean;
}

/**
 * Retry mechanism with exponential backoff
 */
export async function retryWithBackoff<T>(
  operation: () => Promise<T>,
  options: Partial<RetryOptions> = {},
  context: ErrorContext = {}
): Promise<T> {
  const {
    maxAttempts = 3,
    baseDelay = 1000,
    maxDelay = 10000,
    backoffMultiplier = 2,
    retryableErrors = ['NETWORK_ERROR', 'TIMEOUT_ERROR', 'RATE_LIMIT_EXCEEDED'],
    onRetry
  } = options;

  let lastError: Error = new Error('No attempts made');
  
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await operation();
      
      // Log successful retry if this wasn't the first attempt
      if (attempt > 1) {
        errorLoggingService.logInfo(
          `Operation succeeded after ${attempt} attempts`,
          {
            ...context,
            operation: context.operation || 'retry_operation',
            additionalData: {
              ...context.additionalData,
              attempt,
              maxAttempts
            }
          },
          'RETRY_SUCCESS'
        );
      }
      
      return result;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      
      // Check if error is retryable
      const errorCode = (lastError as any).code || 'UNKNOWN_ERROR';
      const isRetryable = retryableErrors.includes(errorCode) || 
                         errorLoggingService.isRetryable(errorCode);
      
      // Don't retry if not retryable or if this was the last attempt
      if (!isRetryable || attempt === maxAttempts) {
        errorLoggingService.logError(
          lastError,
          {
            ...context,
            operation: context.operation || 'retry_operation',
            additionalData: {
              ...context.additionalData,
              attempt,
              maxAttempts,
              retryable: isRetryable
            }
          },
          errorCode,
          'retry'
        );
        break;
      }
      
      // Calculate delay with exponential backoff
      const delay = Math.min(
        baseDelay * Math.pow(backoffMultiplier, attempt - 1),
        maxDelay
      );
      
      // Log retry attempt
      errorLoggingService.logWarning(
        `Operation failed, retrying in ${delay}ms (attempt ${attempt}/${maxAttempts})`,
        {
          ...context,
          operation: context.operation || 'retry_operation',
          additionalData: {
            ...context.additionalData,
            attempt,
            maxAttempts,
            delay,
            errorCode
          }
        },
        'RETRY_ATTEMPT'
      );
      
      // Call retry callback if provided
      if (onRetry) {
        onRetry(attempt, lastError);
      }
      
      // Wait before retrying
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  
  throw lastError;
}

/**
 * Circuit breaker pattern implementation
 */
export class CircuitBreaker {
  private failures: number = 0;
  private lastFailureTime: number = 0;
  private state: 'CLOSED' | 'OPEN' | 'HALF_OPEN' = 'CLOSED';
  private options: CircuitBreakerOptions;
  private name: string;

  constructor(name: string, options: Partial<CircuitBreakerOptions> = {}) {
    this.name = name;
    this.options = {
      failureThreshold: 5,
      resetTimeout: 60000, // 1 minute
      monitoringPeriod: 300000, // 5 minutes
      ...options
    };
  }

  async execute<T>(
    operation: () => Promise<T>,
    context: ErrorContext = {}
  ): Promise<T> {
    if (this.state === 'OPEN') {
      if (Date.now() - this.lastFailureTime > this.options.resetTimeout) {
        this.state = 'HALF_OPEN';
        errorLoggingService.logInfo(
          `Circuit breaker ${this.name} transitioning to HALF_OPEN`,
          {
            ...context,
            operation: 'circuit_breaker',
            additionalData: {
              circuitBreakerName: this.name,
              state: this.state
            }
          },
          'CIRCUIT_BREAKER_HALF_OPEN'
        );
      } else {
        const error = new Error(`Circuit breaker ${this.name} is OPEN`);
        (error as any).code = 'CIRCUIT_BREAKER_OPEN';
        throw error;
      }
    }

    try {
      const result = await operation();
      
      // Reset on success
      if (this.state === 'HALF_OPEN') {
        this.reset();
        errorLoggingService.logInfo(
          `Circuit breaker ${this.name} reset to CLOSED after successful operation`,
          {
            ...context,
            operation: 'circuit_breaker',
            additionalData: {
              circuitBreakerName: this.name,
              state: this.state
            }
          },
          'CIRCUIT_BREAKER_RESET'
        );
      }
      
      return result;
    } catch (error) {
      this.recordFailure();
      
      errorLoggingService.logError(
        error instanceof Error ? error : new Error(String(error)),
        {
          ...context,
          operation: 'circuit_breaker',
          additionalData: {
            circuitBreakerName: this.name,
            state: this.state,
            failures: this.failures
          }
        },
        'CIRCUIT_BREAKER_FAILURE',
        'circuit_breaker'
      );
      
      throw error;
    }
  }

  private recordFailure(): void {
    this.failures++;
    this.lastFailureTime = Date.now();
    
    if (this.failures >= this.options.failureThreshold) {
      this.state = 'OPEN';
      errorLoggingService.logWarning(
        `Circuit breaker ${this.name} opened due to ${this.failures} failures`,
        {
          operation: 'circuit_breaker',
          additionalData: {
            circuitBreakerName: this.name,
            failures: this.failures,
            threshold: this.options.failureThreshold
          }
        },
        'CIRCUIT_BREAKER_OPEN'
      );
    }
  }

  private reset(): void {
    this.failures = 0;
    this.state = 'CLOSED';
  }

  getState(): { state: string; failures: number; lastFailureTime: number } {
    return {
      state: this.state,
      failures: this.failures,
      lastFailureTime: this.lastFailureTime
    };
  }
}

/**
 * Graceful degradation with fallback
 */
export async function withFallback<T>(
  primaryOperation: () => Promise<T>,
  fallbackOptions: FallbackOptions<T>,
  context: ErrorContext = {}
): Promise<T> {
  try {
    return await primaryOperation();
  } catch (error) {
    const errorCode = (error as any).code || 'UNKNOWN_ERROR';
    
    errorLoggingService.logWarning(
      `Primary operation failed, using fallback`,
      {
        ...context,
        operation: context.operation || 'fallback_operation',
        additionalData: {
          ...context.additionalData,
          errorCode,
          hasFallbackValue: fallbackOptions.fallbackValue !== undefined,
          hasFallbackFunction: fallbackOptions.fallbackFunction !== undefined
        }
      },
      'FALLBACK_USED'
    );
    
    if (fallbackOptions.fallbackFunction) {
      try {
        return await Promise.resolve(fallbackOptions.fallbackFunction());
      } catch (fallbackError) {
        errorLoggingService.logError(
          fallbackError instanceof Error ? fallbackError : new Error(String(fallbackError)),
          {
            ...context,
            operation: 'fallback_function'
          },
          'FALLBACK_ERROR',
          'fallback'
        );
        throw error; // Throw original error if fallback fails
      }
    }
    
    if (fallbackOptions.fallbackValue !== undefined) {
      return fallbackOptions.fallbackValue;
    }
    
    throw error;
  }
}

/**
 * Timeout wrapper with recovery
 */
export async function withTimeout<T>(
  operation: () => Promise<T>,
  timeoutMs: number,
  context: ErrorContext = {}
): Promise<T> {
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => {
      const error = new Error(`Operation timed out after ${timeoutMs}ms`);
      (error as any).code = 'TIMEOUT_ERROR';
      reject(error);
    }, timeoutMs);
  });

  try {
    return await Promise.race([operation(), timeoutPromise]);
  } catch (error) {
    if ((error as any).code === 'TIMEOUT_ERROR') {
      errorLoggingService.logError(
        error instanceof Error ? error : new Error(String(error)),
        {
          ...context,
          operation: context.operation || 'timeout_operation',
          additionalData: {
            ...context.additionalData,
            timeoutMs
          }
        },
        'TIMEOUT_ERROR',
        'timeout'
      );
    }
    throw error;
  }
}

/**
 * Bulk operation with partial failure handling
 */
export async function bulkOperationWithRecovery<T, R>(
  items: T[],
  operation: (item: T) => Promise<R>,
  options: {
    maxConcurrency?: number;
    continueOnError?: boolean;
    retryOptions?: Partial<RetryOptions>;
  } = {},
  context: ErrorContext = {}
): Promise<{
  successful: Array<{ item: T; result: R }>;
  failed: Array<{ item: T; error: Error }>;
}> {
  const {
    maxConcurrency = 5,
    continueOnError = true,
    retryOptions
  } = options;

  const successful: Array<{ item: T; result: R }> = [];
  const failed: Array<{ item: T; error: Error }> = [];
  
  // Process items in batches to control concurrency
  for (let i = 0; i < items.length; i += maxConcurrency) {
    const batch = items.slice(i, i + maxConcurrency);
    
    const batchPromises = batch.map(async (item) => {
      try {
        const itemOperation = () => operation(item);
        
        const result = retryOptions 
          ? await retryWithBackoff(itemOperation, retryOptions, {
              ...context,
              additionalData: {
                ...context.additionalData,
                batchIndex: Math.floor(i / maxConcurrency),
                itemIndex: items.indexOf(item)
              }
            })
          : await itemOperation();
        
        successful.push({ item, result });
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));
        failed.push({ item, error: err });
        
        errorLoggingService.logError(
          err,
          {
            ...context,
            operation: 'bulk_operation_item',
            additionalData: {
              ...context.additionalData,
              batchIndex: Math.floor(i / maxConcurrency),
              itemIndex: items.indexOf(item),
              continueOnError
            }
          },
          (err as any).code || 'BULK_OPERATION_ERROR',
          'bulk_operation'
        );
        
        if (!continueOnError) {
          throw err;
        }
      }
    });
    
    await Promise.all(batchPromises);
  }
  
  errorLoggingService.logInfo(
    `Bulk operation completed: ${successful.length} successful, ${failed.length} failed`,
    {
      ...context,
      operation: 'bulk_operation_summary',
      additionalData: {
        ...context.additionalData,
        totalItems: items.length,
        successfulCount: successful.length,
        failedCount: failed.length,
        successRate: (successful.length / items.length) * 100
      }
    },
    'BULK_OPERATION_COMPLETE'
  );
  
  return { successful, failed };
}

/**
 * Create a circuit breaker for a specific service
 */
export function createCircuitBreaker(
  serviceName: string,
  options?: Partial<CircuitBreakerOptions>
): CircuitBreaker {
  return new CircuitBreaker(serviceName, options);
}

/**
 * Default retry options for different operation types
 */
export const DEFAULT_RETRY_OPTIONS = {
  network: {
    maxAttempts: 3,
    baseDelay: 1000,
    maxDelay: 5000,
    backoffMultiplier: 2,
    retryableErrors: ['NETWORK_ERROR', 'TIMEOUT_ERROR', 'ECONNRESET', 'ENOTFOUND']
  },
  database: {
    maxAttempts: 2,
    baseDelay: 500,
    maxDelay: 2000,
    backoffMultiplier: 2,
    retryableErrors: ['DATABASE_CONNECTION_ERROR', 'TIMEOUT_ERROR']
  },
  youtube: {
    maxAttempts: 3,
    baseDelay: 2000,
    maxDelay: 10000,
    backoffMultiplier: 2,
    retryableErrors: ['YOUTUBE_API_LIMIT', 'NETWORK_ERROR', 'TIMEOUT_ERROR']
  },
  export: {
    maxAttempts: 2,
    baseDelay: 5000,
    maxDelay: 15000,
    backoffMultiplier: 2,
    retryableErrors: ['EXPORT_TIMEOUT', 'STORAGE_FULL']
  }
};