/**
 * Media Cache Service
 * 
 * Caches YouTube metadata to avoid repeated API calls and improve performance.
 * Implements cache expiration and cleanup functionality.
 */

import { prisma } from '../lib/prisma';
import { MediaInfo } from '../types/timeline';
import { youtubeService } from './youtubeService';

export class MediaCacheService {
  private defaultCacheExpirationHours: number = 24; // 24 hours default
  private cleanupIntervalHours: number = 6; // Run cleanup every 6 hours

  constructor() {
    this.startCleanupScheduler();
  }

  /**
   * Gets cached metadata or fetches and caches new metadata
   */
  async getOrFetchMetadata(url: string): Promise<MediaInfo> {
    // First check if we have valid cached data
    const cached = await this.getCachedMetadata(url);
    if (cached) {
      return cached;
    }

    // Fetch fresh metadata from YouTube
    const metadata = await youtubeService.extractMetadata(url);
    
    // Cache the metadata
    await this.cacheMetadata(url, metadata);
    
    return metadata;
  }

  /**
   * Gets cached metadata if available and not expired
   */
  async getCachedMetadata(url: string): Promise<MediaInfo | null> {
    try {
      const cached = await prisma.mediaCache.findFirst({
        where: { youtubeUrl: url }
      });

      if (!cached) {
        return null;
      }

      // Check if cache has expired
      if (new Date() > cached.expiresAt) {
        // Remove expired cache entry
        await prisma.mediaCache.delete({
          where: { id: cached.id }
        });
        return null;
      }

      // Parse and return cached metadata
      return JSON.parse(cached.mediaInfo);
    } catch (error) {
      console.error('Error retrieving cached metadata:', error);
      return null;
    }
  }

  /**
   * Caches metadata for a YouTube URL
   */
  async cacheMetadata(url: string, metadata: MediaInfo, expirationHours?: number): Promise<void> {
    const expiration = expirationHours || this.defaultCacheExpirationHours;
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + expiration);

    try {
      // Check if entry exists
      const existing = await prisma.mediaCache.findFirst({
        where: { youtubeUrl: url }
      });

      if (existing) {
        // Update existing entry
        await prisma.mediaCache.update({
          where: { id: existing.id },
          data: {
            mediaInfo: JSON.stringify(metadata),
            cachedAt: new Date(),
            expiresAt: expiresAt
          }
        });
      } else {
        // Create new entry
        await prisma.mediaCache.create({
          data: {
            youtubeUrl: url,
            mediaInfo: JSON.stringify(metadata),
            cachedAt: new Date(),
            expiresAt: expiresAt
          }
        });
      }
    } catch (error) {
      console.error('Error caching metadata:', error);
      // Don't throw error - caching failure shouldn't break the main flow
    }
  }

  /**
   * Invalidates cache for a specific URL
   */
  async invalidateCache(url: string): Promise<void> {
    try {
      const existing = await prisma.mediaCache.findFirst({
        where: { youtubeUrl: url }
      });
      
      if (existing) {
        await prisma.mediaCache.delete({
          where: { id: existing.id }
        });
      }
    } catch (error) {
      // Ignore errors if cache entry doesn't exist
      console.log(`Cache entry not found for URL: ${url}`);
    }
  }

  /**
   * Clears all expired cache entries
   */
  async cleanupExpiredCache(): Promise<number> {
    try {
      const result = await prisma.mediaCache.deleteMany({
        where: {
          expiresAt: {
            lt: new Date()
          }
        }
      });

      console.log(`Cleaned up ${result.count} expired cache entries`);
      return result.count;
    } catch (error) {
      console.error('Error during cache cleanup:', error);
      return 0;
    }
  }

  /**
   * Clears all cache entries (for maintenance)
   */
  async clearAllCache(): Promise<number> {
    try {
      const result = await prisma.mediaCache.deleteMany({});
      console.log(`Cleared ${result.count} cache entries`);
      return result.count;
    } catch (error) {
      console.error('Error clearing cache:', error);
      return 0;
    }
  }

  /**
   * Gets cache statistics
   */
  async getCacheStats(): Promise<{
    totalEntries: number;
    expiredEntries: number;
    validEntries: number;
    oldestEntry?: Date;
    newestEntry?: Date;
  }> {
    try {
      const now = new Date();
      
      const [total, expired, oldest, newest] = await Promise.all([
        prisma.mediaCache.count(),
        prisma.mediaCache.count({
          where: { expiresAt: { lt: now } }
        }),
        prisma.mediaCache.findFirst({
          orderBy: { cachedAt: 'asc' },
          select: { cachedAt: true }
        }),
        prisma.mediaCache.findFirst({
          orderBy: { cachedAt: 'desc' },
          select: { cachedAt: true }
        })
      ]);

      return {
        totalEntries: total,
        expiredEntries: expired,
        validEntries: total - expired,
        oldestEntry: oldest?.cachedAt,
        newestEntry: newest?.cachedAt
      };
    } catch (error) {
      console.error('Error getting cache stats:', error);
      return {
        totalEntries: 0,
        expiredEntries: 0,
        validEntries: 0
      };
    }
  }

  /**
   * Batch cache multiple URLs
   */
  async batchCacheMetadata(urls: string[]): Promise<{ cached: number; failed: number }> {
    let cached = 0;
    let failed = 0;

    const results = await Promise.allSettled(
      urls.map(async (url) => {
        const metadata = await youtubeService.extractMetadata(url);
        await this.cacheMetadata(url, metadata);
        return url;
      })
    );

    results.forEach((result) => {
      if (result.status === 'fulfilled') {
        cached++;
      } else {
        failed++;
        console.error('Failed to cache URL:', result.reason);
      }
    });

    return { cached, failed };
  }

  /**
   * Preloads cache for commonly accessed URLs
   */
  async preloadCache(urls: string[]): Promise<void> {
    console.log(`Preloading cache for ${urls.length} URLs`);
    
    // Filter out URLs that are already cached and valid
    const urlsToCache = [];
    for (const url of urls) {
      const cached = await this.getCachedMetadata(url);
      if (!cached) {
        urlsToCache.push(url);
      }
    }

    if (urlsToCache.length > 0) {
      const result = await this.batchCacheMetadata(urlsToCache);
      console.log(`Preloaded ${result.cached} URLs, ${result.failed} failed`);
    } else {
      console.log('All URLs already cached');
    }
  }

  /**
   * Starts the automatic cleanup scheduler
   */
  private startCleanupScheduler(): void {
    // Run cleanup immediately on startup
    this.cleanupExpiredCache();

    // Schedule periodic cleanup
    setInterval(() => {
      this.cleanupExpiredCache();
    }, this.cleanupIntervalHours * 60 * 60 * 1000); // Convert hours to milliseconds

    console.log(`Cache cleanup scheduler started (runs every ${this.cleanupIntervalHours} hours)`);
  }

  /**
   * Updates cache expiration time for a URL
   */
  async extendCacheExpiration(url: string, additionalHours: number): Promise<boolean> {
    try {
      const cached = await prisma.mediaCache.findFirst({
        where: { youtubeUrl: url }
      });

      if (!cached) {
        return false;
      }

      const newExpiresAt = new Date(cached.expiresAt);
      newExpiresAt.setHours(newExpiresAt.getHours() + additionalHours);

      await prisma.mediaCache.update({
        where: { id: cached.id },
        data: { expiresAt: newExpiresAt }
      });

      return true;
    } catch (error) {
      console.error('Error extending cache expiration:', error);
      return false;
    }
  }

  /**
   * Closes database connection
   */
  async disconnect(): Promise<void> {
    // No need to disconnect with our wrapper
  }
}

// Export singleton instance
export const mediaCacheService = new MediaCacheService();