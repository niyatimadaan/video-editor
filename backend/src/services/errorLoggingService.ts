/**
 * Error Logging Service
 * 
 * Comprehensive error logging and user messaging system for the YouTube Video Editor.
 * Provides detailed error logging for debugging while showing user-friendly messages.
 */

import { writeFileSync, appendFileSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';

export interface ErrorContext {
  userId?: string;
  projectId?: string;
  operation?: string;
  requestId?: string;
  userAgent?: string;
  ip?: string;
  timestamp?: Date;
  additionalData?: Record<string, any>;
}

export interface LoggedError {
  id: string;
  timestamp: Date;
  level: 'error' | 'warn' | 'info' | 'debug';
  message: string;
  stack?: string;
  context: ErrorContext;
  userMessage: string;
  errorCode: string;
  retryable: boolean;
  category: string;
}

export interface UserFriendlyError {
  message: string;
  code: string;
  retryable: boolean;
  category: string;
  suggestions?: string[];
  recoveryActions?: string[];
}

class ErrorLoggingService {
  private logDirectory: string;
  private errorLogFile: string;
  private userMessageMap: Map<string, UserFriendlyError>;

  constructor() {
    this.logDirectory = join(process.cwd(), 'logs');
    this.errorLogFile = join(this.logDirectory, 'errors.log');
    this.userMessageMap = new Map();
    
    this.initializeLogDirectory();
    this.initializeUserMessages();
  }

  /**
   * Initialize log directory if it doesn't exist
   */
  private initializeLogDirectory(): void {
    if (!existsSync(this.logDirectory)) {
      mkdirSync(this.logDirectory, { recursive: true });
    }
  }

  /**
   * Initialize user-friendly error messages mapping
   */
  private initializeUserMessages(): void {
    // YouTube content errors
    this.userMessageMap.set('YOUTUBE_PRIVATE', {
      message: 'This video is private and cannot be accessed. Please use a public video.',
      code: 'YOUTUBE_PRIVATE',
      retryable: false,
      category: 'youtube_content',
      suggestions: [
        'Try a different YouTube video that is publicly available',
        'Check if the video owner has made it public'
      ]
    });

    this.userMessageMap.set('YOUTUBE_RESTRICTED', {
      message: 'This video has age restrictions or regional limitations. Please try a different video.',
      code: 'YOUTUBE_RESTRICTED',
      retryable: false,
      category: 'youtube_content',
      suggestions: [
        'Use a video without age restrictions',
        'Try a video available in your region'
      ]
    });

    this.userMessageMap.set('YOUTUBE_NOT_FOUND', {
      message: 'Video not found. The video may have been deleted or the URL is incorrect.',
      code: 'YOUTUBE_NOT_FOUND',
      retryable: false,
      category: 'youtube_content',
      suggestions: [
        'Check the YouTube URL for typos',
        'Verify the video still exists on YouTube'
      ]
    });

    // Network errors
    this.userMessageMap.set('NETWORK_ERROR', {
      message: 'Network connection issue. Please check your internet connection and try again.',
      code: 'NETWORK_ERROR',
      retryable: true,
      category: 'network',
      recoveryActions: [
        'Check your internet connection',
        'Wait a moment and try again',
        'Refresh the page if the problem persists'
      ]
    });

    this.userMessageMap.set('YOUTUBE_API_LIMIT', {
      message: 'YouTube service is temporarily unavailable due to high demand. Please try again in a few minutes.',
      code: 'YOUTUBE_API_LIMIT',
      retryable: true,
      category: 'network',
      recoveryActions: [
        'Wait 5-10 minutes before trying again',
        'Try with a different video temporarily'
      ]
    });

    // Validation errors
    this.userMessageMap.set('INVALID_URL_FORMAT', {
      message: 'Invalid YouTube URL format. Please provide a valid YouTube video link.',
      code: 'INVALID_URL_FORMAT',
      retryable: false,
      category: 'validation',
      suggestions: [
        'Use a URL like: https://www.youtube.com/watch?v=VIDEO_ID',
        'Copy the URL directly from YouTube'
      ]
    });

    this.userMessageMap.set('INVALID_PROJECT_DATA', {
      message: 'Project data is invalid or corrupted. Some changes may not be saved.',
      code: 'INVALID_PROJECT_DATA',
      retryable: true,
      category: 'validation',
      recoveryActions: [
        'Try refreshing the page',
        'Check if your recent changes are still there',
        'Contact support if the problem persists'
      ]
    });

    // Export errors
    this.userMessageMap.set('EXPORT_FAILED', {
      message: 'Video export failed. This might be due to complex effects or large file size.',
      code: 'EXPORT_FAILED',
      retryable: true,
      category: 'export',
      recoveryActions: [
        'Try exporting with lower quality settings',
        'Remove some effects and try again',
        'Ensure your project isn\'t too long or complex'
      ]
    });

    this.userMessageMap.set('EXPORT_TIMEOUT', {
      message: 'Export is taking longer than expected. Large projects may need more time.',
      code: 'EXPORT_TIMEOUT',
      retryable: true,
      category: 'export',
      recoveryActions: [
        'Wait a bit longer for the export to complete',
        'Try exporting a shorter segment first',
        'Consider reducing video quality or effects'
      ]
    });

    // Storage errors
    this.userMessageMap.set('STORAGE_FULL', {
      message: 'Storage space is running low. Some features may be limited.',
      code: 'STORAGE_FULL',
      retryable: false,
      category: 'storage',
      recoveryActions: [
        'Delete old projects you no longer need',
        'Export and download your videos to free up space',
        'Contact support if you need more storage'
      ]
    });

    // Database errors
    this.userMessageMap.set('DATABASE_ERROR', {
      message: 'Temporary database issue. Your work is safe, but some features may be unavailable.',
      code: 'DATABASE_ERROR',
      retryable: true,
      category: 'database',
      recoveryActions: [
        'Wait a moment and try again',
        'Refresh the page if needed',
        'Your project data is automatically backed up'
      ]
    });

    // Processing errors
    this.userMessageMap.set('VIDEO_PROCESSING_ERROR', {
      message: 'Video processing failed. This might be due to an unsupported format or corrupted source.',
      code: 'VIDEO_PROCESSING_ERROR',
      retryable: true,
      category: 'processing',
      recoveryActions: [
        'Try with a different YouTube video',
        'Check if the original video plays correctly on YouTube',
        'Simplify your timeline and try again'
      ]
    });

    // Generic fallback
    this.userMessageMap.set('INTERNAL_ERROR', {
      message: 'Something went wrong on our end. We\'re working to fix this issue.',
      code: 'INTERNAL_ERROR',
      retryable: true,
      category: 'system',
      recoveryActions: [
        'Try refreshing the page',
        'Wait a few minutes and try again',
        'Contact support if the problem continues'
      ]
    });
  }

  /**
   * Log an error with full context and return user-friendly message
   */
  logError(
    error: Error | string,
    context: ErrorContext = {},
    errorCode?: string,
    category: string = 'system'
  ): UserFriendlyError {
    const timestamp = new Date();
    const errorId = this.generateErrorId();
    
    // Extract error details
    const errorMessage = error instanceof Error ? error.message : error;
    const stack = error instanceof Error ? error.stack : undefined;
    
    // Determine error code
    let finalErrorCode = errorCode;
    if (!finalErrorCode && error instanceof Error) {
      // Try to extract code from error properties
      finalErrorCode = (error as any).code || 'INTERNAL_ERROR';
    }
    finalErrorCode = finalErrorCode || 'INTERNAL_ERROR';

    // Get user-friendly message
    const userFriendlyError = this.getUserFriendlyMessage(finalErrorCode, errorMessage);

    // Create logged error
    const loggedError: LoggedError = {
      id: errorId,
      timestamp,
      level: 'error',
      message: errorMessage,
      stack,
      context: {
        ...context,
        timestamp
      },
      userMessage: userFriendlyError.message,
      errorCode: finalErrorCode,
      retryable: userFriendlyError.retryable,
      category
    };

    // Write to log file
    this.writeToLogFile(loggedError);

    // Log to console in development
    if (process.env.NODE_ENV === 'development') {
      console.error(`[${errorId}] ${errorMessage}`, {
        code: finalErrorCode,
        context,
        stack
      });
    }

    return userFriendlyError;
  }

  /**
   * Log a warning with context
   */
  logWarning(
    message: string,
    context: ErrorContext = {},
    code: string = 'WARNING'
  ): void {
    const timestamp = new Date();
    const warningId = this.generateErrorId();

    const loggedWarning: LoggedError = {
      id: warningId,
      timestamp,
      level: 'warn',
      message,
      context: {
        ...context,
        timestamp
      },
      userMessage: message,
      errorCode: code,
      retryable: false,
      category: 'warning'
    };

    this.writeToLogFile(loggedWarning);

    if (process.env.NODE_ENV === 'development') {
      console.warn(`[${warningId}] ${message}`, context);
    }
  }

  /**
   * Log informational message
   */
  logInfo(
    message: string,
    context: ErrorContext = {},
    code: string = 'INFO'
  ): void {
    const timestamp = new Date();
    const infoId = this.generateErrorId();

    const loggedInfo: LoggedError = {
      id: infoId,
      timestamp,
      level: 'info',
      message,
      context: {
        ...context,
        timestamp
      },
      userMessage: message,
      errorCode: code,
      retryable: false,
      category: 'info'
    };

    this.writeToLogFile(loggedInfo);

    if (process.env.NODE_ENV === 'development') {
      console.info(`[${infoId}] ${message}`, context);
    }
  }

  /**
   * Get user-friendly error message
   */
  private getUserFriendlyMessage(errorCode: string, originalMessage: string): UserFriendlyError {
    const userMessage = this.userMessageMap.get(errorCode);
    
    if (userMessage) {
      return userMessage;
    }

    // Fallback for unknown error codes
    return {
      message: process.env.NODE_ENV === 'development' 
        ? `Development Error: ${originalMessage}` 
        : 'An unexpected error occurred. Please try again.',
      code: errorCode,
      retryable: true,
      category: 'unknown',
      recoveryActions: [
        'Try refreshing the page',
        'Wait a moment and try again',
        'Contact support if the problem persists'
      ]
    };
  }

  /**
   * Write error to log file
   */
  private writeToLogFile(loggedError: LoggedError): void {
    try {
      const logEntry = JSON.stringify({
        ...loggedError,
        timestamp: loggedError.timestamp.toISOString()
      }) + '\n';

      appendFileSync(this.errorLogFile, logEntry, 'utf8');
    } catch (writeError) {
      // Fallback to console if file writing fails
      console.error('Failed to write to log file:', writeError);
      console.error('Original error:', loggedError);
    }
  }

  /**
   * Generate unique error ID
   */
  private generateErrorId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `err_${timestamp}_${random}`;
  }

  /**
   * Get error recovery suggestions based on error code
   */
  getRecoveryStrategies(errorCode: string): string[] {
    const userMessage = this.userMessageMap.get(errorCode);
    return userMessage?.recoveryActions || [
      'Try refreshing the page',
      'Wait a moment and try again',
      'Contact support if the problem persists'
    ];
  }

  /**
   * Check if error is retryable
   */
  isRetryable(errorCode: string): boolean {
    const userMessage = this.userMessageMap.get(errorCode);
    return userMessage?.retryable ?? true;
  }

  /**
   * Get error category
   */
  getErrorCategory(errorCode: string): string {
    const userMessage = this.userMessageMap.get(errorCode);
    return userMessage?.category || 'unknown';
  }

  /**
   * Add custom user message mapping
   */
  addUserMessage(errorCode: string, userMessage: UserFriendlyError): void {
    this.userMessageMap.set(errorCode, userMessage);
  }

  /**
   * Get error statistics for monitoring
   */
  getErrorStats(): { [category: string]: number } {
    // In a production system, this would read from the log file
    // For now, return empty stats
    return {};
  }

  /**
   * Clean up old log files (for maintenance)
   */
  cleanupOldLogs(daysToKeep: number = 30): void {
    // Implementation would clean up log files older than specified days
    // This is a placeholder for the actual implementation
    console.log(`Cleaning up logs older than ${daysToKeep} days`);
  }
}

// Export singleton instance
export const errorLoggingService = new ErrorLoggingService();