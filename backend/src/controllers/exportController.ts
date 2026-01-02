/**
 * Export Controller
 * 
 * Handles export download endpoints and file serving for completed exports.
 */

import { Request, Response } from 'express';
import { createReadStream } from 'fs';
import { downloadService } from '../services/downloadService';
import { ValidationError } from '../types/validation';

export class ExportController {
  /**
   * Download completed export file
   * GET /api/exports/download/:jobId
   */
  async downloadExport(req: Request, res: Response): Promise<void> {
    try {
      const { jobId } = req.params;

      if (!jobId) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'Job ID is required'
        });
        return;
      }

      // Check if download is available
      const isAvailable = await downloadService.isDownloadAvailable(jobId);
      if (!isAvailable) {
        res.status(404).json({
          error: 'Not Found',
          message: 'Download not available or has expired'
        });
        return;
      }

      // Get download information
      const downloadInfo = await downloadService.getDownloadInfo(jobId);

      // Set appropriate headers for file download
      res.setHeader('Content-Type', downloadInfo.mimeType);
      res.setHeader('Content-Length', downloadInfo.fileSize);
      res.setHeader('Content-Disposition', `attachment; filename="${downloadInfo.fileName}"`);
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Expires', downloadInfo.expiresAt.toISOString());

      // Stream the file
      const fileStream = createReadStream(downloadInfo.filePath);
      
      fileStream.on('error', (error) => {
        console.error('File stream error:', error);
        if (!res.headersSent) {
          res.status(500).json({
            error: 'Internal Server Error',
            message: 'Failed to stream file'
          });
        }
      });

      fileStream.pipe(res);

    } catch (error) {
      console.error('Error downloading export:', error);
      
      if (error instanceof ValidationError) {
        res.status(400).json({
          error: 'Validation Error',
          message: error.message
        });
        return;
      }

      if (!res.headersSent) {
        res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to download export'
        });
      }
    }
  }

  /**
   * Get download information without downloading
   * GET /api/exports/info/:jobId
   */
  async getDownloadInfo(req: Request, res: Response): Promise<void> {
    try {
      const { jobId } = req.params;

      if (!jobId) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'Job ID is required'
        });
        return;
      }

      const downloadInfo = await downloadService.getDownloadInfo(jobId);
      const isAvailable = await downloadService.isDownloadAvailable(jobId);

      res.json({
        jobId: downloadInfo.jobId,
        fileName: downloadInfo.fileName,
        fileSize: downloadInfo.fileSize,
        mimeType: downloadInfo.mimeType,
        expiresAt: downloadInfo.expiresAt,
        isAvailable,
        downloadUrl: isAvailable ? `/api/exports/download/${jobId}` : null
      });

    } catch (error) {
      console.error('Error getting download info:', error);
      
      if (error instanceof ValidationError) {
        res.status(400).json({
          error: 'Validation Error',
          message: error.message
        });
        return;
      }

      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to get download information'
      });
    }
  }

  /**
   * Get download statistics
   * GET /api/exports/stats
   */
  async getDownloadStats(req: Request, res: Response): Promise<void> {
    try {
      const stats = await downloadService.getDownloadStats();
      res.json(stats);
    } catch (error) {
      console.error('Error getting download stats:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to retrieve download statistics'
      });
    }
  }

  /**
   * Clean up expired downloads (admin endpoint)
   * POST /api/exports/cleanup
   */
  async cleanupExpiredDownloads(req: Request, res: Response): Promise<void> {
    try {
      const cleanedCount = await downloadService.cleanupExpiredDownloads();
      
      res.json({
        message: 'Cleanup completed successfully',
        cleanedCount
      });
    } catch (error) {
      console.error('Error cleaning up downloads:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to cleanup expired downloads'
      });
    }
  }
}

export const exportController = new ExportController();