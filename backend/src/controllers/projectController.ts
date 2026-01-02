/**
 * Project Controller
 * 
 * Handles all project-related API operations including CRUD operations
 * and export functionality for the YouTube Video Editor.
 */

import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { v4 as uuidv4 } from 'uuid';
import { validateProject, ValidationError, ExportSettings } from '../types';
import { exportQueue } from '../services/exportQueue';
import { formatEncoder } from '../services/formatEncoder';
import historyManager from '../services/historyManager';
import { notificationService } from '../services/notificationService';

export class ProjectController {
  /**
   * Create a new project
   * POST /api/projects
   */
  async createProject(req: Request, res: Response): Promise<void> {
    try {
      const { name, timelineData, exportSettings, userId = 'default-user' } = req.body;

      // Validate required fields
      if (!name || typeof name !== 'string' || !name.trim()) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'Project name is required and must be a non-empty string'
        });
        return;
      }

      // Create default timeline data if not provided
      const defaultTimelineData = timelineData || {
        tracks: [],
        duration: 0,
        settings: {
          fps: 30,
          resolution: '1080p',
          sampleRate: 44100
        }
      };

      // Create default export settings if not provided
      const defaultExportSettings = exportSettings || {
        resolution: '1080p',
        framerate: 30,
        bitrate: 5000000,
        format: 'mp4'
      };

      // Validate project data
      const projectData = { 
        name: name.trim(), 
        tracks: defaultTimelineData.tracks, 
        exportSettings: defaultExportSettings 
      };
      validateProject(projectData);

      // Use historyManager to create project with metadata
      const project = await historyManager.createProject({
        userId,
        name: name.trim(),
        timelineData: defaultTimelineData,
        exportSettings: defaultExportSettings
      });

      res.status(201).json({
        id: project.id,
        name: project.name,
        tracks: project.tracks,
        exportSettings: project.exportSettings,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt
      });
    } catch (error) {
      console.error('Error creating project:', error);
      
      if (error instanceof ValidationError) {
        res.status(400).json({
          error: 'Validation Error',
          message: error.message
        });
        return;
      }

      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to create project'
      });
    }
  }

  /**
   * List user projects
   * GET /api/projects
   */
  async listProjects(req: Request, res: Response): Promise<void> {
    try {
      const { userId = 'default-user', limit = '10', offset = '0' } = req.query;

      const limitNum = Math.min(parseInt(limit as string) || 10, 100);
      const offsetNum = Math.max(parseInt(offset as string) || 0, 0);

      // Use historyManager to get user projects
      const projects = await historyManager.getUserProjects(userId as string, limitNum + offsetNum);
      
      // Apply pagination manually since we need the total count
      const paginatedProjects = projects.slice(offsetNum, offsetNum + limitNum);
      const totalCount = projects.length;

      res.json({
        projects: paginatedProjects.map((project: any) => ({
          id: project.id,
          name: project.name,
          createdAt: project.createdAt,
          updatedAt: project.updatedAt,
          exportSettings: project.exportSettings
        })),
        pagination: {
          total: totalCount,
          limit: limitNum,
          offset: offsetNum,
          hasMore: offsetNum + limitNum < totalCount
        }
      });
    } catch (error) {
      console.error('Error listing projects:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to retrieve projects'
      });
    }
  }

  /**
   * Get project details
   * GET /api/projects/:id
   */
  async getProject(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { userId = 'default-user' } = req.query;

      if (!id) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'Project ID is required'
        });
        return;
      }

      // Use historyManager to get project
      const project = await historyManager.getProject(id, userId as string);

      if (!project) {
        res.status(404).json({
          error: 'Not Found',
          message: 'Project not found'
        });
        return;
      }

      res.json({
        id: project.id,
        name: project.name,
        tracks: project.tracks,
        exportSettings: project.exportSettings,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt
      });
    } catch (error) {
      console.error('Error getting project:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to retrieve project'
      });
    }
  }

  /**
   * Update project
   * PUT /api/projects/:id
   */
  async updateProject(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { name, timelineData, exportSettings, userId = 'default-user' } = req.body;

      if (!id) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'Project ID is required'
        });
        return;
      }

      // Prepare update data
      const updateData: any = {};
      
      if (name !== undefined) {
        if (!name || typeof name !== 'string' || !name.trim()) {
          res.status(400).json({
            error: 'Validation Error',
            message: 'Project name must be a non-empty string'
          });
          return;
        }
        updateData.name = name.trim();
      }

      if (timelineData !== undefined) {
        updateData.timelineData = timelineData;
      }

      if (exportSettings !== undefined) {
        updateData.exportSettings = exportSettings;
      }

      // Use historyManager to update project with automatic saving
      const updatedProject = await historyManager.updateProject(id, userId as string, updateData);

      res.json({
        id: updatedProject.id,
        name: updatedProject.name,
        tracks: updatedProject.tracks,
        exportSettings: updatedProject.exportSettings,
        createdAt: updatedProject.createdAt,
        updatedAt: updatedProject.updatedAt
      });
    } catch (error) {
      console.error('Error updating project:', error);
      
      if (error instanceof ValidationError) {
        res.status(400).json({
          error: 'Validation Error',
          message: error.message
        });
        return;
      }

      if (error instanceof Error && error.message === 'Project not found or access denied') {
        res.status(404).json({
          error: 'Not Found',
          message: 'Project not found'
        });
        return;
      }

      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to update project'
      });
    }
  }

  /**
   * Auto-save project changes (for real-time editing)
   * PATCH /api/projects/:id/autosave
   */
  async autoSaveProject(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { name, timelineData, exportSettings, userId = 'default-user' } = req.body;

      if (!id) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'Project ID is required'
        });
        return;
      }

      // Prepare update data
      const updateData: any = {};
      
      if (name !== undefined) {
        if (!name || typeof name !== 'string' || !name.trim()) {
          res.status(400).json({
            error: 'Validation Error',
            message: 'Project name must be a non-empty string'
          });
          return;
        }
        updateData.name = name.trim();
      }

      if (timelineData !== undefined) {
        updateData.timelineData = timelineData;
      }

      if (exportSettings !== undefined) {
        updateData.exportSettings = exportSettings;
      }

      // Use historyManager's auto-save with debouncing
      await historyManager.autoSaveProject(id, userId as string, updateData);

      res.json({
        message: 'Auto-save queued successfully',
        projectId: id,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error auto-saving project:', error);
      
      if (error instanceof ValidationError) {
        res.status(400).json({
          error: 'Validation Error',
          message: error.message
        });
        return;
      }

      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to auto-save project'
      });
    }
  }

  /**
   * Delete project (soft delete)
   * DELETE /api/projects/:id
   */
  async deleteProject(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { userId = 'default-user' } = req.query;

      if (!id) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'Project ID is required'
        });
        return;
      }

      // Use historyManager to delete project
      await historyManager.deleteProject(id, userId as string);

      res.status(204).send();
    } catch (error) {
      console.error('Error deleting project:', error);
      
      if (error instanceof Error && error.message.includes('not found')) {
        res.status(404).json({
          error: 'Not Found',
          message: 'Project not found'
        });
        return;
      }

      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to delete project'
      });
    }
  }

  /**
   * Get projects approaching deletion threshold
   * GET /api/projects/cleanup/notifications
   */
  async getCleanupNotifications(req: Request, res: Response): Promise<void> {
    try {
      const { userId = 'default-user' } = req.query;

      const projectsNearDeletion = await historyManager.getProjectsNearDeletion(userId as string);

      res.json({
        projects: projectsNearDeletion.map((project: any) => ({
          id: project.id,
          name: project.name,
          updatedAt: project.updatedAt,
          daysUntilDeletion: Math.max(0, 30 - Math.floor((Date.now() - project.updatedAt.getTime()) / (1000 * 60 * 60 * 24)))
        })),
        count: projectsNearDeletion.length
      });
    } catch (error) {
      console.error('Error getting cleanup notifications:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to retrieve cleanup notifications'
      });
    }
  }

  /**
   * Trigger manual cleanup (admin endpoint)
   * POST /api/projects/cleanup/trigger
   */
  async triggerManualCleanup(req: Request, res: Response): Promise<void> {
    try {
      // In a real application, you'd want to check admin permissions here
      const { adminKey } = req.body;
      
      if (adminKey !== process.env.ADMIN_CLEANUP_KEY) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'Invalid admin key'
        });
        return;
      }

      const result = await historyManager.triggerManualCleanup();

      res.json({
        message: 'Manual cleanup completed successfully',
        deletedCount: result.deletedCount,
        preservedCount: result.preservedCount,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error triggering manual cleanup:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to trigger cleanup'
      });
    }
  }

  /**
   * Get cleanup statistics
   * GET /api/projects/cleanup/stats
   */
  async getCleanupStats(req: Request, res: Response): Promise<void> {
    try {
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - (30 * 24 * 60 * 60 * 1000));
      const twentyFiveDaysAgo = new Date(now.getTime() - (25 * 24 * 60 * 60 * 1000));

      // Count projects eligible for deletion
      const eligibleForDeletion = await prisma.project.count({
        where: {
          updatedAt: {
            lt: thirtyDaysAgo
          },
          deletedAt: null,
          name: {
            startsWith: 'Untitled Project'
          }
        }
      });

      // Count projects approaching deletion
      const approachingDeletion = await prisma.project.count({
        where: {
          updatedAt: {
            lt: twentyFiveDaysAgo,
            gte: thirtyDaysAgo
          },
          deletedAt: null
        }
      });

      // Count preserved projects (manually saved)
      const preservedProjects = await prisma.project.count({
        where: {
          updatedAt: {
            lt: thirtyDaysAgo
          },
          deletedAt: null,
          name: {
            not: {
              startsWith: 'Untitled Project'
            }
          }
        }
      });

      res.json({
        eligibleForDeletion,
        approachingDeletion,
        preservedProjects,
        nextCleanupTime: this.getNextCleanupTime(),
        thresholdDays: 30,
        notificationDays: 25
      });
    } catch (error) {
      console.error('Error getting cleanup stats:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to retrieve cleanup statistics'
      });
    }
  }

  /**
   * Get next scheduled cleanup time
   */
  private getNextCleanupTime(): string {
    const now = new Date();
    const tomorrow2AM = new Date(now);
    
    // If it's already past 2 AM today, schedule for tomorrow
    if (now.getHours() >= 2) {
      tomorrow2AM.setDate(tomorrow2AM.getDate() + 1);
    }
    
    tomorrow2AM.setHours(2, 0, 0, 0);
    return tomorrow2AM.toISOString();
  }

  /**
   * Get user notification preferences
   * GET /api/projects/notifications/preferences
   */
  async getNotificationPreferences(req: Request, res: Response): Promise<void> {
    try {
      const { userId = 'default-user' } = req.query;

      const preferences = await notificationService.getUserNotificationPreferences(userId as string);

      res.json({
        preferences,
        message: 'Notification preferences retrieved successfully'
      });
    } catch (error) {
      console.error('Error getting notification preferences:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to retrieve notification preferences'
      });
    }
  }

  /**
   * Update user notification preferences
   * PUT /api/projects/notifications/preferences
   */
  async updateNotificationPreferences(req: Request, res: Response): Promise<void> {
    try {
      const { userId = 'default-user' } = req.query;
      const { email, enableEmailNotifications, enableInAppNotifications, notificationDays } = req.body;

      // Validate input
      if (enableEmailNotifications && (!email || !email.includes('@'))) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'Valid email address is required when enabling email notifications'
        });
        return;
      }

      if (notificationDays !== undefined && (notificationDays < 1 || notificationDays > 29)) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'Notification days must be between 1 and 29'
        });
        return;
      }

      const updatedPreferences = await notificationService.updateUserNotificationPreferences(
        userId as string,
        {
          email,
          enableEmailNotifications,
          enableInAppNotifications,
          notificationDays
        }
      );

      res.json({
        preferences: updatedPreferences,
        message: 'Notification preferences updated successfully'
      });
    } catch (error) {
      console.error('Error updating notification preferences:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to update notification preferences'
      });
    }
  }

  /**
   * Send test notification
   * POST /api/projects/notifications/test
   */
  async sendTestNotification(req: Request, res: Response): Promise<void> {
    try {
      const { userId = 'default-user' } = req.query;

      // Get user's projects near deletion for testing
      const projectsNearDeletion = await historyManager.getProjectsNearDeletion(userId as string);
      
      if (projectsNearDeletion.length === 0) {
        res.json({
          message: 'No projects approaching deletion threshold. Test notification not sent.',
          projectCount: 0
        });
        return;
      }

      const preferences = await notificationService.getUserNotificationPreferences(userId as string);
      await notificationService.sendDeletionThresholdNotifications(
        userId as string,
        projectsNearDeletion,
        preferences
      );

      res.json({
        message: 'Test notification sent successfully',
        projectCount: projectsNearDeletion.length,
        projects: projectsNearDeletion.map((p: any) => ({
          id: p.id,
          name: p.name,
          updatedAt: p.updatedAt
        }))
      });
    } catch (error) {
      console.error('Error sending test notification:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to send test notification'
      });
    }
  }

  /**
   * Export project
   * POST /api/projects/:id/export
   */
  async exportProject(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { userId = 'default-user', exportSettings } = req.body;

      if (!id) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'Project ID is required'
        });
        return;
      }

      // Check if project exists and belongs to user
      const project = await prisma.project.findFirst({
        where: {
          id,
          userId: userId as string,
          deletedAt: null
        }
      });

      if (!project) {
        res.status(404).json({
          error: 'Not Found',
          message: 'Project not found'
        });
        return;
      }

      // Validate export settings if provided
      if (exportSettings) {
        try {
          formatEncoder.validateExportSettings(exportSettings);
        } catch (error) {
          res.status(400).json({
            error: 'Validation Error',
            message: error instanceof Error ? error.message : 'Invalid export settings'
          });
          return;
        }
      }

      // Add job to export queue
      const jobId = await exportQueue.addJob(id, exportSettings);

      res.status(202).json({
        jobId,
        status: 'queued',
        progress: 0,
        message: 'Export job queued successfully'
      });
    } catch (error) {
      console.error('Error starting export:', error);
      
      if (error instanceof ValidationError) {
        res.status(400).json({
          error: 'Validation Error',
          message: error.message
        });
        return;
      }

      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to start export'
      });
    }
  }

  /**
   * Get export status
   * GET /api/projects/:id/export/status
   */
  async getExportStatus(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { jobId } = req.query;

      if (!id) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'Project ID is required'
        });
        return;
      }

      let jobStatus;
      
      if (jobId) {
        // Get specific job status
        jobStatus = await exportQueue.getJobStatus(jobId as string);
        
        if (!jobStatus) {
          res.status(404).json({
            error: 'Not Found',
            message: 'Export job not found'
          });
          return;
        }
        
        // Verify job belongs to the project
        if (jobStatus.projectId !== id) {
          res.status(404).json({
            error: 'Not Found',
            message: 'Export job not found for this project'
          });
          return;
        }
      } else {
        // Get all jobs for the project
        const allJobs = await exportQueue.getProjectJobs(id);
        
        if (allJobs.length === 0) {
          res.status(404).json({
            error: 'Not Found',
            message: 'No export jobs found for this project'
          });
          return;
        }
        
        // Return the most recent job
        jobStatus = allJobs[0];
      }

      res.json({
        jobId: jobStatus.id,
        projectId: jobStatus.projectId,
        status: jobStatus.status,
        progress: jobStatus.progress,
        outputUrl: jobStatus.outputUrl,
        error: jobStatus.errorMessage,
        createdAt: jobStatus.createdAt,
        completedAt: jobStatus.completedAt
      });
    } catch (error) {
      console.error('Error getting export status:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to retrieve export status'
      });
    }
  }

  /**
   * Cancel export job
   * DELETE /api/projects/:id/export/:jobId
   */
  async cancelExportJob(req: Request, res: Response): Promise<void> {
    try {
      const { id, jobId } = req.params;
      const { userId = 'default-user' } = req.query;

      if (!id || !jobId) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'Project ID and Job ID are required'
        });
        return;
      }

      // Verify project exists and belongs to user
      const project = await prisma.project.findFirst({
        where: {
          id,
          userId: userId as string,
          deletedAt: null
        }
      });

      if (!project) {
        res.status(404).json({
          error: 'Not Found',
          message: 'Project not found'
        });
        return;
      }

      // Cancel the job
      const cancelled = await exportQueue.cancelJob(jobId);

      if (!cancelled) {
        res.status(404).json({
          error: 'Not Found',
          message: 'Export job not found or cannot be cancelled'
        });
        return;
      }

      res.json({
        message: 'Export job cancelled successfully',
        jobId
      });
    } catch (error) {
      console.error('Error cancelling export job:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to cancel export job'
      });
    }
  }

  /**
   * Get export queue statistics
   * GET /api/projects/export/stats
   */
  async getExportStats(req: Request, res: Response): Promise<void> {
    try {
      const stats = exportQueue.getQueueStats();
      res.json(stats);
    } catch (error) {
      console.error('Error getting export stats:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to retrieve export statistics'
      });
    }
  }

  /**
   * Get supported export formats and quality presets
   * GET /api/projects/export/formats
   */
  async getExportFormats(req: Request, res: Response): Promise<void> {
    try {
      const formats = formatEncoder.getSupportedFormats();
      const qualityPresets = formatEncoder.getQualityPresets();
      
      res.json({
        formats,
        qualityPresets,
        defaultSettings: {
          resolution: '1080p',
          framerate: 30,
          format: 'mp4',
          quality: 'medium',
          videoCodec: 'h264',
          audioCodec: 'aac'
        }
      });
    } catch (error) {
      console.error('Error getting export formats:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to retrieve export formats'
      });
    }
  }
}

export const projectController = new ProjectController();