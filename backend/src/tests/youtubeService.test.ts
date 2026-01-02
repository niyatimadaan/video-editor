/**
 * YouTube Service Tests
 * 
 * Tests for YouTube URL validation and metadata extraction functionality.
 */

import { youtubeService } from '../services/youtubeService';
import { ValidationError, YouTubeContentError, NetworkError } from '../types/validation';

describe('YouTubeService', () => {
  describe('validateYouTubeUrl', () => {
    test('should validate standard YouTube URLs', () => {
      const validUrls = [
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        'https://youtube.com/watch?v=dQw4w9WgXcQ',
        'https://youtu.be/dQw4w9WgXcQ',
        'https://www.youtube.com/embed/dQw4w9WgXcQ',
        'https://www.youtube.com/v/dQw4w9WgXcQ',
        'https://m.youtube.com/watch?v=dQw4w9WgXcQ'
      ];

      validUrls.forEach(url => {
        expect(youtubeService.validateYouTubeUrl(url)).toBe(true);
      });
    });

    test('should reject invalid URLs', () => {
      const invalidUrls = [
        '',
        'not-a-url',
        'https://example.com',
        'https://vimeo.com/123456',
        'https://youtube.com/invalid',
        'https://www.youtube.com/watch',
        'https://www.youtube.com/watch?v='
      ];

      invalidUrls.forEach(url => {
        expect(youtubeService.validateYouTubeUrl(url)).toBe(false);
      });
    });

    test('should handle null and undefined inputs', () => {
      expect(youtubeService.validateYouTubeUrl(null as any)).toBe(false);
      expect(youtubeService.validateYouTubeUrl(undefined as any)).toBe(false);
      expect(youtubeService.validateYouTubeUrl(123 as any)).toBe(false);
    });
  });

  describe('extractMetadata', () => {
    test('should reject invalid URL format', async () => {
      await expect(youtubeService.extractMetadata('invalid-url'))
        .rejects
        .toThrow(ValidationError);
    });

    test('should reject empty URL', async () => {
      await expect(youtubeService.extractMetadata(''))
        .rejects
        .toThrow(ValidationError);
    });

    test('should provide specific error codes for different failure types', async () => {
      try {
        await youtubeService.extractMetadata('invalid-url');
      } catch (error) {
        expect(error).toBeInstanceOf(ValidationError);
        expect((error as ValidationError).code).toBe('INVALID_URL_FORMAT');
      }
    });

    // Note: We can't test actual YouTube extraction without network access
    // and valid YouTube URLs, so we focus on validation logic
  });

  describe('validateAndExtractBatch', () => {
    test('should handle empty array', async () => {
      const results = await youtubeService.validateAndExtractBatch([]);
      expect(results).toEqual([]);
    });

    test('should handle array with invalid URLs and provide error codes', async () => {
      const results = await youtubeService.validateAndExtractBatch(['invalid-url']);
      expect(results).toHaveLength(1);
      expect(results[0].url).toBe('invalid-url');
      expect(results[0].error).toBeDefined();
      expect(results[0].errorCode).toBe('INVALID_URL_FORMAT');
      expect(results[0].retryable).toBe(false);
      expect(results[0].metadata).toBeUndefined();
    });
  });

  describe('isUrlAccessible', () => {
    test('should return detailed error information for invalid URL format', async () => {
      const result = await youtubeService.isUrlAccessible('invalid-url');
      expect(result.accessible).toBe(false);
      expect(result.error).toBe('Invalid YouTube URL format');
      expect(result.errorCode).toBe('INVALID_URL_FORMAT');
      expect(result.retryable).toBe(false);
    });
  });

  describe('getAvailableQualities', () => {
    test('should reject invalid URL format', async () => {
      await expect(youtubeService.getAvailableQualities('invalid-url'))
        .rejects
        .toThrow(ValidationError);
    });
  });

  describe('Error Handling', () => {
    test('should create YouTubeContentError with correct properties', () => {
      const error = new YouTubeContentError('Test message', 'TEST_CODE', false);
      expect(error.name).toBe('YouTubeContentError');
      expect(error.message).toBe('Test message');
      expect(error.code).toBe('TEST_CODE');
      expect(error.retryable).toBe(false);
    });

    test('should create NetworkError with correct properties', () => {
      const error = new NetworkError('Network test message');
      expect(error.name).toBe('NetworkError');
      expect(error.message).toBe('Network test message');
      expect(error.code).toBe('NETWORK_ERROR');
      expect(error.retryable).toBe(true);
    });

    test('should create ValidationError with enhanced properties', () => {
      const error = new ValidationError('Validation test', 'VALIDATION_TEST', true);
      expect(error.name).toBe('ValidationError');
      expect(error.message).toBe('Validation test');
      expect(error.code).toBe('VALIDATION_TEST');
      expect(error.retryable).toBe(true);
    });
  });

  describe('Graceful Degradation', () => {
    test('should handle extractMetadataWithFallback for network errors', async () => {
      // This test would require mocking network failures
      // For now, we test the method exists and handles invalid URLs
      await expect(youtubeService.extractMetadataWithFallback('invalid-url'))
        .rejects
        .toThrow(ValidationError);
    });

    test('should handle batchProcessWithFallback', async () => {
      const result = await youtubeService.batchProcessWithFallback(['invalid-url']);
      expect(result.successful).toHaveLength(0);
      expect(result.failed).toHaveLength(1);
      expect(result.failed[0].errorCode).toBe('INVALID_URL_FORMAT');
      expect(result.networkErrors).toHaveLength(0);
    });
  });

  describe('Health Check', () => {
    test('should perform health check', async () => {
      const result = await youtubeService.healthCheck();
      expect(result).toHaveProperty('healthy');
      expect(typeof result.healthy).toBe('boolean');
    });
  });
});