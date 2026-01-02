/**
 * Media Controller
 * 
 * Handles HTTP requests for YouTube media validation and metadata extraction.
 * Provides endpoints for URL validation, metadata extraction, and batch operations.
 */

import { Request, Response } from 'express';
import { youtubeService } from '../services/youtubeService';
import { mediaCacheService } from '../services/mediaCacheService';
import { ValidationError, YouTubeContentError, NetworkError } from '../types/validation';

export class MediaController {
  /**
   * Validates a single YouTube URL with enhanced error handling
   * POST /api/media/validate
   */
  async validateUrl(req: Request, res: Response): Promise<void> {
    try {
      const { url } = req.body;

      // Input validation is handled by middleware, so we can trust the input here
      const isValid = youtubeService.validateYouTubeUrl(url);
      
      if (!isValid) {
        res.status(400).json({
          error: 'Invalid YouTube URL format. Please provide a valid YouTube URL (e.g., https://www.youtube.com/watch?v=VIDEO_ID)',
          code: 'INVALID_URL_FORMAT',
          url: url,
          retryable: false
        });
        return;
      }

      // Check if URL is accessible with detailed error information
      const accessibilityResult = await youtubeService.isUrlAccessible(url);
      
      const response: any = {
        valid: true,
        accessible: accessibilityResult.accessible,
        url: url
      };

      if (accessibilityResult.error) {
        response.accessibilityError = accessibilityResult.error;
        response.errorCode = accessibilityResult.errorCode;
        response.retryable = accessibilityResult.retryable;
      }

      // Include warnings from validation middleware if any
      if (res.locals.warnings) {
        response.warnings = res.locals.warnings;
      }

      res.json(response);

    } catch (error) {
      console.error('Error validating URL:', error);
      
      if (error instanceof YouTubeContentError) {
        res.status(400).json({
          error: error.message,
          code: error.code,
          url: req.body.url,
          retryable: error.retryable
        });
      } else if (error instanceof NetworkError) {
        res.status(503).json({
          error: error.message,
          code: error.code,
          url: req.body.url,
          retryable: error.retryable
        });
      } else if (error instanceof ValidationError) {
        res.status(400).json({
          error: error.message,
          code: error.code,
          url: req.body.url,
          retryable: error.retryable
        });
      } else {
        res.status(500).json({
          error: 'Internal server error during URL validation',
          code: 'INTERNAL_ERROR',
          retryable: false
        });
      }
    }
  }

  /**
   * Extracts metadata from a YouTube URL with enhanced error handling
   * POST /api/media/metadata
   */
  async extractMetadata(req: Request, res: Response): Promise<void> {
    try {
      const { url, useCache = true, gracefulFallback = false } = req.body;

      if (!url || typeof url !== 'string') {
        res.status(400).json({
          error: 'URL is required and must be a string',
          code: 'INVALID_INPUT'
        });
        return;
      }

      let metadata;
      
      if (useCache) {
        // Use cache service which will fetch if not cached
        metadata = await mediaCacheService.getOrFetchMetadata(url);
      } else if (gracefulFallback) {
        // Use graceful fallback for network issues
        metadata = await youtubeService.extractMetadataWithFallback(url);
        if (!metadata) {
          res.status(503).json({
            error: 'Unable to extract metadata due to network issues. Please try again later.',
            code: 'NETWORK_ERROR',
            url: url,
            retryable: true
          });
          return;
        }
      } else {
        // Force fresh fetch from YouTube
        metadata = await youtubeService.extractMetadata(url);
      }

      res.json({
        success: true,
        metadata: metadata,
        cached: useCache
      });

    } catch (error) {
      console.error('Error extracting metadata:', error);
      
      if (error instanceof YouTubeContentError) {
        res.status(400).json({
          error: error.message,
          code: error.code,
          url: req.body.url,
          retryable: error.retryable
        });
      } else if (error instanceof NetworkError) {
        res.status(503).json({
          error: error.message,
          code: error.code,
          url: req.body.url,
          retryable: error.retryable
        });
      } else if (error instanceof ValidationError) {
        res.status(400).json({
          error: error.message,
          code: error.code,
          url: req.body.url,
          retryable: error.retryable || false
        });
      } else {
        res.status(500).json({
          error: 'Internal server error during metadata extraction',
          code: 'INTERNAL_ERROR'
        });
      }
    }
  }

  /**
   * Validates and extracts metadata for multiple URLs with enhanced error handling
   * POST /api/media/batch
   */
  async batchProcess(req: Request, res: Response): Promise<void> {
    try {
      const { urls, useCache = true, gracefulFallback = false } = req.body;

      if (!urls || !Array.isArray(urls)) {
        res.status(400).json({
          error: 'URLs must be provided as an array',
          code: 'INVALID_INPUT'
        });
        return;
      }

      if (urls.length === 0) {
        res.status(400).json({
          error: 'At least one URL must be provided',
          code: 'EMPTY_INPUT'
        });
        return;
      }

      if (urls.length > 10) {
        res.status(400).json({
          error: 'Maximum 10 URLs allowed per batch request',
          code: 'BATCH_LIMIT_EXCEEDED'
        });
        return;
      }

      let results = [];

      if (gracefulFallback) {
        // Use graceful fallback processing
        const batchResult = await youtubeService.batchProcessWithFallback(urls);
        
        results = [
          ...batchResult.successful.map(item => ({
            url: item.url,
            success: true,
            metadata: item.metadata
          })),
          ...batchResult.failed.map(item => ({
            url: item.url,
            success: false,
            error: item.error,
            errorCode: item.errorCode,
            retryable: item.retryable
          }))
        ];

        // Include network error summary for client retry logic
        const response: any = {
          success: true,
          processed: results.length,
          successful: batchResult.successful.length,
          failed: batchResult.failed.length,
          results: results
        };

        if (batchResult.networkErrors.length > 0) {
          response.networkErrors = batchResult.networkErrors;
          response.retryRecommended = true;
        }

        res.json(response);
        return;
      }

      // Standard processing (existing logic)
      for (const url of urls) {
        try {
          let metadata;
          
          if (useCache) {
            metadata = await mediaCacheService.getOrFetchMetadata(url);
          } else {
            metadata = await youtubeService.extractMetadata(url);
          }

          results.push({
            url: url,
            success: true,
            metadata: metadata
          });

        } catch (error) {
          let errorCode = 'UNKNOWN_ERROR';
          let retryable = false;

          if (error instanceof YouTubeContentError || 
              error instanceof NetworkError || 
              error instanceof ValidationError) {
            errorCode = error.code;
            retryable = error.retryable;
          }

          results.push({
            url: url,
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
            errorCode: errorCode,
            retryable: retryable
          });
        }
      }

      const successCount = results.filter(r => r.success).length;
      const failureCount = results.length - successCount;
      const networkErrorCount = results.filter(r => !r.success && r.errorCode === 'NETWORK_ERROR').length;

      const response: any = {
        success: true,
        processed: results.length,
        successful: successCount,
        failed: failureCount,
        results: results
      };

      if (networkErrorCount > 0) {
        response.networkErrors = networkErrorCount;
        response.retryRecommended = true;
      }

      res.json(response);

    } catch (error) {
      console.error('Error in batch processing:', error);
      res.status(500).json({
        error: 'Internal server error during batch processing',
        code: 'INTERNAL_ERROR'
      });
    }
  }

  /**
   * Gets available video qualities for a YouTube URL with enhanced error handling
   * POST /api/media/qualities
   */
  async getQualities(req: Request, res: Response): Promise<void> {
    try {
      const { url } = req.body;

      if (!url || typeof url !== 'string') {
        res.status(400).json({
          error: 'URL is required and must be a string',
          code: 'INVALID_INPUT'
        });
        return;
      }

      const qualities = await youtubeService.getAvailableQualities(url);

      res.json({
        success: true,
        url: url,
        qualities: qualities
      });

    } catch (error) {
      console.error('Error getting qualities:', error);
      
      if (error instanceof YouTubeContentError) {
        res.status(400).json({
          error: error.message,
          code: error.code,
          url: req.body.url,
          retryable: error.retryable
        });
      } else if (error instanceof NetworkError) {
        res.status(503).json({
          error: error.message,
          code: error.code,
          url: req.body.url,
          retryable: error.retryable
        });
      } else if (error instanceof ValidationError) {
        res.status(400).json({
          error: error.message,
          code: error.code,
          url: req.body.url,
          retryable: error.retryable || false
        });
      } else {
        res.status(500).json({
          error: 'Internal server error while getting qualities',
          code: 'INTERNAL_ERROR'
        });
      }
    }
  }

  /**
   * Gets cache statistics
   * GET /api/media/cache/stats
   */
  async getCacheStats(req: Request, res: Response): Promise<void> {
    try {
      const stats = await mediaCacheService.getCacheStats();
      res.json({
        success: true,
        stats: stats
      });
    } catch (error) {
      console.error('Error getting cache stats:', error);
      res.status(500).json({
        error: 'Internal server error while getting cache stats',
        code: 'INTERNAL_ERROR'
      });
    }
  }

  /**
   * Clears expired cache entries
   * POST /api/media/cache/cleanup
   */
  async cleanupCache(req: Request, res: Response): Promise<void> {
    try {
      const cleaned = await mediaCacheService.cleanupExpiredCache();
      res.json({
        success: true,
        message: `Cleaned up ${cleaned} expired cache entries`
      });
    } catch (error) {
      console.error('Error cleaning up cache:', error);
      res.status(500).json({
        error: 'Internal server error during cache cleanup',
        code: 'INTERNAL_ERROR'
      });
    }
  }

  /**
   * Invalidates cache for a specific URL
   * DELETE /api/media/cache
   */
  async invalidateCache(req: Request, res: Response): Promise<void> {
    try {
      const { url } = req.body;

      if (!url || typeof url !== 'string') {
        res.status(400).json({
          error: 'URL is required and must be a string',
          code: 'INVALID_INPUT'
        });
        return;
      }

      await mediaCacheService.invalidateCache(url);
      
      res.json({
        success: true,
        message: `Cache invalidated for URL: ${url}`
      });

    } catch (error) {
      console.error('Error invalidating cache:', error);
      res.status(500).json({
        error: 'Internal server error during cache invalidation',
        code: 'INTERNAL_ERROR'
      });
    }
  }

  /**
   * Health check for YouTube service functionality
   * GET /api/media/health
   */
  async healthCheck(req: Request, res: Response): Promise<void> {
    try {
      const healthResult = await youtubeService.healthCheck();
      
      if (healthResult.healthy) {
        res.json({
          healthy: true,
          message: 'YouTube service is operational'
        });
      } else {
        res.status(503).json({
          healthy: false,
          error: healthResult.error,
          message: 'YouTube service is experiencing issues'
        });
      }
    } catch (error) {
      console.error('Error during health check:', error);
      res.status(500).json({
        healthy: false,
        error: 'Health check failed',
        code: 'HEALTH_CHECK_ERROR'
      });
    }
  }
}

// Export singleton instance
export const mediaController = new MediaController();