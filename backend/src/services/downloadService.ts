/**
 * Download Service
 * 
 * Handles download links for completed exports, file cleanup,
 * and completion notifications.
 */

import { promises as fs } from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';
import { ValidationError } from '../types/validation';

const prisma = new PrismaClient();

export interface DownloadInfo {
  jobId: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  mimeType: string;
  expiresAt: Date;
}

export class DownloadService {
  private outputDir: string;
  private downloadExpiryHours: number;

  constructor() {
    this.outputDir = process.env.OUTPUT_DIR || path.join(process.cwd(), 'output');
    this.downloadExpiryHours = parseInt(process.env.DOWNLOAD_EXPIRY_HOURS || '24');
  }

  /**
   * Generate download link for completed export
   */
  async generateDownloadLink(jobId: string): Promise<string> {
    try {
      // Verify export job exists and is completed
      const exportJob = await prisma.exportJob.findUnique({
        where: { id: jobId },
        include: { project: true }
      });

      if (!exportJob) {
        throw new ValidationError('Export job not found');
      }

      if (exportJob.status !== 'completed') {
        throw new ValidationError('Export job is not completed');
      }

      if (!exportJob.outputUrl) {
        throw new ValidationError('No output file available for this export');
      }

      // Extract file path from output URL
      const fileName = path.basename(exportJob.outputUrl);
      const filePath = path.join(this.outputDir, fileName);

      // Verify file exists
      try {
        await fs.access(filePath);
      } catch (error) {
        throw new ValidationError('Export file not found on disk');
      }

      // Generate secure download URL
      const downloadUrl = `/api/exports/download/${jobId}`;
      
      return downloadUrl;
    } catch (error) {
      console.error('Failed to generate download link:', error);
      throw error;
    }
  }

  /**
   * Get download information for a job
   */
  async getDownloadInfo(jobId: string): Promise<DownloadInfo> {
    try {
      const exportJob = await prisma.exportJob.findUnique({
        where: { id: jobId },
        include: { project: true }
      });

      if (!exportJob) {
        throw new ValidationError('Export job not found');
      }

      if (exportJob.status !== 'completed') {
        throw new ValidationError('Export job is not completed');
      }

      if (!exportJob.outputUrl) {
        throw new ValidationError('No output file available for this export');
      }

      // Extract file information
      const fileName = path.basename(exportJob.outputUrl);
      const filePath = path.join(this.outputDir, fileName);

      // Get file stats
      const stats = await fs.stat(filePath);
      
      // Determine MIME type based on file extension
      const ext = path.extname(fileName).toLowerCase();
      const mimeType = this.getMimeType(ext);

      // Calculate expiry time
      const expiresAt = new Date(exportJob.completedAt!);
      expiresAt.setHours(expiresAt.getHours() + this.downloadExpiryHours);

      return {
        jobId,
        fileName,
        filePath,
        fileSize: stats.size,
        mimeType,
        expiresAt
      };
    } catch (error) {
      console.error('Failed to get download info:', error);
      throw error;
    }
  }

  /**
   * Check if download is still available (not expired)
   */
  async isDownloadAvailable(jobId: string): Promise<boolean> {
    try {
      const downloadInfo = await this.getDownloadInfo(jobId);
      return new Date() < downloadInfo.expiresAt;
    } catch (error) {
      return false;
    }
  }

  /**
   * Clean up temporary files after export completion
   */
  async cleanupExportFiles(jobId: string, keepFinalOutput: boolean = true): Promise<void> {
    try {
      const exportJob = await prisma.exportJob.findUnique({
        where: { id: jobId }
      });

      if (!exportJob) {
        console.warn(`Export job ${jobId} not found for cleanup`);
        return;
      }

      // Clean up temporary files in temp directory
      // This would typically include intermediate processing files
      const tempDir = process.env.TEMP_DIR || path.join(process.cwd(), 'temp');
      
      try {
        const tempFiles = await fs.readdir(tempDir);
        const jobTempFiles = tempFiles.filter(file => file.includes(jobId));
        
        for (const file of jobTempFiles) {
          const filePath = path.join(tempDir, file);
          try {
            await fs.unlink(filePath);
            console.log(`Cleaned up temp file: ${file}`);
          } catch (error) {
            console.warn(`Failed to cleanup temp file ${file}:`, error);
          }
        }
      } catch (error) {
        console.warn('Failed to read temp directory for cleanup:', error);
      }

      // Optionally clean up final output file (for storage management)
      if (!keepFinalOutput && exportJob.outputUrl) {
        const fileName = path.basename(exportJob.outputUrl);
        const outputPath = path.join(this.outputDir, fileName);
        
        try {
          await fs.unlink(outputPath);
          console.log(`Cleaned up output file: ${fileName}`);
          
          // Update database to reflect file removal
          await prisma.exportJob.update({
            where: { id: jobId },
            data: { outputUrl: null }
          });
        } catch (error) {
          console.warn(`Failed to cleanup output file ${fileName}:`, error);
        }
      }
    } catch (error) {
      console.error('Failed to cleanup export files:', error);
    }
  }

  /**
   * Clean up expired downloads
   */
  async cleanupExpiredDownloads(): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setHours(cutoffDate.getHours() - this.downloadExpiryHours);

      // Find completed jobs older than expiry time
      const expiredJobs = await prisma.exportJob.findMany({
        where: {
          status: 'completed',
          completedAt: {
            lt: cutoffDate
          },
          outputUrl: {
            not: null
          }
        }
      });

      let cleanedCount = 0;

      for (const job of expiredJobs) {
        try {
          await this.cleanupExportFiles(job.id, false); // Remove final output
          cleanedCount++;
        } catch (error) {
          console.warn(`Failed to cleanup expired job ${job.id}:`, error);
        }
      }

      console.log(`Cleaned up ${cleanedCount} expired downloads`);
      return cleanedCount;
    } catch (error) {
      console.error('Failed to cleanup expired downloads:', error);
      return 0;
    }
  }

  /**
   * Send completion notification (placeholder for future implementation)
   */
  async sendCompletionNotification(jobId: string, userId: string): Promise<void> {
    try {
      const exportJob = await prisma.exportJob.findUnique({
        where: { id: jobId },
        include: { project: true }
      });

      if (!exportJob) {
        console.warn(`Export job ${jobId} not found for notification`);
        return;
      }

      // In a real application, this would send email, push notification, etc.
      console.log(`Export completion notification for user ${userId}:`);
      console.log(`- Project: ${exportJob.project.name}`);
      console.log(`- Job ID: ${jobId}`);
      console.log(`- Status: ${exportJob.status}`);
      console.log(`- Download available until: ${new Date(Date.now() + this.downloadExpiryHours * 60 * 60 * 1000)}`);

      // TODO: Implement actual notification system
      // - Email notifications
      // - WebSocket real-time notifications
      // - Push notifications for mobile apps
      
    } catch (error) {
      console.error('Failed to send completion notification:', error);
    }
  }

  /**
   * Get MIME type for file extension
   */
  private getMimeType(extension: string): string {
    const mimeTypes: Record<string, string> = {
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
      '.avi': 'video/x-msvideo',
      '.mov': 'video/quicktime',
      '.mkv': 'video/x-matroska'
    };

    return mimeTypes[extension] || 'application/octet-stream';
  }

  /**
   * Get download statistics
   */
  async getDownloadStats(): Promise<{
    totalCompletedExports: number;
    availableDownloads: number;
    expiredDownloads: number;
    totalStorageUsed: number;
  }> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setHours(cutoffDate.getHours() - this.downloadExpiryHours);

      const [totalCompleted, availableCount, expiredCount] = await Promise.all([
        prisma.exportJob.count({
          where: { status: 'completed' }
        }),
        prisma.exportJob.count({
          where: {
            status: 'completed',
            completedAt: { gte: cutoffDate },
            outputUrl: { not: null }
          }
        }),
        prisma.exportJob.count({
          where: {
            status: 'completed',
            completedAt: { lt: cutoffDate },
            outputUrl: { not: null }
          }
        })
      ]);

      // Calculate total storage used
      let totalStorageUsed = 0;
      try {
        const files = await fs.readdir(this.outputDir);
        for (const file of files) {
          const filePath = path.join(this.outputDir, file);
          const stats = await fs.stat(filePath);
          totalStorageUsed += stats.size;
        }
      } catch (error) {
        console.warn('Failed to calculate storage usage:', error);
      }

      return {
        totalCompletedExports: totalCompleted,
        availableDownloads: availableCount,
        expiredDownloads: expiredCount,
        totalStorageUsed
      };
    } catch (error) {
      console.error('Failed to get download stats:', error);
      return {
        totalCompletedExports: 0,
        availableDownloads: 0,
        expiredDownloads: 0,
        totalStorageUsed: 0
      };
    }
  }
}

export const downloadService = new DownloadService();