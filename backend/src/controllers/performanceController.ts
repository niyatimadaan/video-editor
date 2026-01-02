/**
 * Performance Controller
 * 
 * Handles performance monitoring and optimization endpoints
 * for memory management and system health.
 */

import { Request, Response } from 'express'
import { memoryManager } from '../services/memoryManager'
import { mediaCacheService } from '../services/mediaCacheService'
import { videoProcessor } from '../services/videoProcessor'

export class PerformanceController {
  /**
   * Get system memory statistics
   */
  async getMemoryStats(req: Request, res: Response): Promise<void> {
    try {
      const memoryStats = memoryManager.getMemoryStats()
      const memoryBreakdown = memoryManager.getMemoryBreakdown()
      const managerStatus = memoryManager.getStatus()

      res.json({
        success: true,
        data: {
          memory: memoryStats,
          breakdown: memoryBreakdown,
          status: managerStatus
        }
      })
    } catch (error) {
      console.error('Failed to get memory stats:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve memory statistics'
      })
    }
  }

  /**
   * Get cache statistics
   */
  async getCacheStats(req: Request, res: Response): Promise<void> {
    try {
      const cacheStats = await mediaCacheService.getCacheStats()

      res.json({
        success: true,
        data: cacheStats
      })
    } catch (error) {
      console.error('Failed to get cache stats:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve cache statistics'
      })
    }
  }

  /**
   * Optimize system memory
   */
  async optimizeMemory(req: Request, res: Response): Promise<void> {
    try {
      const result = await memoryManager.optimizeMemory()

      res.json({
        success: true,
        data: result
      })
    } catch (error) {
      console.error('Failed to optimize memory:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to optimize memory'
      })
    }
  }

  /**
   * Clean up temporary files
   */
  async cleanupTempFiles(req: Request, res: Response): Promise<void> {
    try {
      const { olderThanHours = 24 } = req.body

      await videoProcessor.cleanupTempFiles(olderThanHours)

      res.json({
        success: true,
        message: `Cleaned up temporary files older than ${olderThanHours} hours`
      })
    } catch (error) {
      console.error('Failed to cleanup temp files:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to cleanup temporary files'
      })
    }
  }

  /**
   * Clean up media cache
   */
  async cleanupCache(req: Request, res: Response): Promise<void> {
    try {
      const cleanedEntries = await mediaCacheService.cleanupExpiredCache()

      res.json({
        success: true,
        data: {
          message: 'Cache cleanup completed',
          entriesRemoved: cleanedEntries
        }
      })
    } catch (error) {
      console.error('Failed to cleanup cache:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to cleanup cache'
      })
    }
  }

  /**
   * Force garbage collection
   */
  async forceGarbageCollection(req: Request, res: Response): Promise<void> {
    try {
      const beforeStats = memoryManager.getMemoryStats()
      
      memoryManager.forceGarbageCollection()
      
      // Wait a moment for GC to complete
      await new Promise(resolve => setTimeout(resolve, 100))
      
      const afterStats = memoryManager.getMemoryStats()
      const memoryFreed = beforeStats.used - afterStats.used

      res.json({
        success: true,
        data: {
          message: 'Garbage collection completed',
          memoryFreed,
          beforeStats,
          afterStats
        }
      })
    } catch (error) {
      console.error('Failed to force garbage collection:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to force garbage collection'
      })
    }
  }

  /**
   * Get processing job statistics
   */
  async getJobStats(req: Request, res: Response): Promise<void> {
    try {
      const status = memoryManager.getStatus()

      res.json({
        success: true,
        data: {
          activeJobs: status.activeJobs,
          queuedJobs: status.queuedJobs,
          tempFiles: status.tempFiles,
          memoryStatus: status.status
        }
      })
    } catch (error) {
      console.error('Failed to get job stats:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve job statistics'
      })
    }
  }

  /**
   * Cancel a processing job
   */
  async cancelJob(req: Request, res: Response): Promise<void> {
    try {
      const { jobId } = req.params

      if (!jobId) {
        res.status(400).json({
          success: false,
          error: 'Job ID is required'
        })
        return
      }

      await memoryManager.cancelJob(jobId)

      res.json({
        success: true,
        message: `Job ${jobId} cancelled successfully`
      })
    } catch (error) {
      console.error('Failed to cancel job:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to cancel job'
      })
    }
  }

  /**
   * Get system health status
   */
  async getHealthStatus(req: Request, res: Response): Promise<void> {
    try {
      const memoryStats = memoryManager.getMemoryStats()
      const cacheStats = await mediaCacheService.getCacheStats()
      const managerStatus = memoryManager.getStatus()

      // Determine overall health
      let healthStatus = 'healthy'
      const issues: string[] = []

      if (memoryStats.percentage > 85) {
        healthStatus = 'critical'
        issues.push('High memory usage')
      } else if (memoryStats.percentage > 70) {
        healthStatus = 'warning'
        issues.push('Elevated memory usage')
      }

      if (cacheStats.expiredEntries > cacheStats.totalEntries * 0.5) {
        if (healthStatus === 'healthy') healthStatus = 'warning'
        issues.push('Many expired cache entries')
      }

      if (managerStatus.tempFiles > 100) {
        if (healthStatus === 'healthy') healthStatus = 'warning'
        issues.push('Many temporary files')
      }

      res.json({
        success: true,
        data: {
          status: healthStatus,
          issues,
          memory: memoryStats,
          cache: cacheStats,
          jobs: {
            active: managerStatus.activeJobs,
            queued: managerStatus.queuedJobs
          },
          timestamp: new Date().toISOString()
        }
      })
    } catch (error) {
      console.error('Failed to get health status:', error)
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve health status'
      })
    }
  }
}

export const performanceController = new PerformanceController()