/**
 * Enhanced Error Handler Middleware
 * 
 * Comprehensive error handling middleware that integrates with the error logging service
 * to provide detailed logging and user-friendly error responses.
 */

import { Request, Response, NextFunction } from 'express';
import { errorLoggingService, ErrorContext } from '../services/errorLoggingService';
import { ValidationError, YouTubeContentError, NetworkError } from '../types/validation';

export interface ErrorResponse {
  error: string;
  message: string;
  code: string;
  retryable: boolean;
  category: string;
  suggestions?: string[];
  recoveryActions?: string[];
  errorId?: string;
  timestamp: string;
}

/**
 * Enhanced global error handler with comprehensive logging and user messaging
 */
export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Skip if response already sent
  if (res.headersSent) {
    return next(err);
  }

  // Extract context from request
  const context: ErrorContext = {
    userId: req.body?.userId || req.query?.userId as string || 'anonymous',
    projectId: req.params?.id || req.body?.projectId,
    operation: `${req.method} ${req.path}`,
    requestId: req.headers['x-request-id'] as string,
    userAgent: req.headers['user-agent'],
    ip: req.ip || req.connection.remoteAddress,
    additionalData: {
      body: req.body,
      query: req.query,
      params: req.params
    }
  };

  let statusCode = 500;
  let errorCode = 'INTERNAL_ERROR';
  let category = 'system';

  // Determine error type and appropriate response
  if (err instanceof ValidationError) {
    statusCode = 400;
    errorCode = err.code;
    category = 'validation';
  } else if (err instanceof YouTubeContentError) {
    statusCode = 400;
    errorCode = err.code;
    category = 'youtube_content';
  } else if (err instanceof NetworkError) {
    statusCode = 503;
    errorCode = err.code;
    category = 'network';
  } else if (err.name === 'PrismaClientKnownRequestError') {
    statusCode = 400;
    errorCode = 'DATABASE_ERROR';
    category = 'database';
  } else if (err.name === 'PrismaClientUnknownRequestError') {
    statusCode = 500;
    errorCode = 'DATABASE_ERROR';
    category = 'database';
  } else if (err.message.includes('ENOENT')) {
    statusCode = 404;
    errorCode = 'FILE_NOT_FOUND';
    category = 'storage';
  } else if (err.message.includes('ENOSPC')) {
    statusCode = 507;
    errorCode = 'STORAGE_FULL';
    category = 'storage';
  } else if (err.message.includes('timeout')) {
    statusCode = 408;
    errorCode = 'TIMEOUT_ERROR';
    category = 'network';
  }

  // Log the error and get user-friendly message
  const userFriendlyError = errorLoggingService.logError(err, context, errorCode, category);

  // Prepare error response
  const errorResponse: ErrorResponse = {
    error: getErrorTitle(statusCode),
    message: userFriendlyError.message,
    code: userFriendlyError.code,
    retryable: userFriendlyError.retryable,
    category: userFriendlyError.category,
    timestamp: new Date().toISOString()
  };

  // Add suggestions and recovery actions if available
  if (userFriendlyError.suggestions) {
    errorResponse.suggestions = userFriendlyError.suggestions;
  }

  if (userFriendlyError.recoveryActions) {
    errorResponse.recoveryActions = userFriendlyError.recoveryActions;
  }

  // Include error ID in development mode for debugging
  if (process.env.NODE_ENV === 'development') {
    errorResponse.errorId = context.requestId || 'unknown';
  }

  // Send error response
  res.status(statusCode).json(errorResponse);
}

/**
 * Async error wrapper for route handlers
 */
export function asyncErrorHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Not found handler
 */
export function notFoundHandler(req: Request, res: Response): void {
  const context: ErrorContext = {
    operation: `${req.method} ${req.path}`,
    userAgent: req.headers['user-agent'],
    ip: req.ip || req.connection.remoteAddress
  };

  errorLoggingService.logWarning(
    `Route not found: ${req.method} ${req.originalUrl}`,
    context,
    'ROUTE_NOT_FOUND'
  );

  res.status(404).json({
    error: 'Not Found',
    message: `The requested endpoint ${req.originalUrl} was not found.`,
    code: 'ROUTE_NOT_FOUND',
    retryable: false,
    category: 'routing',
    suggestions: [
      'Check the URL for typos',
      'Verify the API endpoint exists',
      'Check the HTTP method (GET, POST, etc.)'
    ],
    timestamp: new Date().toISOString()
  });
}

/**
 * Request timeout handler
 */
export function timeoutHandler(req: Request, res: Response): void {
  const context: ErrorContext = {
    operation: `${req.method} ${req.path}`,
    userAgent: req.headers['user-agent'],
    ip: req.ip || req.connection.remoteAddress,
    additionalData: {
      timeout: true
    }
  };

  const userFriendlyError = errorLoggingService.logError(
    'Request timeout',
    context,
    'REQUEST_TIMEOUT',
    'network'
  );

  res.status(408).json({
    error: 'Request Timeout',
    message: userFriendlyError.message,
    code: 'REQUEST_TIMEOUT',
    retryable: true,
    category: 'network',
    recoveryActions: userFriendlyError.recoveryActions,
    timestamp: new Date().toISOString()
  });
}

/**
 * Rate limit handler
 */
export function rateLimitHandler(req: Request, res: Response): void {
  const context: ErrorContext = {
    userId: req.body?.userId || req.query?.userId as string,
    operation: `${req.method} ${req.path}`,
    userAgent: req.headers['user-agent'],
    ip: req.ip || req.connection.remoteAddress
  };

  errorLoggingService.logWarning(
    'Rate limit exceeded',
    context,
    'RATE_LIMIT_EXCEEDED'
  );

  res.status(429).json({
    error: 'Too Many Requests',
    message: 'You have made too many requests. Please wait a moment before trying again.',
    code: 'RATE_LIMIT_EXCEEDED',
    retryable: true,
    category: 'rate_limiting',
    recoveryActions: [
      'Wait a few minutes before making more requests',
      'Reduce the frequency of your requests',
      'Contact support if you need higher limits'
    ],
    timestamp: new Date().toISOString()
  });
}

/**
 * Validation error handler for request validation middleware
 */
export function validationErrorHandler(
  errors: any[],
  req: Request,
  res: Response
): void {
  const context: ErrorContext = {
    userId: req.body?.userId || req.query?.userId as string,
    operation: `${req.method} ${req.path}`,
    additionalData: {
      validationErrors: errors,
      body: req.body,
      query: req.query
    }
  };

  const errorMessage = `Validation failed: ${errors.map(e => e.msg || e.message).join(', ')}`;
  
  const userFriendlyError = errorLoggingService.logError(
    errorMessage,
    context,
    'VALIDATION_ERROR',
    'validation'
  );

  res.status(400).json({
    error: 'Validation Error',
    message: userFriendlyError.message,
    code: 'VALIDATION_ERROR',
    retryable: false,
    category: 'validation',
    details: errors.map(error => ({
      field: error.param || error.field,
      message: error.msg || error.message,
      value: error.value
    })),
    suggestions: [
      'Check the required fields and their formats',
      'Ensure all data types match the expected format',
      'Review the API documentation for correct parameters'
    ],
    timestamp: new Date().toISOString()
  });
}

/**
 * Get appropriate error title based on status code
 */
function getErrorTitle(statusCode: number): string {
  switch (statusCode) {
    case 400: return 'Bad Request';
    case 401: return 'Unauthorized';
    case 403: return 'Forbidden';
    case 404: return 'Not Found';
    case 408: return 'Request Timeout';
    case 409: return 'Conflict';
    case 422: return 'Unprocessable Entity';
    case 429: return 'Too Many Requests';
    case 500: return 'Internal Server Error';
    case 502: return 'Bad Gateway';
    case 503: return 'Service Unavailable';
    case 504: return 'Gateway Timeout';
    case 507: return 'Insufficient Storage';
    default: return 'Error';
  }
}

/**
 * Health check error handler
 */
export function healthCheckErrorHandler(error: Error): {
  healthy: boolean;
  error: string;
  code: string;
  timestamp: string;
} {
  const userFriendlyError = errorLoggingService.logError(
    error,
    { operation: 'health_check' },
    'HEALTH_CHECK_ERROR',
    'system'
  );

  return {
    healthy: false,
    error: userFriendlyError.message,
    code: userFriendlyError.code,
    timestamp: new Date().toISOString()
  };
}

/**
 * Export error handler for export operations
 */
export function exportErrorHandler(
  error: Error,
  projectId: string,
  userId: string
): {
  success: false;
  error: string;
  code: string;
  retryable: boolean;
  recoveryActions: string[];
} {
  const context: ErrorContext = {
    userId,
    projectId,
    operation: 'export_project'
  };

  let errorCode = 'EXPORT_FAILED';
  
  if (error.message.includes('timeout')) {
    errorCode = 'EXPORT_TIMEOUT';
  } else if (error.message.includes('storage') || error.message.includes('ENOSPC')) {
    errorCode = 'STORAGE_FULL';
  } else if (error.message.includes('ffmpeg') || error.message.includes('processing')) {
    errorCode = 'VIDEO_PROCESSING_ERROR';
  }

  const userFriendlyError = errorLoggingService.logError(
    error,
    context,
    errorCode,
    'export'
  );

  return {
    success: false,
    error: userFriendlyError.message,
    code: userFriendlyError.code,
    retryable: userFriendlyError.retryable,
    recoveryActions: userFriendlyError.recoveryActions || []
  };
}