/**
 * Error Handling Integration Tests
 * 
 * Tests for enhanced YouTube content error handling functionality.
 */

import { youtubeService } from '../services/youtubeService';
import { mediaController } from '../controllers/mediaController';
import { ValidationError, YouTubeContentError, NetworkError } from '../types/validation';
import { Request, Response } from 'express';

describe('Error Handling Integration', () => {
  describe('YouTube Service Error Types', () => {
    test('should handle invalid URL format with specific error code', async () => {
      try {
        await youtubeService.extractMetadata('not-a-youtube-url');
        fail('Should have thrown an error');
      } catch (error) {
        expect(error).toBeInstanceOf(ValidationError);
        const validationError = error as ValidationError;
        expect(validationError.code).toBe('INVALID_URL_FORMAT');
        expect(validationError.retryable).toBe(false);
        expect(validationError.message).toContain('Invalid YouTube URL format');
      }
    });

    test('should provide detailed accessibility information', async () => {
      const result = await youtubeService.isUrlAccessible('invalid-url');
      
      expect(result.accessible).toBe(false);
      expect(result.error).toBe('Invalid YouTube URL format');
      expect(result.errorCode).toBe('INVALID_URL_FORMAT');
      expect(result.retryable).toBe(false);
    });

    test('should handle batch processing with mixed results', async () => {
      const urls = [
        'invalid-url-1',
        'https://www.youtube.com/watch?v=validformat', // Valid format but may not exist
        'not-youtube-at-all'
      ];

      const results = await youtubeService.validateAndExtractBatch(urls);
      
      expect(results).toHaveLength(3);
      
      // All should fail due to invalid URLs or network issues
      results.forEach(result => {
        expect(result.url).toBeDefined();
        if (!result.metadata) {
          expect(result.error).toBeDefined();
          expect(result.errorCode).toBeDefined();
          expect(typeof result.retryable).toBe('boolean');
        }
      });
    });

    test('should handle graceful fallback processing', async () => {
      const urls = ['invalid-url'];
      const result = await youtubeService.batchProcessWithFallback(urls);
      
      expect(result.successful).toHaveLength(0);
      expect(result.failed).toHaveLength(1);
      expect(result.failed[0].errorCode).toBe('INVALID_URL_FORMAT');
      expect(result.failed[0].retryable).toBe(false);
      expect(result.networkErrors).toHaveLength(0);
    });
  });

  describe('Media Controller Error Responses', () => {
    let mockRequest: Partial<Request>;
    let mockResponse: Partial<Response>;
    let responseData: any;

    beforeEach(() => {
      responseData = {};
      mockRequest = {
        body: {}
      };
      mockResponse = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockImplementation((data) => {
          responseData = data;
        })
      };
    });

    test('should handle invalid URL in validation endpoint', async () => {
      mockRequest.body = { url: 'invalid-url' };
      
      await mediaController.validateUrl(mockRequest as Request, mockResponse as Response);
      
      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(responseData.error).toContain('Invalid YouTube URL format');
      expect(responseData.code).toBe('INVALID_URL_FORMAT');
    });

    test('should handle missing URL parameter', async () => {
      mockRequest.body = {};
      
      await mediaController.validateUrl(mockRequest as Request, mockResponse as Response);
      
      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(responseData.error).toBe('URL is required and must be a string');
      expect(responseData.code).toBe('INVALID_INPUT');
    });

    test('should handle invalid URL in metadata extraction', async () => {
      mockRequest.body = { url: 'invalid-url' };
      
      await mediaController.extractMetadata(mockRequest as Request, mockResponse as Response);
      
      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(responseData.error).toContain('Invalid YouTube URL format');
      expect(responseData.code).toBe('INVALID_URL_FORMAT');
      expect(responseData.retryable).toBe(false);
    });

    test('should handle batch processing with invalid URLs', async () => {
      mockRequest.body = { urls: ['invalid-url-1', 'invalid-url-2'] };
      
      await mediaController.batchProcess(mockRequest as Request, mockResponse as Response);
      
      expect(mockResponse.json).toHaveBeenCalled();
      expect(responseData.success).toBe(true);
      expect(responseData.processed).toBe(2);
      expect(responseData.successful).toBe(0);
      expect(responseData.failed).toBe(2);
      expect(responseData.results).toHaveLength(2);
      
      responseData.results.forEach((result: any) => {
        expect(result.success).toBe(false);
        expect(result.errorCode).toBe('INVALID_URL_FORMAT');
        expect(result.retryable).toBe(false);
      });
    });

    test('should handle empty batch request', async () => {
      mockRequest.body = { urls: [] };
      
      await mediaController.batchProcess(mockRequest as Request, mockResponse as Response);
      
      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(responseData.error).toBe('At least one URL must be provided');
      expect(responseData.code).toBe('EMPTY_INPUT');
    });

    test('should handle batch size limit', async () => {
      const urls = Array(15).fill('https://www.youtube.com/watch?v=test');
      mockRequest.body = { urls };
      
      await mediaController.batchProcess(mockRequest as Request, mockResponse as Response);
      
      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(responseData.error).toBe('Maximum 10 URLs allowed per batch request');
      expect(responseData.code).toBe('BATCH_LIMIT_EXCEEDED');
    });
  });

  describe('Health Check', () => {
    test('should perform health check', async () => {
      const result = await youtubeService.healthCheck();
      
      expect(result).toHaveProperty('healthy');
      expect(typeof result.healthy).toBe('boolean');
      
      if (!result.healthy) {
        expect(result.error).toBeDefined();
      }
    });

    test('should handle health check endpoint', async () => {
      const mockRequest = {} as Request;
      const mockResponse = {
        json: jest.fn(),
        status: jest.fn().mockReturnThis()
      } as unknown as Response;
      
      await mediaController.healthCheck(mockRequest, mockResponse);
      
      expect(mockResponse.json).toHaveBeenCalled();
    });
  });
});