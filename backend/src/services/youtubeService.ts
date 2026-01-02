/**
 * YouTube Media Extraction Service
 * 
 * Handles YouTube URL validation and metadata extraction using yt-dlp.
 * Supports various YouTube URL formats and provides comprehensive error handling.
 */

import { spawn } from 'child_process';
import YTDlpWrap from 'node-ytdlp-wrap';
import { MediaInfo, VideoFormat } from '../types/timeline';
import { ValidationError, YouTubeContentError, NetworkError } from '../types/validation';
import { errorLoggingService } from './errorLoggingService';
import { retryWithBackoff, withTimeout, DEFAULT_RETRY_OPTIONS } from '../utils/errorRecovery';

export class YouTubeService {
  private ytdlpPath: string;
  private readonly maxRetries: number = 3;
  private readonly retryDelay: number = 1000; // 1 second base delay

  constructor() {
    // Get the yt-dlp binary path
    this.ytdlpPath = YTDlpWrap.path;
  }

  /**
   * Validates YouTube URL format
   * Supports various YouTube URL formats:
   * - https://www.youtube.com/watch?v=VIDEO_ID
   * - https://youtube.com/watch?v=VIDEO_ID
   * - https://youtu.be/VIDEO_ID
   * - https://www.youtube.com/embed/VIDEO_ID
   * - https://www.youtube.com/v/VIDEO_ID
   */
  validateYouTubeUrl(url: string): boolean {
    if (!url || typeof url !== 'string') {
      return false;
    }

    const youtubePatterns = [
      // Standard watch URLs
      /^https?:\/\/(www\.)?youtube\.com\/watch\?v=[\w-]+(&[\w=]*)?$/,
      // Short URLs
      /^https?:\/\/youtu\.be\/[\w-]+(\?[\w=]*)?$/,
      // Embed URLs
      /^https?:\/\/(www\.)?youtube\.com\/embed\/[\w-]+(\?[\w=]*)?$/,
      // Direct video URLs
      /^https?:\/\/(www\.)?youtube\.com\/v\/[\w-]+(\?[\w=]*)?$/,
      // Playlist URLs with video
      /^https?:\/\/(www\.)?youtube\.com\/watch\?v=[\w-]+&list=[\w-]+(&[\w=]*)?$/,
      // Mobile URLs
      /^https?:\/\/m\.youtube\.com\/watch\?v=[\w-]+(&[\w=]*)?$/
    ];

    return youtubePatterns.some(pattern => pattern.test(url));
  }

  /**
   * Extracts video ID from various YouTube URL formats
   */
  private extractVideoId(url: string): string | null {
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/v\/)([^&\n?#]+)/,
      /youtube\.com\/watch\?.*v=([^&\n?#]+)/
    ];

    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match && match[1]) {
        return match[1];
      }
    }

    return null;
  }

  /**
   * Executes yt-dlp command and returns parsed output with enhanced error handling and recovery
   */
  private async executeYtDlp(url: string, args: string[], attempt: number = 1): Promise<any> {
    const context = {
      operation: 'youtube_metadata_extraction',
      additionalData: { url, args, attempt }
    };

    return withTimeout(
      () => retryWithBackoff(
        () => this.runYtDlpProcess(url, args),
        DEFAULT_RETRY_OPTIONS.youtube,
        context
      ),
      30000, // 30 second timeout
      context
    );
  }

  /**
   * Runs the actual yt-dlp process
   */
  private async runYtDlpProcess(url: string, args: string[]): Promise<any> {
    return new Promise((resolve, reject) => {
      const process = spawn(this.ytdlpPath, [...args, url]);
      
      let stdout = '';
      let stderr = '';

      process.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      process.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      process.on('close', (code) => {
        if (code === 0) {
          try {
            const result = JSON.parse(stdout);
            resolve(result);
          } catch (parseError) {
            const error = new ValidationError(
              `Failed to parse yt-dlp output: ${parseError instanceof Error ? parseError.message : 'Unknown error'}`,
              'PARSE_ERROR'
            );
            
            errorLoggingService.logError(
              error,
              {
                operation: 'youtube_parse_output',
                additionalData: { url, stdout: stdout.substring(0, 500) }
              },
              'PARSE_ERROR',
              'youtube'
            );
            
            reject(error);
          }
        } else {
          const error = this.parseYtDlpError(stderr, url);
          
          // Log the error with context
          errorLoggingService.logError(
            error,
            {
              operation: 'youtube_extraction',
              additionalData: { url, exitCode: code, stderr }
            },
            (error as any).code || 'YOUTUBE_ERROR',
            'youtube'
          );
          
          reject(error);
        }
      });

      process.on('error', (error) => {
        const validationError = new ValidationError(
          `Failed to execute yt-dlp: ${error.message}`,
          'EXECUTION_ERROR'
        );
        
        errorLoggingService.logError(
          validationError,
          {
            operation: 'youtube_process_execution',
            additionalData: { url, originalError: error.message }
          },
          'EXECUTION_ERROR',
          'youtube'
        );
        
        reject(validationError);
      });
    });
  }

  /**
   * Parses yt-dlp error messages and returns appropriate error types
   */
  private parseYtDlpError(stderr: string, url: string): Error {
    const errorMessage = stderr.toLowerCase();
    
    // Private video errors
    if (errorMessage.includes('private video') || errorMessage.includes('this video is private')) {
      return new YouTubeContentError(
        'This video is private and cannot be accessed. Please check if you have permission to view this content.',
        'PRIVATE_VIDEO'
      );
    }
    
    // Unavailable video errors
    if (errorMessage.includes('video unavailable') || 
        errorMessage.includes('video not available') ||
        errorMessage.includes('video has been removed') ||
        errorMessage.includes('this video does not exist')) {
      return new YouTubeContentError(
        'This video is unavailable or has been removed by the uploader.',
        'VIDEO_UNAVAILABLE'
      );
    }
    
    // Age-restricted content
    if (errorMessage.includes('age-restricted') || 
        errorMessage.includes('sign in to confirm your age')) {
      return new YouTubeContentError(
        'This video is age-restricted and cannot be processed. Age-restricted content requires authentication.',
        'AGE_RESTRICTED'
      );
    }
    
    // Geographic restrictions
    if (errorMessage.includes('geo-blocked') || 
        errorMessage.includes('not available in your country') ||
        errorMessage.includes('video is not available in your region')) {
      return new YouTubeContentError(
        'This video is not available in your region due to geographic restrictions.',
        'GEO_BLOCKED'
      );
    }
    
    // Copyright restrictions
    if (errorMessage.includes('copyright') || 
        errorMessage.includes('blocked due to copyright') ||
        errorMessage.includes('copyright claim')) {
      return new YouTubeContentError(
        'This video is blocked due to copyright restrictions and cannot be processed.',
        'COPYRIGHT_BLOCKED'
      );
    }
    
    // Live stream errors
    if (errorMessage.includes('live stream') || 
        errorMessage.includes('is live') ||
        errorMessage.includes('livestream')) {
      return new YouTubeContentError(
        'Live streams cannot be processed. Please wait until the stream ends and try again.',
        'LIVE_STREAM'
      );
    }
    
    // Premiere videos
    if (errorMessage.includes('premiere') || 
        errorMessage.includes('scheduled') ||
        errorMessage.includes('waiting for premiere')) {
      return new YouTubeContentError(
        'This video is scheduled for premiere and is not yet available for processing.',
        'PREMIERE_SCHEDULED'
      );
    }
    
    // Network-related errors (retryable)
    if (errorMessage.includes('network') || 
        errorMessage.includes('timeout') ||
        errorMessage.includes('connection') ||
        errorMessage.includes('unable to connect') ||
        errorMessage.includes('temporary failure') ||
        errorMessage.includes('503') ||
        errorMessage.includes('502') ||
        errorMessage.includes('504')) {
      return new NetworkError(
        'Network error: Unable to connect to YouTube. This may be a temporary issue, please try again later.'
      );
    }
    
    // Rate limiting (retryable after delay)
    if (errorMessage.includes('rate limit') || 
        errorMessage.includes('too many requests') ||
        errorMessage.includes('429')) {
      return new NetworkError(
        'Rate limit exceeded: Too many requests to YouTube. Please wait a moment and try again.'
      );
    }
    
    // YouTube server errors (retryable)
    if (errorMessage.includes('youtube is down') || 
        errorMessage.includes('server error') ||
        errorMessage.includes('internal server error') ||
        errorMessage.includes('500')) {
      return new NetworkError(
        'YouTube server error: YouTube is experiencing technical difficulties. Please try again later.'
      );
    }
    
    // Invalid video ID
    if (errorMessage.includes('invalid video id') || 
        errorMessage.includes('video id not found')) {
      return new YouTubeContentError(
        'Invalid video ID in the URL. Please check the URL and try again.',
        'INVALID_VIDEO_ID'
      );
    }
    
    // Playlist errors
    if (errorMessage.includes('playlist') && errorMessage.includes('not found')) {
      return new YouTubeContentError(
        'The specified playlist was not found or is not accessible.',
        'PLAYLIST_NOT_FOUND'
      );
    }
    
    // Generic error with original message for debugging
    return new ValidationError(
      `YouTube processing failed: ${stderr || 'Unknown error occurred'}`,
      'YOUTUBE_ERROR'
    );
  }

  /**
   * Extracts metadata from YouTube URL using yt-dlp with enhanced error handling and recovery
   */
  async extractMetadata(url: string): Promise<MediaInfo> {
    const context = {
      operation: 'extract_youtube_metadata',
      additionalData: { url }
    };

    // Validate URL format first
    if (!this.validateYouTubeUrl(url)) {
      const error = new ValidationError(
        `Invalid YouTube URL format: ${url}. Please provide a valid YouTube URL.`,
        'INVALID_URL_FORMAT'
      );
      
      errorLoggingService.logError(error, context, 'INVALID_URL_FORMAT', 'youtube');
      throw error;
    }

    try {
      errorLoggingService.logInfo(
        `Starting metadata extraction for URL: ${url}`,
        context,
        'METADATA_EXTRACTION_START'
      );

      // Use yt-dlp to extract metadata with retry and timeout
      const metadata = await this.executeYtDlp(url, [
        '--dump-json',
        '--no-download',
        '--no-warnings'
      ]);

      const mediaInfo = this.parseMetadataResponse(url, metadata);
      
      errorLoggingService.logInfo(
        `Successfully extracted metadata for: ${mediaInfo.title}`,
        {
          ...context,
          additionalData: {
            ...context.additionalData,
            title: mediaInfo.title,
            duration: mediaInfo.duration,
            formatCount: mediaInfo.formats.length
          }
        },
        'METADATA_EXTRACTION_SUCCESS'
      );

      return mediaInfo;

    } catch (error) {
      // Re-throw known error types (already logged in executeYtDlp)
      if (error instanceof YouTubeContentError || 
          error instanceof NetworkError || 
          error instanceof ValidationError) {
        throw error;
      }
      
      // Generic error for unknown issues
      const genericError = new ValidationError(
        `Failed to extract metadata from YouTube URL: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'METADATA_EXTRACTION_FAILED'
      );
      
      errorLoggingService.logError(
        genericError,
        {
          ...context,
          additionalData: {
            ...context.additionalData,
            originalError: error instanceof Error ? error.message : String(error)
          }
        },
        'METADATA_EXTRACTION_FAILED',
        'youtube'
      );
      
      throw genericError;
    }
  }

  /**
   * Parses metadata response from yt-dlp with graceful handling of missing data
   */
  private parseMetadataResponse(url: string, metadata: any): MediaInfo {
    // Parse available formats with graceful degradation
    const formats: VideoFormat[] = [];
    if (metadata.formats && Array.isArray(metadata.formats)) {
      for (const format of metadata.formats) {
        // Only include video formats (not audio-only)
        if (format.vcodec && format.vcodec !== 'none') {
          formats.push({
            formatId: format.format_id || 'unknown',
            resolution: format.resolution || `${format.width || 0}x${format.height || 0}`,
            fps: format.fps || 30,
            filesize: format.filesize || 0
          });
        }
      }
    }

    // Extract thumbnails with fallback
    const thumbnails: string[] = [];
    if (metadata.thumbnails && Array.isArray(metadata.thumbnails)) {
      thumbnails.push(
        ...metadata.thumbnails
          .map((thumb: any) => thumb.url)
          .filter(Boolean)
      );
    }

    // Provide fallback values for missing metadata
    const mediaInfo: MediaInfo = {
      url: url,
      title: metadata.title || 'Unknown Title',
      duration: metadata.duration || 0,
      formats: formats,
      thumbnails: thumbnails
    };

    // Validate that we have at least some usable data
    if (formats.length === 0) {
      throw new YouTubeContentError(
        'No video formats available for this content. The video may be audio-only or have restricted access.',
        'NO_VIDEO_FORMATS'
      );
    }

    return mediaInfo;
  }

  /**
   * Attempts to extract metadata with graceful degradation for network issues
   */
  async extractMetadataWithFallback(url: string): Promise<MediaInfo | null> {
    const context = {
      operation: 'extract_metadata_with_fallback',
      additionalData: { url }
    };

    try {
      return await this.extractMetadata(url);
    } catch (error) {
      // For network errors, return null to allow graceful degradation
      if (error instanceof NetworkError) {
        errorLoggingService.logWarning(
          `Network error extracting metadata for ${url}, using graceful degradation`,
          context,
          'METADATA_FALLBACK_NETWORK'
        );
        return null;
      }
      
      // Re-throw content errors as they are not recoverable
      throw error;
    }
  }

  /**
   * Validates and extracts metadata for multiple URLs with enhanced error handling
   */
  async validateAndExtractBatch(urls: string[]): Promise<{ url: string; metadata?: MediaInfo; error?: string; errorCode?: string; retryable?: boolean }[]> {
    const results = await Promise.allSettled(
      urls.map(async (url) => ({
        url,
        metadata: await this.extractMetadata(url)
      }))
    );

    return results.map((result, index) => {
      if (result.status === 'fulfilled') {
        return result.value;
      } else {
        const error = result.reason;
        let errorCode = 'UNKNOWN_ERROR';
        let retryable = false;

        if (error instanceof YouTubeContentError || 
            error instanceof NetworkError || 
            error instanceof ValidationError) {
          errorCode = error.code;
          retryable = error.retryable;
        }

        return {
          url: urls[index],
          error: error instanceof Error ? error.message : 'Unknown error',
          errorCode: errorCode,
          retryable: retryable
        };
      }
    });
  }

  /**
   * Batch processing with graceful degradation - continues processing even if some URLs fail
   */
  async batchProcessWithFallback(urls: string[]): Promise<{ 
    successful: { url: string; metadata: MediaInfo }[];
    failed: { url: string; error: string; errorCode: string; retryable: boolean }[];
    networkErrors: string[];
  }> {
    const results = await this.validateAndExtractBatch(urls);
    
    const successful: { url: string; metadata: MediaInfo }[] = [];
    const failed: { url: string; error: string; errorCode: string; retryable: boolean }[] = [];
    const networkErrors: string[] = [];

    results.forEach(result => {
      if (result.metadata) {
        successful.push({ url: result.url, metadata: result.metadata });
      } else if (result.error) {
        failed.push({
          url: result.url,
          error: result.error,
          errorCode: result.errorCode || 'UNKNOWN_ERROR',
          retryable: result.retryable || false
        });

        // Track network errors separately for retry logic
        if (result.errorCode === 'NETWORK_ERROR') {
          networkErrors.push(result.url);
        }
      }
    });

    return { successful, failed, networkErrors };
  }

  /**
   * Checks if a YouTube URL is accessible without extracting full metadata
   * Includes detailed error information for troubleshooting
   */
  async isUrlAccessible(url: string): Promise<{ 
    accessible: boolean; 
    error?: string; 
    errorCode?: string; 
    retryable?: boolean 
  }> {
    if (!this.validateYouTubeUrl(url)) {
      return { 
        accessible: false, 
        error: 'Invalid YouTube URL format', 
        errorCode: 'INVALID_URL_FORMAT',
        retryable: false 
      };
    }

    try {
      // Use yt-dlp to check if video is accessible (quick check)
      await this.executeYtDlp(url, [
        '--dump-json',
        '--no-download',
        '--no-warnings',
        '--skip-download'
      ]);
      return { accessible: true };
    } catch (error) {
      let errorCode = 'UNKNOWN_ERROR';
      let retryable = false;

      if (error instanceof YouTubeContentError || 
          error instanceof NetworkError || 
          error instanceof ValidationError) {
        errorCode = error.code;
        retryable = error.retryable;
      }

      return { 
        accessible: false, 
        error: error instanceof Error ? error.message : 'Unknown error',
        errorCode: errorCode,
        retryable: retryable
      };
    }
  }

  /**
   * Gets available quality options for a YouTube video with enhanced error handling
   */
  async getAvailableQualities(url: string): Promise<string[]> {
    try {
      const metadata = await this.extractMetadata(url);
      const qualities = new Set<string>();

      metadata.formats.forEach(format => {
        if (format.resolution && format.resolution !== 'audio only' && format.resolution !== '0x0') {
          qualities.add(format.resolution);
        }
      });

      const sortedQualities = Array.from(qualities).sort((a, b) => {
        const aHeight = parseInt(a.split('x')[1] || '0');
        const bHeight = parseInt(b.split('x')[1] || '0');
        return bHeight - aHeight; // Sort by height descending
      });

      if (sortedQualities.length === 0) {
        throw new YouTubeContentError(
          'No video quality options available for this content',
          'NO_QUALITY_OPTIONS'
        );
      }

      return sortedQualities;
    } catch (error) {
      if (error instanceof YouTubeContentError || 
          error instanceof NetworkError || 
          error instanceof ValidationError) {
        throw error;
      }
      throw new ValidationError(
        `Failed to get available qualities: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'QUALITY_EXTRACTION_FAILED'
      );
    }
  }

  /**
   * Health check method to verify yt-dlp is working properly
   */
  async healthCheck(): Promise<{ healthy: boolean; error?: string }> {
    try {
      // Test with a known stable YouTube video (if available)
      const testUrl = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'; // Rick Roll - usually stable
      const accessible = await this.isUrlAccessible(testUrl);
      
      if (accessible.accessible) {
        return { healthy: true };
      } else if (accessible.retryable) {
        return { healthy: false, error: 'Network connectivity issues detected' };
      } else {
        return { healthy: true }; // Content errors don't indicate system health issues
      }
    } catch (error) {
      return { 
        healthy: false, 
        error: `YouTube service health check failed: ${error instanceof Error ? error.message : 'Unknown error'}` 
      };
    }
  }
}

// Export singleton instance
export const youtubeService = new YouTubeService();