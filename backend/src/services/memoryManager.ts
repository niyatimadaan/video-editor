/**
 * Memory Management Service
 * 
 * Provides comprehensive memory management for video processing operations,
 * including memory monitoring, cleanup, and optimization strategies.
 */

import { promises as fs } from 'fs'
import path from 'path'
import os from 'os'
import { EventEmitter } from 'events'

export interface MemoryStats {
  used: number
  total: number
  free: number
  percentage: number
  heapUsed: number
  heapTotal: number
  external: number
}

export interface MemoryThresholds {
  warning: number // Percentage
  critical: number // Percentage
  cleanup: number // Percentage
}

export interface ProcessingJob {
  id: string
  type: 'video' | 'audio' | 'image'
  estimatedMemory: number
  actualMemory: number
  startTime: number
  tempFiles: string[]
  priority: number
}

export class MemoryManager extends EventEmitter {
  private thresholds: MemoryThresholds
  private activeJobs: Map<string, ProcessingJob> = new Map()
  private tempFiles: Set<string> = new Set()
  private monitoringInterval: NodeJS.Timeout | null = null
  private cleanupInterval: NodeJS.Timeout | null = null
  private maxConcurrentJobs: number = 3
  private jobQueue: ProcessingJob[] = []

  constructor(thresholds: Partial<MemoryThresholds> = {}) {
    super()
    
    this.thresholds = {
      warning: 90,  // Increased since FFmpeg streams from disk efficiently
      critical: 95, // Only block at very high memory usage
      cleanup: 98,  // Emergency cleanup threshold
      ...thresholds
    }

    this.startMonitoring()
    this.startPeriodicCleanup()
  }

  /**
   * Get current memory statistics
   */
  getMemoryStats(): MemoryStats {
    const memUsage = process.memoryUsage()
    const totalMemory = this.getTotalSystemMemory()
    const freeMemory = this.getFreeSystemMemory()
    const usedMemory = totalMemory - freeMemory

    return {
      used: usedMemory,
      total: totalMemory,
      free: freeMemory,
      percentage: (usedMemory / totalMemory) * 100,
      heapUsed: memUsage.heapUsed,
      heapTotal: memUsage.heapTotal,
      external: memUsage.external
    }
  }

  /**
   * Register a processing job
   */
  async registerJob(job: Omit<ProcessingJob, 'startTime' | 'actualMemory'>): Promise<boolean> {
    const fullJob: ProcessingJob = {
      ...job,
      startTime: Date.now(),
      actualMemory: 0
    }

    // Check if we can start the job immediately
    if (this.canStartJob(fullJob)) {
      this.activeJobs.set(job.id, fullJob)
      this.emit('jobStarted', fullJob)
      return true
    } else {
      // Queue the job
      this.jobQueue.push(fullJob)
      this.jobQueue.sort((a, b) => b.priority - a.priority) // Higher priority first
      this.emit('jobQueued', fullJob)
      
      // Try to start queued jobs (in case memory frees up)
      await this.processJobQueue()
      
      return false
    }
  }

  /**
   * Update job memory usage
   */
  updateJobMemory(jobId: string, memoryUsage: number): void {
    const job = this.activeJobs.get(jobId)
    if (job) {
      job.actualMemory = memoryUsage
      this.emit('jobMemoryUpdated', job)
    }
  }

  /**
   * Complete a processing job
   */
  async completeJob(jobId: string): Promise<void> {
    const job = this.activeJobs.get(jobId)
    if (!job) return

    // Clean up job temp files
    await this.cleanupJobFiles(job)
    
    this.activeJobs.delete(jobId)
    this.emit('jobCompleted', job)

    // Try to start queued jobs
    await this.processJobQueue()
  }

  /**
   * Cancel a processing job
   */
  async cancelJob(jobId: string): Promise<void> {
    // Remove from active jobs
    const activeJob = this.activeJobs.get(jobId)
    if (activeJob) {
      await this.cleanupJobFiles(activeJob)
      this.activeJobs.delete(jobId)
      this.emit('jobCancelled', activeJob)
    }

    // Remove from queue
    const queueIndex = this.jobQueue.findIndex(job => job.id === jobId)
    if (queueIndex !== -1) {
      const queuedJob = this.jobQueue.splice(queueIndex, 1)[0]
      this.emit('jobCancelled', queuedJob)
    }

    // Try to start queued jobs
    await this.processJobQueue()
  }

  /**
   * Register temporary file for cleanup
   */
  registerTempFile(filePath: string): void {
    this.tempFiles.add(filePath)
  }

  /**
   * Unregister temporary file
   */
  unregisterTempFile(filePath: string): void {
    this.tempFiles.delete(filePath)
  }

  /**
   * Force garbage collection if available
   */
  forceGarbageCollection(): void {
    if (global.gc) {
      global.gc()
      this.emit('garbageCollected')
    } else {
      console.warn('Garbage collection not available. Run with --expose-gc flag.')
    }
  }

  /**
   * Perform emergency cleanup
   */
  async emergencyCleanup(): Promise<void> {
    console.log('Performing emergency memory cleanup...')

    // Cancel low-priority jobs
    const lowPriorityJobs = Array.from(this.activeJobs.values())
      .filter(job => job.priority < 50)
      .sort((a, b) => a.priority - b.priority)

    for (const job of lowPriorityJobs.slice(0, 2)) {
      await this.cancelJob(job.id)
    }

    // Clean up temp files
    await this.cleanupTempFiles()

    // Force garbage collection
    this.forceGarbageCollection()

    // Clear caches if available
    this.emit('emergencyCleanup')
  }

  /**
   * Get memory usage by category
   */
  getMemoryBreakdown(): MemoryBreakdown {
    const stats = this.getMemoryStats()
    const jobMemory = Array.from(this.activeJobs.values())
      .reduce((sum, job) => sum + job.actualMemory, 0)

    return {
      system: stats.used - stats.heapUsed,
      heap: stats.heapUsed,
      external: stats.external,
      jobs: jobMemory,
      available: stats.free,
      total: stats.total
    }
  }

  /**
   * Optimize memory usage
   */
  async optimizeMemory(): Promise<OptimizationResult> {
    const beforeStats = this.getMemoryStats()
    let actions: string[] = []

    // Clean up temp files
    const cleanedFiles = await this.cleanupTempFiles()
    if (cleanedFiles > 0) {
      actions.push(`Cleaned ${cleanedFiles} temp files`)
    }

    // Force garbage collection
    this.forceGarbageCollection()
    actions.push('Forced garbage collection')

    // Wait a moment for GC to complete
    await new Promise(resolve => setTimeout(resolve, 100))

    const afterStats = this.getMemoryStats()
    const memoryFreed = beforeStats.used - afterStats.used

    return {
      memoryFreed,
      actions,
      beforeStats,
      afterStats
    }
  }

  /**
   * Check if a job can start based on memory constraints
   */
  private canStartJob(job: ProcessingJob): boolean {
    const stats = this.getMemoryStats()
    
    // Check memory threshold
    if (stats.percentage > this.thresholds.warning) {
      console.log(`[MemoryManager] Job ${job.id} blocked: memory ${stats.percentage.toFixed(1)}% > warning threshold ${this.thresholds.warning}%`);
      return false
    }

    // Check concurrent job limit
    if (this.activeJobs.size >= this.maxConcurrentJobs) {
      console.log(`[MemoryManager] Job ${job.id} blocked: ${this.activeJobs.size} active jobs >= max ${this.maxConcurrentJobs}`);
      return false
    }

    // Check if estimated memory usage would exceed limits
    const currentJobMemory = Array.from(this.activeJobs.values())
      .reduce((sum, activeJob) => sum + activeJob.estimatedMemory, 0)
    
    const projectedMemory = currentJobMemory + job.estimatedMemory
    const projectedPercentage = ((stats.used + projectedMemory) / stats.total) * 100

    if (projectedPercentage >= this.thresholds.critical) {
      console.log(`[MemoryManager] Job ${job.id} blocked: projected memory ${projectedPercentage.toFixed(1)}% >= critical threshold ${this.thresholds.critical}%`);
      return false
    }

    console.log(`[MemoryManager] Job ${job.id} can start: memory ${stats.percentage.toFixed(1)}%, active jobs: ${this.activeJobs.size}/${this.maxConcurrentJobs}`);
    return true
  }

  /**
   * Process job queue
   */
  private async processJobQueue(): Promise<void> {
    while (this.jobQueue.length > 0 && this.activeJobs.size < this.maxConcurrentJobs) {
      const nextJob = this.jobQueue[0]
      
      if (this.canStartJob(nextJob)) {
        this.jobQueue.shift()
        this.activeJobs.set(nextJob.id, nextJob)
        this.emit('jobStarted', nextJob)
      } else {
        break // Can't start any more jobs right now
      }
    }
  }

  /**
   * Clean up files associated with a job
   */
  private async cleanupJobFiles(job: ProcessingJob): Promise<void> {
    const cleanupPromises = job.tempFiles.map(async (filePath) => {
      try {
        await fs.unlink(filePath)
        this.tempFiles.delete(filePath)
      } catch (error) {
        console.warn(`Failed to cleanup job file ${filePath}:`, error)
      }
    })

    await Promise.allSettled(cleanupPromises)
  }

  /**
   * Clean up all temporary files
   */
  private async cleanupTempFiles(): Promise<number> {
    let cleanedCount = 0
    const cleanupPromises = Array.from(this.tempFiles).map(async (filePath) => {
      try {
        const stats = await fs.stat(filePath)
        const age = Date.now() - stats.mtime.getTime()
        
        // Clean up files older than 1 hour
        if (age > 60 * 60 * 1000) {
          await fs.unlink(filePath)
          this.tempFiles.delete(filePath)
          cleanedCount++
        }
      } catch (error) {
        // File might not exist, remove from tracking
        this.tempFiles.delete(filePath)
      }
    })

    await Promise.allSettled(cleanupPromises)
    return cleanedCount
  }

  /**
   * Start memory monitoring
   */
  private startMonitoring(): void {
    this.monitoringInterval = setInterval(async () => {
      const stats = this.getMemoryStats()
      
      if (stats.percentage > this.thresholds.cleanup) {
        this.emergencyCleanup()
      } else if (stats.percentage > this.thresholds.critical) {
        this.emit('memoryPressure', 'critical', stats)
      } else if (stats.percentage > this.thresholds.warning) {
        this.emit('memoryPressure', 'warning', stats)
      }

      this.emit('memoryStats', stats)
      
      // Try to process queued jobs
      await this.processJobQueue()
    }, 5000) // Check every 5 seconds
  }

  /**
   * Start periodic cleanup
   */
  private startPeriodicCleanup(): void {
    this.cleanupInterval = setInterval(async () => {
      await this.cleanupTempFiles()
      
      // Force GC every 10 minutes if memory usage is high
      const stats = this.getMemoryStats()
      if (stats.percentage > this.thresholds.warning) {
        this.forceGarbageCollection()
      }
    }, 10 * 60 * 1000) // Every 10 minutes
  }

  /**
   * Get total system memory
   */
  private getTotalSystemMemory(): number {
    return os.totalmem()
  }

  /**
   * Get free system memory
   */
  private getFreeSystemMemory(): number {
    return os.freemem()
  }

  /**
   * Stop monitoring and cleanup
   */
  destroy(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval)
    }
    
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval)
    }

    // Cancel all active jobs
    Array.from(this.activeJobs.keys()).forEach(jobId => {
      this.cancelJob(jobId)
    })
  }

  /**
   * Get current status
   */
  getStatus(): MemoryManagerStatus {
    const stats = this.getMemoryStats()
    
    return {
      memoryStats: stats,
      activeJobs: this.activeJobs.size,
      queuedJobs: this.jobQueue.length,
      tempFiles: this.tempFiles.size,
      status: this.getMemoryStatus(stats.percentage),
      thresholds: this.thresholds
    }
  }

  /**
   * Get memory status level
   */
  private getMemoryStatus(percentage: number): 'normal' | 'warning' | 'critical' {
    if (percentage > this.thresholds.critical) {
      return 'critical'
    } else if (percentage > this.thresholds.warning) {
      return 'warning'
    } else {
      return 'normal'
    }
  }
}

export interface MemoryBreakdown {
  system: number
  heap: number
  external: number
  jobs: number
  available: number
  total: number
}

export interface OptimizationResult {
  memoryFreed: number
  actions: string[]
  beforeStats: MemoryStats
  afterStats: MemoryStats
}

export interface MemoryManagerStatus {
  memoryStats: MemoryStats
  activeJobs: number
  queuedJobs: number
  tempFiles: number
  status: 'normal' | 'warning' | 'critical'
  thresholds: MemoryThresholds
}

// Export singleton instance
export const memoryManager = new MemoryManager()