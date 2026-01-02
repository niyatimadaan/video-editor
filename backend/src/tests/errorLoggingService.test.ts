/**
 * Error Logging Service Tests
 * 
 * Tests for the error logging and user messaging system.
 */

import { errorLoggingService } from '../services/errorLoggingService';
import { ValidationError, YouTubeContentError, NetworkError } from '../types/validation';
import { existsSync, readFileSync, unlinkSync } from 'fs';
import { join } from 'path';

describe('Error Logging Service', () => {
  const testLogFile = join(process.cwd(), 'logs', 'errors.log');

  afterEach(() => {
    // Clean up test log file
    if (existsSync(testLogFile)) {
      try {
        unlinkSync(testLogFile);
      } catch (error) {
        // Ignore cleanup errors
      }
    }
  });

  describe('Error Logging', () => {
    test('should log validation errors with user-friendly messages', () => {
      const error = new ValidationError('Invalid input format', 'INVALID_URL_FORMAT');
      const context = {
        userId: 'test-user',
        operation: 'url_validation'
      };

      const userFriendlyError = errorLoggingService.logError(error, context, 'INVALID_URL_FORMAT', 'validation');

      expect(userFriendlyError.message).toContain('Please provide a valid YouTube');
      expect(userFriendlyError.code).toBe('INVALID_URL_FORMAT');
      expect(userFriendlyError.retryable).toBe(false);
      expect(userFriendlyError.category).toBe('validation');
    });

    test('should log network errors with retry information', () => {
      const error = new NetworkError('Connection timeout');
      const context = {
        userId: 'test-user',
        operation: 'youtube_request'
      };

      const userFriendlyError = errorLoggingService.logError(error, context, 'NETWORK_ERROR', 'network');

      expect(userFriendlyError.message).toContain('Network connection issue');
      expect(userFriendlyError.code).toBe('NETWORK_ERROR');
      expect(userFriendlyError.retryable).toBe(true);
      expect(userFriendlyError.category).toBe('network');
      expect(userFriendlyError.recoveryActions).toBeDefined();
    });

    test('should log YouTube content errors with specific guidance', () => {
      const error = new YouTubeContentError('Video is private', 'YOUTUBE_PRIVATE');
      const context = {
        userId: 'test-user',
        operation: 'video_access'
      };

      const userFriendlyError = errorLoggingService.logError(error, context, 'YOUTUBE_PRIVATE', 'youtube_content');

      expect(userFriendlyError.message).toContain('This video is private');
      expect(userFriendlyError.code).toBe('YOUTUBE_PRIVATE');
      expect(userFriendlyError.retryable).toBe(false);
      expect(userFriendlyError.category).toBe('youtube_content');
      expect(userFriendlyError.suggestions).toBeDefined();
    });

    test('should handle unknown error codes with fallback messages', () => {
      const error = new Error('Unknown system error');
      const context = {
        userId: 'test-user',
        operation: 'unknown_operation'
      };

      const userFriendlyError = errorLoggingService.logError(error, context, 'UNKNOWN_CODE', 'system');

      expect(userFriendlyError.message).toBeDefined();
      expect(userFriendlyError.code).toBe('UNKNOWN_CODE');
      expect(userFriendlyError.retryable).toBe(true); // Default for unknown errors
      expect(userFriendlyError.recoveryActions).toBeDefined();
    });
  });

  describe('Warning and Info Logging', () => {
    test('should log warnings with context', () => {
      const message = 'Rate limit approaching';
      const context = {
        userId: 'test-user',
        operation: 'api_request'
      };

      // Should not throw
      expect(() => {
        errorLoggingService.logWarning(message, context, 'RATE_LIMIT_WARNING');
      }).not.toThrow();
    });

    test('should log info messages', () => {
      const message = 'Operation completed successfully';
      const context = {
        userId: 'test-user',
        operation: 'export_video'
      };

      // Should not throw
      expect(() => {
        errorLoggingService.logInfo(message, context, 'OPERATION_SUCCESS');
      }).not.toThrow();
    });
  });

  describe('Error Recovery Information', () => {
    test('should provide recovery strategies for known error codes', () => {
      const strategies = errorLoggingService.getRecoveryStrategies('NETWORK_ERROR');
      
      expect(strategies).toBeDefined();
      expect(Array.isArray(strategies)).toBe(true);
      expect(strategies.length).toBeGreaterThan(0);
    });

    test('should indicate if errors are retryable', () => {
      expect(errorLoggingService.isRetryable('NETWORK_ERROR')).toBe(true);
      expect(errorLoggingService.isRetryable('YOUTUBE_PRIVATE')).toBe(false);
      expect(errorLoggingService.isRetryable('INVALID_URL_FORMAT')).toBe(false);
    });

    test('should categorize errors correctly', () => {
      expect(errorLoggingService.getErrorCategory('NETWORK_ERROR')).toBe('network');
      expect(errorLoggingService.getErrorCategory('YOUTUBE_PRIVATE')).toBe('youtube_content');
      expect(errorLoggingService.getErrorCategory('INVALID_URL_FORMAT')).toBe('validation');
    });
  });

  describe('Custom Error Messages', () => {
    test('should allow adding custom error messages', () => {
      const customError = {
        message: 'Custom error message',
        code: 'CUSTOM_ERROR',
        retryable: false,
        category: 'custom',
        suggestions: ['Try a different approach']
      };

      errorLoggingService.addUserMessage('CUSTOM_ERROR', customError);

      const error = new Error('Custom error occurred');
      const userFriendlyError = errorLoggingService.logError(error, {}, 'CUSTOM_ERROR', 'custom');

      expect(userFriendlyError.message).toBe('Custom error message');
      expect(userFriendlyError.suggestions).toEqual(['Try a different approach']);
    });
  });

  describe('Development vs Production Behavior', () => {
    const originalEnv = process.env.NODE_ENV;

    afterEach(() => {
      process.env.NODE_ENV = originalEnv;
    });

    test('should show detailed errors in development', () => {
      process.env.NODE_ENV = 'development';
      
      const error = new Error('Detailed error message');
      const userFriendlyError = errorLoggingService.logError(error, {}, 'UNKNOWN_ERROR', 'system');

      expect(userFriendlyError.message).toContain('Development Error');
      expect(userFriendlyError.message).toContain('Detailed error message');
    });

    test('should show generic errors in production', () => {
      process.env.NODE_ENV = 'production';
      
      const error = new Error('Internal system details');
      const userFriendlyError = errorLoggingService.logError(error, {}, 'UNKNOWN_ERROR', 'system');

      expect(userFriendlyError.message).not.toContain('Internal system details');
      expect(userFriendlyError.message).toContain('An unexpected error occurred');
    });
  });
});