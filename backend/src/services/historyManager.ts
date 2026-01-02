/**
 * History Manager Service
 * 
 * Handles project history, auto-saving, and cleanup operations
 */

import { prisma } from '../lib/prisma';
import { v4 as uuidv4 } from 'uuid';

export interface ProjectData {
  userId: string;
  name: string;
  timelineData: any;
  exportSettings?: any;
}

export interface UpdateData {
  name?: string;
  timelineData?: any;
  exportSettings?: any;
}

class HistoryManager {
  /**
   * Create a new project
   */
  async createProject(data: ProjectData) {
    try {
      const project = await prisma.project.create({
        data: {
          id: uuidv4(),
          userId: data.userId,
          name: data.name,
          timelineData: JSON.stringify(data.timelineData),
          exportSettings: data.exportSettings ? JSON.stringify(data.exportSettings) : null,
        }
      });

      return {
        id: project.id,
        name: project.name,
        tracks: JSON.parse(project.timelineData).tracks || [],
        exportSettings: project.exportSettings ? JSON.parse(project.exportSettings) : null,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt
      };
    } catch (error) {
      console.error('Error creating project:', error);
      throw new Error('Failed to create project');
    }
  }

  /**
   * Get user projects
   */
  async getUserProjects(userId: string, limit: number = 10) {
    try {
      const projects = await prisma.project.findMany({
        where: {
          userId,
          deletedAt: null
        },
        orderBy: {
          updatedAt: 'desc'
        },
        take: limit
      });

      return projects.map(project => ({
        id: project.id,
        name: project.name,
        tracks: JSON.parse(project.timelineData).tracks || [],
        exportSettings: project.exportSettings ? JSON.parse(project.exportSettings) : null,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt
      }));
    } catch (error) {
      console.error('Error getting user projects:', error);
      throw new Error('Failed to retrieve projects');
    }
  }

  /**
   * Get a specific project
   */
  async getProject(projectId: string, userId: string) {
    try {
      const project = await prisma.project.findFirst({
        where: {
          id: projectId,
          userId,
          deletedAt: null
        }
      });

      if (!project) {
        return null;
      }

      return {
        id: project.id,
        name: project.name,
        tracks: JSON.parse(project.timelineData).tracks || [],
        exportSettings: project.exportSettings ? JSON.parse(project.exportSettings) : null,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt
      };
    } catch (error) {
      console.error('Error getting project:', error);
      throw new Error('Failed to retrieve project');
    }
  }

  /**
   * Update a project
   */
  async updateProject(projectId: string, userId: string, updateData: UpdateData) {
    try {
      const existingProject = await prisma.project.findFirst({
        where: {
          id: projectId,
          userId,
          deletedAt: null
        }
      });

      if (!existingProject) {
        throw new Error('Project not found or access denied');
      }

      const updateFields: any = {};
      
      if (updateData.name !== undefined) {
        updateFields.name = updateData.name;
      }
      
      if (updateData.timelineData !== undefined) {
        updateFields.timelineData = JSON.stringify(updateData.timelineData);
      }
      
      if (updateData.exportSettings !== undefined) {
        updateFields.exportSettings = updateData.exportSettings ? JSON.stringify(updateData.exportSettings) : null;
      }

      const updatedProject = await prisma.project.update({
        where: { id: projectId },
        data: updateFields
      });

      return {
        id: updatedProject.id,
        name: updatedProject.name,
        tracks: JSON.parse(updatedProject.timelineData).tracks || [],
        exportSettings: updatedProject.exportSettings ? JSON.parse(updatedProject.exportSettings) : null,
        createdAt: updatedProject.createdAt,
        updatedAt: updatedProject.updatedAt
      };
    } catch (error) {
      console.error('Error updating project:', error);
      throw error;
    }
  }

  /**
   * Auto-save project (simplified version)
   */
  async autoSaveProject(projectId: string, userId: string, updateData: UpdateData) {
    // For now, just call updateProject
    return this.updateProject(projectId, userId, updateData);
  }

  /**
   * Delete a project (soft delete)
   */
  async deleteProject(projectId: string, userId: string) {
    try {
      const project = await prisma.project.findFirst({
        where: {
          id: projectId,
          userId,
          deletedAt: null
        }
      });

      if (!project) {
        throw new Error('Project not found or access denied');
      }

      await prisma.project.update({
        where: { id: projectId },
        data: { deletedAt: new Date() }
      });
    } catch (error) {
      console.error('Error deleting project:', error);
      throw error;
    }
  }

  /**
   * Get projects near deletion threshold
   */
  async getProjectsNearDeletion(userId: string) {
    try {
      const twentyFiveDaysAgo = new Date(Date.now() - (25 * 24 * 60 * 60 * 1000));
      const thirtyDaysAgo = new Date(Date.now() - (30 * 24 * 60 * 60 * 1000));

      const projects = await prisma.project.findMany({
        where: {
          userId,
          deletedAt: null,
          updatedAt: {
            lt: twentyFiveDaysAgo,
            gte: thirtyDaysAgo
          }
        },
        orderBy: {
          updatedAt: 'desc'
        }
      });

      return projects;
    } catch (error) {
      console.error('Error getting projects near deletion:', error);
      return [];
    }
  }

  /**
   * Trigger manual cleanup
   */
  async triggerManualCleanup() {
    try {
      const thirtyDaysAgo = new Date(Date.now() - (30 * 24 * 60 * 60 * 1000));

      // Count projects to be deleted
      const projectsToDelete = await prisma.project.findMany({
        where: {
          deletedAt: null,
          updatedAt: {
            lt: thirtyDaysAgo
          },
          name: {
            startsWith: 'Untitled Project'
          }
        }
      });

      // Soft delete old untitled projects
      await prisma.project.updateMany({
        where: {
          deletedAt: null,
          updatedAt: {
            lt: thirtyDaysAgo
          },
          name: {
            startsWith: 'Untitled Project'
          }
        },
        data: {
          deletedAt: new Date()
        }
      });

      // Count preserved projects
      const preservedProjects = await prisma.project.count({
        where: {
          deletedAt: null,
          updatedAt: {
            lt: thirtyDaysAgo
          },
          name: {
            not: {
              startsWith: 'Untitled Project'
            }
          }
        }
      });

      return {
        deletedCount: projectsToDelete.length,
        preservedCount: preservedProjects
      };
    } catch (error) {
      console.error('Error during manual cleanup:', error);
      throw new Error('Failed to perform cleanup');
    }
  }
}

const historyManager = new HistoryManager();
export default historyManager;