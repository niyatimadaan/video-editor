/**
 * Export Queue Service
 * 
 * Manages background job processing for video exports with status tracking,
 * progress reporting, and error handling.
 */

import { PrismaClient } from '@prisma/client';
import { EventEmitter } from 'events';
import { videoProcessor } from './videoProcessor';
import { ValidationError, Project, ExportSettings } from '../types';
import { downloadService } from './downloadService';

const prisma = new PrismaClient();

export interface ExportJobData {
  id: string;
  projectId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress: number;
  outputUrl?: string;
  errorMessage?: string;
  createdAt: Date;
  completedAt?: Date;
}

export interface QueuedJob {
  jobId: string;
  projectId: string;
  exportSettings?: ExportSettings;
  retryCount: number;
  maxRetries: number;
}

export class ExportQueue extends EventEmitter {
  private isProcessing: boolean = false;
  private jobQueue: QueuedJob[] = [];
  private currentJob: QueuedJob | null = null;
  private processingInterval: NodeJS.Timeout | null = null;
  private readonly maxConcurrentJobs = 1; // Process one job at a time for now
  private readonly maxRetries = 3;
  private readonly processingIntervalMs = 1000; // Check for new jobs every second

  constructor() {
    super();
    // Start async initialization
    this.initialize();
  }

  /**
   * Initialize the export queue
   */
  private async initialize(): Promise<void> {
    await this.restorePendingJobs();
    this.startProcessing();
    this.scheduleCleanup();
  }

  /**
   * Restore pending jobs from database on startup
   */
  private async restorePendingJobs(): Promise<void> {
    try {
      const pendingJobs = await prisma.exportJob.findMany({
        where: {
          status: {
            in: ['queued', 'processing']
          }
        },
        orderBy: {
          createdAt: 'asc'
        }
      });

      console.log(`[ExportQueue] Found ${pendingJobs.length} pending jobs to restore`);

      for (const job of pendingJobs) {
        // Reset processing jobs back to queued
        if (job.status === 'processing') {
          await prisma.exportJob.update({
            where: { id: job.id },
            data: { status: 'queued', progress: 0 }
          });
        }

        const queuedJob: QueuedJob = {
          jobId: job.id,
          projectId: job.projectId,
          retryCount: 0,
          maxRetries: this.maxRetries
        };

        this.jobQueue.push(queuedJob);
        console.log(`[ExportQueue] Restored job ${job.id} to queue`);
      }
    } catch (error) {
      console.error('[ExportQueue] Failed to restore pending jobs:', error);
    }
  }

  /**
   * Add a new export job to the queue
   */
  async addJob(projectId: string, exportSettings?: ExportSettings): Promise<string> {
    try {
      // Validate that project exists
      const project = await prisma.project.findFirst({
        where: {
          id: projectId,
          deletedAt: null
        }
      });

      if (!project) {
        throw new ValidationError('Project not found');
      }

      // Create export job in database
      const exportJob = await prisma.exportJob.create({
        data: {
          projectId,
          status: 'queued',
          progress: 0
        }
      });

      // Add to processing queue
      const queuedJob: QueuedJob = {
        jobId: exportJob.id,
        projectId,
        exportSettings,
        retryCount: 0,
        maxRetries: this.maxRetries
      };

      this.jobQueue.push(queuedJob);
      
      console.log(`Export job ${exportJob.id} added to queue for project ${projectId}`);
      console.log(`[ExportQueue] Current queue length: ${this.jobQueue.length}`);
      this.emit('jobQueued', { jobId: exportJob.id, projectId });

      return exportJob.id;
    } catch (error) {
      console.error('Failed to add export job:', error);
      throw error;
    }
  }

  /**
   * Get export job status
   */
  async getJobStatus(jobId: string): Promise<ExportJobData | null> {
    try {
      const exportJob = await prisma.exportJob.findUnique({
        where: { id: jobId }
      });

      if (!exportJob) {
        return null;
      }

      return {
        id: exportJob.id,
        projectId: exportJob.projectId,
        status: exportJob.status as 'queued' | 'processing' | 'completed' | 'failed',
        progress: exportJob.progress,
        outputUrl: exportJob.outputUrl || undefined,
        errorMessage: exportJob.errorMessage || undefined,
        createdAt: exportJob.createdAt,
        completedAt: exportJob.completedAt || undefined
      };
    } catch (error) {
      console.error('Failed to get job status:', error);
      return null;
    }
  }

  /**
   * Get all jobs for a project
   */
  async getProjectJobs(projectId: string): Promise<ExportJobData[]> {
    try {
      const exportJobs = await prisma.exportJob.findMany({
        where: { projectId },
        orderBy: { createdAt: 'desc' }
      });

      return exportJobs.map(job => ({
        id: job.id,
        projectId: job.projectId,
        status: job.status as 'queued' | 'processing' | 'completed' | 'failed',
        progress: job.progress,
        outputUrl: job.outputUrl || undefined,
        errorMessage: job.errorMessage || undefined,
        createdAt: job.createdAt,
        completedAt: job.completedAt || undefined
      }));
    } catch (error) {
      console.error('Failed to get project jobs:', error);
      return [];
    }
  }

  /**
   * Cancel a queued job
   */
  async cancelJob(jobId: string): Promise<boolean> {
    try {
      // Remove from queue if it's there
      const queueIndex = this.jobQueue.findIndex(job => job.jobId === jobId);
      if (queueIndex !== -1) {
        this.jobQueue.splice(queueIndex, 1);
      }

      // Update database status
      const result = await prisma.exportJob.updateMany({
        where: {
          id: jobId,
          status: { in: ['queued', 'processing'] }
        },
        data: {
          status: 'failed',
          errorMessage: 'Job cancelled by user',
          completedAt: new Date()
        }
      });

      if (result.count > 0) {
        console.log(`Export job ${jobId} cancelled`);
        this.emit('jobCancelled', { jobId });
        return true;
      }

      return false;
    } catch (error) {
      console.error('Failed to cancel job:', error);
      return false;
    }
  }

  /**
   * Get queue debug info
   */
  getQueueDebugInfo() {
    return {
      isProcessing: this.isProcessing,
      queueLength: this.jobQueue.length,
      currentJob: this.currentJob,
      hasInterval: !!this.processingInterval,
      queue: this.jobQueue
    };
  }

  /**
   * Start the job processing loop
   */
  private startProcessing(): void {
    if (this.processingInterval) {
      return;
    }

    this.processingInterval = setInterval(() => {
      this.processNextJob();
    }, this.processingIntervalMs);

    console.log('Export queue processing started');
  }

  /**
   * Stop the job processing loop
   */
  stopProcessing(): void {
    if (this.processingInterval) {
      clearInterval(this.processingInterval);
      this.processingInterval = null;
    }
    console.log('Export queue processing stopped');
  }

  /**
   * Process the next job in the queue
   */
  private async processNextJob(): Promise<void> {
    // Debug logging
    if (this.jobQueue.length > 0) {
      console.log(`[ExportQueue] Checking queue: ${this.jobQueue.length} jobs, isProcessing: ${this.isProcessing}`);
    }
    
    if (this.isProcessing || this.jobQueue.length === 0) {
      return;
    }

    this.isProcessing = true;
    this.currentJob = this.jobQueue.shift()!;
    console.log(`[ExportQueue] Picked up job ${this.currentJob.jobId} from queue`);

    try {
      await this.executeJob(this.currentJob);
    } catch (error) {
      console.error('Error processing job:', error);
      await this.handleJobFailure(this.currentJob, error);
    } finally {
      this.currentJob = null;
      this.isProcessing = false;
    }
  }

  /**
   * Execute a single export job
   */
  private async executeJob(job: QueuedJob): Promise<void> {
    console.log(`Starting export job ${job.jobId} for project ${job.projectId}`);

    try {
      // Update job status to processing
      await this.updateJobStatus(job.jobId, 'processing', 0);
      this.emit('jobStarted', { jobId: job.jobId, projectId: job.projectId });

      // Get project data
      const project = await prisma.project.findUnique({
        where: { id: job.projectId }
      });

      if (!project) {
        throw new ValidationError('Project not found');
      }

      // Parse timelineData and exportSettings from JSON strings
      const timelineData = typeof project.timelineData === 'string' 
        ? JSON.parse(project.timelineData) 
        : project.timelineData;
      
      const exportSettingsFromDb = project.exportSettings 
        ? (typeof project.exportSettings === 'string' 
            ? JSON.parse(project.exportSettings) 
            : project.exportSettings)
        : null;

      // Prepare project data for processing
      const projectData: Project = {
        id: project.id,
        name: project.name,
        tracks: timelineData?.tracks || [],
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
        exportSettings: job.exportSettings || exportSettingsFromDb || {
          resolution: '1080p',
          framerate: 30,
          bitrate: 5000000,
          format: 'mp4'
        }
      };

      // Validate project has content to export
      if (!projectData.tracks || projectData.tracks.length === 0) {
        throw new ValidationError('Project has no tracks to export');
      }

      const hasVideoClips = projectData.tracks.some(track => 
        track.type === 'video' && track.clips && track.clips.length > 0
      );

      if (!hasVideoClips) {
        throw new ValidationError('Project must have at least one video clip to export');
      }

      // Update progress to 10% - project validation complete
      await this.updateJobProgress(job.jobId, 10);

      // Process the video with progress callbacks
      const outputPath = await this.processVideoWithProgress(projectData, job.jobId);

      // Update progress to 90% - processing complete
      await this.updateJobProgress(job.jobId, 90);

      // Generate output URL (in a real app, this would be a CDN URL or signed URL)
      const outputUrl = `/api/exports/download/${job.jobId}`;

      // Complete the job
      await this.completeJob(job.jobId, outputUrl, outputPath);
      
      console.log(`Export job ${job.jobId} completed successfully`);
      this.emit('jobCompleted', { 
        jobId: job.jobId, 
        projectId: job.projectId, 
        outputUrl 
      });

    } catch (error) {
      console.error(`Export job ${job.jobId} failed:`, error);
      throw error;
    }
  }

  /**
   * Process video with progress updates
   */
  private async processVideoWithProgress(project: Project, jobId: string): Promise<string> {
    // This is a simplified progress tracking - in a real implementation,
    // you'd want more granular progress from the video processor
    
    try {
      // Update progress to 20% - starting video processing
      await this.updateJobProgress(jobId, 20);

      // Process the video (this will take the most time)
      const outputPath = await videoProcessor.renderFinalVideo(project);

      // Update progress to 80% - video processing complete
      await this.updateJobProgress(jobId, 80);

      return outputPath;
    } catch (error) {
      throw new ValidationError(`Video processing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Handle job failure with retry logic
   */
  private async handleJobFailure(job: QueuedJob, error: any): Promise<void> {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
    
    if (job.retryCount < job.maxRetries) {
      // Retry the job
      job.retryCount++;
      this.jobQueue.unshift(job); // Add back to front of queue for retry
      
      console.log(`Retrying export job ${job.jobId} (attempt ${job.retryCount}/${job.maxRetries})`);
      
      await this.updateJobStatus(job.jobId, 'queued', 0, undefined, 
        `Retry ${job.retryCount}/${job.maxRetries}: ${errorMessage}`);
      
      this.emit('jobRetry', { 
        jobId: job.jobId, 
        projectId: job.projectId, 
        retryCount: job.retryCount,
        error: errorMessage 
      });
    } else {
      // Mark job as failed
      await this.updateJobStatus(job.jobId, 'failed', 0, undefined, errorMessage);
      
      console.log(`Export job ${job.jobId} failed permanently after ${job.maxRetries} retries`);
      this.emit('jobFailed', { 
        jobId: job.jobId, 
        projectId: job.projectId, 
        error: errorMessage 
      });
    }
  }

  /**
   * Update job status in database
   */
  private async updateJobStatus(
    jobId: string, 
    status: 'queued' | 'processing' | 'completed' | 'failed',
    progress: number,
    outputUrl?: string,
    errorMessage?: string
  ): Promise<void> {
    try {
      const updateData: any = {
        status,
        progress
      };

      if (outputUrl) {
        updateData.outputUrl = outputUrl;
      }

      if (errorMessage) {
        updateData.errorMessage = errorMessage;
      }

      if (status === 'completed' || status === 'failed') {
        updateData.completedAt = new Date();
      }

      await prisma.exportJob.update({
        where: { id: jobId },
        data: updateData
      });
    } catch (error) {
      console.error('Failed to update job status:', error);
    }
  }

  /**
   * Update job progress
   */
  private async updateJobProgress(jobId: string, progress: number): Promise<void> {
    try {
      await prisma.exportJob.update({
        where: { id: jobId },
        data: { progress: Math.min(100, Math.max(0, progress)) }
      });

      this.emit('jobProgress', { jobId, progress });
    } catch (error) {
      console.error('Failed to update job progress:', error);
    }
  }

  /**
   * Complete a job successfully
   */
  private async completeJob(jobId: string, outputUrl: string, outputPath: string): Promise<void> {
    await this.updateJobStatus(jobId, 'completed', 100, outputUrl);
    
    // Store the actual file path for download handling
    console.log(`Job ${jobId} output stored at: ${outputPath}`);

    // Get project and user info for notification
    const exportJob = await prisma.exportJob.findUnique({
      where: { id: jobId },
      include: { project: true }
    });

    if (exportJob) {
      // Send completion notification
      await downloadService.sendCompletionNotification(jobId, exportJob.project.userId);
      
      // Schedule cleanup of temporary files (keep final output)
      setTimeout(async () => {
        await downloadService.cleanupExportFiles(jobId, true);
      }, 5000); // Clean up temp files after 5 seconds
    }
  }

  /**
   * Get queue statistics
   */
  getQueueStats(): {
    queueLength: number;
    isProcessing: boolean;
    currentJobId: string | null;
  } {
    return {
      queueLength: this.jobQueue.length,
      isProcessing: this.isProcessing,
      currentJobId: this.currentJob?.jobId || null
    };
  }

  /**
   * Clean up old completed/failed jobs
   */
  async cleanupOldJobs(olderThanDays: number = 7): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

      const result = await prisma.exportJob.deleteMany({
        where: {
          status: { in: ['completed', 'failed'] },
          completedAt: {
            lt: cutoffDate
          }
        }
      });

      console.log(`Cleaned up ${result.count} old export jobs`);
      return result.count;
    } catch (error) {
      console.error('Failed to cleanup old jobs:', error);
      return 0;
    }
  }

  /**
   * Schedule periodic cleanup of old jobs and expired downloads
   */
  private scheduleCleanup(): void {
    // Run cleanup every 6 hours
    setInterval(async () => {
      try {
        console.log('Running scheduled cleanup...');
        
        // Clean up old export jobs (older than 7 days)
        await this.cleanupOldJobs(7);
        
        // Clean up expired downloads
        await downloadService.cleanupExpiredDownloads();
        
        console.log('Scheduled cleanup completed');
      } catch (error) {
        console.error('Scheduled cleanup failed:', error);
      }
    }, 6 * 60 * 60 * 1000); // 6 hours in milliseconds
  }
}

// Export singleton instance
export const exportQueue = new ExportQueue();