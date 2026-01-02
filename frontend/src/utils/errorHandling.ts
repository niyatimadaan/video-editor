/**
 * Frontend Error Handling Utilities
 * 
 * Provides error handling, user messaging, and recovery strategies for the frontend.
 * Integrates with the backend error logging system for consistent error management.
 */

export interface ApiError {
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

export interface UserNotification {
  type: 'error' | 'warning' | 'info' | 'success';
  title: string;
  message: string;
  actions?: NotificationAction[];
  autoClose?: boolean;
  duration?: number;
}

export interface NotificationAction {
  label: string;
  action: () => void;
  primary?: boolean;
}

export interface ErrorRecoveryOptions {
  showRetryButton?: boolean;
  showRefreshButton?: boolean;
  showContactSupport?: boolean;
  customActions?: NotificationAction[];
  logToConsole?: boolean;
}

/**
 * Enhanced error handler for API responses
 */
export class FrontendErrorHandler {
  private static instance: FrontendErrorHandler;
  private notificationCallbacks: ((notification: UserNotification) => void)[] = [];

  static getInstance(): FrontendErrorHandler {
    if (!FrontendErrorHandler.instance) {
      FrontendErrorHandler.instance = new FrontendErrorHandler();
    }
    return FrontendErrorHandler.instance;
  }

  /**
   * Register a callback for displaying notifications
   */
  onNotification(callback: (notification: UserNotification) => void): void {
    this.notificationCallbacks.push(callback);
  }

  /**
   * Remove a notification callback
   */
  removeNotificationCallback(callback: (notification: UserNotification) => void): void {
    const index = this.notificationCallbacks.indexOf(callback);
    if (index > -1) {
      this.notificationCallbacks.splice(index, 1);
    }
  }

  /**
   * Handle API errors with user-friendly messaging and recovery options
   */
  handleApiError(
    error: any,
    context: string = 'operation',
    options: ErrorRecoveryOptions = {}
  ): UserNotification {
    const {
      showRetryButton = true,
      showRefreshButton = false,
      showContactSupport = true,
      customActions = [],
      logToConsole = true
    } = options;

    let apiError: ApiError;

    // Parse error response
    if (error.response?.data) {
      apiError = error.response.data;
    } else if (error.message) {
      apiError = {
        error: 'Network Error',
        message: error.message,
        code: 'NETWORK_ERROR',
        retryable: true,
        category: 'network',
        timestamp: new Date().toISOString()
      };
    } else {
      apiError = {
        error: 'Unknown Error',
        message: 'An unexpected error occurred',
        code: 'UNKNOWN_ERROR',
        retryable: true,
        category: 'unknown',
        timestamp: new Date().toISOString()
      };
    }

    // Log to console if enabled
    if (logToConsole) {
      console.error(`[${context}] ${apiError.code}:`, apiError.message, {
        error: apiError,
        originalError: error
      });
    }

    // Create user notification
    const notification = this.createUserNotification(apiError, context, {
      showRetryButton,
      showRefreshButton,
      showContactSupport,
      customActions
    });

    // Emit notification to registered callbacks
    this.notificationCallbacks.forEach(callback => callback(notification));

    return notification;
  }

  /**
   * Create user-friendly notification from API error
   */
  private createUserNotification(
    apiError: ApiError,
    context: string,
    options: ErrorRecoveryOptions
  ): UserNotification {
    const actions: NotificationAction[] = [...(options.customActions || [])];

    // Add retry button for retryable errors
    if (apiError.retryable && options.showRetryButton) {
      actions.push({
        label: 'Try Again',
        action: () => window.location.reload(),
        primary: true
      });
    }

    // Add refresh button if requested
    if (options.showRefreshButton) {
      actions.push({
        label: 'Refresh Page',
        action: () => window.location.reload()
      });
    }

    // Add contact support for non-retryable errors or if requested
    if ((!apiError.retryable || options.showContactSupport) && apiError.category !== 'validation') {
      actions.push({
        label: 'Contact Support',
        action: () => {
          // In a real app, this would open a support form or email
          console.log('Contact support clicked', { error: apiError, context });
        }
      });
    }

    // Determine notification type based on error category
    let type: 'error' | 'warning' | 'info' = 'error';
    if (apiError.category === 'validation' || apiError.category === 'youtube_content') {
      type = 'warning';
    } else if (apiError.retryable) {
      type = 'warning';
    }

    return {
      type,
      title: this.getErrorTitle(apiError.category, apiError.code),
      message: this.enhanceErrorMessage(apiError),
      actions: actions.length > 0 ? actions : undefined,
      autoClose: false,
      duration: type === 'error' ? undefined : 8000
    };
  }

  /**
   * Get appropriate error title based on category and code
   */
  private getErrorTitle(category: string, code: string): string {
    switch (category) {
      case 'youtube_content':
        return 'YouTube Content Issue';
      case 'network':
        return 'Connection Problem';
      case 'validation':
        return 'Input Error';
      case 'export':
        return 'Export Problem';
      case 'storage':
        return 'Storage Issue';
      case 'database':
        return 'Temporary Issue';
      case 'processing':
        return 'Processing Error';
      default:
        return 'Error';
    }
  }

  /**
   * Enhance error message with suggestions and recovery actions
   */
  private enhanceErrorMessage(apiError: ApiError): string {
    let message = apiError.message;

    // Add suggestions if available
    if (apiError.suggestions && apiError.suggestions.length > 0) {
      message += '\n\nSuggestions:\n' + apiError.suggestions.map(s => `• ${s}`).join('\n');
    }

    // Add recovery actions if available
    if (apiError.recoveryActions && apiError.recoveryActions.length > 0) {
      message += '\n\nWhat you can do:\n' + apiError.recoveryActions.map(a => `• ${a}`).join('\n');
    }

    return message;
  }

  /**
   * Handle validation errors specifically
   */
  handleValidationError(
    error: any,
    fieldName?: string
  ): { message: string; suggestions: string[] } {
    let message = 'Please check your input and try again.';
    let suggestions: string[] = [];

    if (error.response?.data) {
      const apiError: ApiError = error.response.data;
      message = apiError.message;
      suggestions = apiError.suggestions || [];

      // Add field-specific context if available
      if (fieldName && apiError.code === 'VALIDATION_ERROR') {
        message = `${fieldName}: ${message}`;
      }
    }

    return { message, suggestions };
  }

  /**
   * Handle network errors with retry logic
   */
  async handleNetworkError<T>(
    operation: () => Promise<T>,
    maxRetries: number = 3,
    context: string = 'network operation'
  ): Promise<T> {
    let lastError: any;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error;

        // Check if it's a retryable network error
        const isNetworkError = !error.response || 
                              error.code === 'NETWORK_ERROR' ||
                              error.response?.status >= 500;

        if (!isNetworkError || attempt === maxRetries) {
          break;
        }

        // Wait before retrying (exponential backoff)
        const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10000);
        await new Promise(resolve => setTimeout(resolve, delay));

        console.log(`Retrying ${context} (attempt ${attempt + 1}/${maxRetries}) after ${delay}ms`);
      }
    }

    // Handle the final error
    this.handleApiError(lastError, context, {
      showRetryButton: true,
      showRefreshButton: false
    });

    throw lastError;
  }

  /**
   * Show success notification
   */
  showSuccess(message: string, title: string = 'Success'): void {
    const notification: UserNotification = {
      type: 'success',
      title,
      message,
      autoClose: true,
      duration: 4000
    };

    this.notificationCallbacks.forEach(callback => callback(notification));
  }

  /**
   * Show info notification
   */
  showInfo(message: string, title: string = 'Information'): void {
    const notification: UserNotification = {
      type: 'info',
      title,
      message,
      autoClose: true,
      duration: 6000
    };

    this.notificationCallbacks.forEach(callback => callback(notification));
  }

  /**
   * Show warning notification
   */
  showWarning(message: string, title: string = 'Warning'): void {
    const notification: UserNotification = {
      type: 'warning',
      title,
      message,
      autoClose: true,
      duration: 8000
    };

    this.notificationCallbacks.forEach(callback => callback(notification));
  }
}

/**
 * Utility functions for common error scenarios
 */

/**
 * Handle YouTube URL validation errors
 */
export function handleYouTubeError(error: any): string {
  const errorHandler = FrontendErrorHandler.getInstance();
  
  if (error.response?.data?.code) {
    const code = error.response.data.code;
    
    switch (code) {
      case 'YOUTUBE_PRIVATE':
        return 'This video is private. Please use a public video.';
      case 'YOUTUBE_RESTRICTED':
        return 'This video has restrictions. Please try a different video.';
      case 'YOUTUBE_NOT_FOUND':
        return 'Video not found. Please check the URL.';
      case 'INVALID_URL_FORMAT':
        return 'Please enter a valid YouTube URL.';
      case 'NETWORK_ERROR':
        return 'Connection issue. Please check your internet and try again.';
      default:
        return error.response.data.message || 'Unable to process this YouTube video.';
    }
  }
  
  return 'Unable to process this YouTube video. Please try again.';
}

/**
 * Handle export errors
 */
export function handleExportError(error: any): { message: string; retryable: boolean } {
  if (error.response?.data) {
    const apiError: ApiError = error.response.data;
    return {
      message: apiError.message,
      retryable: apiError.retryable
    };
  }
  
  return {
    message: 'Export failed. Please try again.',
    retryable: true
  };
}

/**
 * Handle project save errors
 */
export function handleProjectSaveError(error: any): string {
  if (error.response?.data?.code === 'VALIDATION_ERROR') {
    return 'Project data is invalid. Please check your timeline and try again.';
  }
  
  if (error.response?.data?.code === 'STORAGE_FULL') {
    return 'Storage is full. Please delete old projects or contact support.';
  }
  
  return 'Failed to save project. Your work is safe, please try again.';
}

/**
 * Create error boundary handler for React components
 */
export function createErrorBoundaryHandler(componentName: string) {
  return (error: Error, errorInfo: any) => {
    const errorHandler = FrontendErrorHandler.getInstance();
    
    console.error(`Error in ${componentName}:`, error, errorInfo);
    
    errorHandler.handleApiError(
      {
        message: error.message,
        code: 'COMPONENT_ERROR',
        category: 'system'
      },
      `${componentName} component`,
      {
        showRetryButton: true,
        showRefreshButton: true,
        logToConsole: true
      }
    );
  };
}

// Export singleton instance
export const errorHandler = FrontendErrorHandler.getInstance();