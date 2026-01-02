// Jest setup file for global test configuration
import { jest } from '@jest/globals';
import dotenv from 'dotenv';
import path from 'path';

// Load test environment variables
dotenv.config({ path: path.join(__dirname, '../../.env.test') });

// Increase timeout for tests that might need to access external services
jest.setTimeout(30000);

// Mock external services for testing
jest.mock('../services/youtubeService', () => ({
  youtubeService: {
    validateYouTubeUrl: jest.fn((url: string) => {
      const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|embed\/|v\/)|youtu\.be\/)[\w-]+(&[\w=]*)?$/;
      return youtubeRegex.test(url);
    }),
    extractMetadata: jest.fn(async (url: string) => {
      if (!url || typeof url !== 'string') {
        throw new Error('Invalid URL format');
      }
      const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|embed\/|v\/)|youtu\.be\/)[\w-]+(&[\w=]*)?$/;
      if (!youtubeRegex.test(url)) {
        const error = new Error('Invalid YouTube URL format');
        (error as any).code = 'INVALID_URL_FORMAT';
        throw error;
      }
      return {
        url,
        title: 'Test Video Title',
        duration: 180,
        formats: [
          {
            formatId: '720p',
            resolution: '1280x720',
            fps: 30,
            filesize: 50000000
          }
        ],
        thumbnails: ['https://example.com/thumb.jpg']
      };
    }),
    validateAndExtractBatch: jest.fn(async (urls: string[]) => {
      return urls.map(url => {
        const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|embed\/|v\/)|youtu\.be\/)[\w-]+(&[\w=]*)?$/;
        if (youtubeRegex.test(url)) {
          return {
            url,
            valid: true,
            metadata: {
              url,
              title: 'Test Video Title',
              duration: 180,
              formats: [],
              thumbnails: []
            }
          };
        } else {
          return {
            url,
            valid: false,
            error: 'Invalid YouTube URL format',
            errorCode: 'INVALID_URL_FORMAT',
            retryable: false
          };
        }
      });
    }),
    isUrlAccessible: jest.fn(async (url: string) => {
      const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|embed\/|v\/)|youtu\.be\/)[\w-]+(&[\w=]*)?$/;
      if (!youtubeRegex.test(url)) {
        return {
          accessible: false,
          error: 'Invalid YouTube URL format',
          errorCode: 'INVALID_URL_FORMAT',
          retryable: false
        };
      }
      return {
        accessible: true,
        error: null,
        errorCode: null,
        retryable: false
      };
    }),
    getAvailableQualities: jest.fn(async (url: string) => {
      const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|embed\/|v\/)|youtu\.be\/)[\w-]+(&[\w=]*)?$/;
      if (!youtubeRegex.test(url)) {
        const error = new Error('Invalid YouTube URL format');
        (error as any).code = 'INVALID_URL_FORMAT';
        throw error;
      }
      return ['720p', '1080p'];
    }),
    extractMetadataWithFallback: jest.fn(async (url: string) => {
      const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|embed\/|v\/)|youtu\.be\/)[\w-]+(&[\w=]*)?$/;
      if (!youtubeRegex.test(url)) {
        const error = new Error('Invalid YouTube URL format');
        (error as any).code = 'INVALID_URL_FORMAT';
        throw error;
      }
      return {
        url,
        title: 'Test Video Title',
        duration: 180,
        formats: [],
        thumbnails: []
      };
    }),
    batchProcessWithFallback: jest.fn(async (urls: string[]) => {
      const successful: any[] = [];
      const failed: any[] = [];
      const networkErrors: any[] = [];

      urls.forEach(url => {
        const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|embed\/|v\/)|youtu\.be\/)[\w-]+(&[\w=]*)?$/;
        if (youtubeRegex.test(url)) {
          successful.push({
            url,
            metadata: {
              url,
              title: 'Test Video Title',
              duration: 180,
              formats: [],
              thumbnails: []
            }
          });
        } else {
          failed.push({
            url,
            error: 'Invalid YouTube URL format',
            errorCode: 'INVALID_URL_FORMAT',
            retryable: false
          });
        }
      });

      return { successful, failed, networkErrors };
    }),
    healthCheck: jest.fn(async () => ({
      healthy: true,
      message: 'YouTube service is operational',
      timestamp: new Date().toISOString()
    }))
  }
}));

// Mock database operations for testing
jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn().mockImplementation(() => ({
    project: {
      create: jest.fn(async (data: any) => ({
        id: 'test-project-id',
        name: data.data.name,
        timelineData: data.data.timelineData || { tracks: [] },
        exportSettings: data.data.exportSettings,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null
      })),
      findMany: jest.fn(async () => []),
      findUnique: jest.fn(async (query: any) => {
        if (query.where.id === 'non-existent-project-id') {
          return null;
        }
        return {
          id: query.where.id,
          name: 'Test Project',
          timelineData: { tracks: [] },
          exportSettings: {},
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null
        };
      }),
      update: jest.fn(async (data: any) => ({
        id: data.where.id,
        name: data.data.name || 'Updated Project',
        timelineData: data.data.timelineData || { tracks: [] },
        exportSettings: data.data.exportSettings || {},
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null
      })),
      delete: jest.fn(async (query: any) => ({
        id: query.where.id,
        name: 'Deleted Project',
        timelineData: { tracks: [] },
        exportSettings: {},
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: new Date()
      }))
    },
    exportJob: {
      create: jest.fn(async (data: any) => ({
        id: 'test-export-job-id',
        projectId: data.data.projectId,
        status: 'queued',
        progress: 0,
        outputUrl: null,
        error: null,
        createdAt: new Date(),
        completedAt: null
      })),
      findUnique: jest.fn(async () => ({
        id: 'test-export-job-id',
        projectId: 'test-project-id',
        status: 'processing',
        progress: 50,
        outputUrl: null,
        error: null,
        createdAt: new Date(),
        completedAt: null
      })),
      findMany: jest.fn(async () => [])
    },
    mediaCache: {
      findUnique: jest.fn(async () => null),
      upsert: jest.fn(async () => ({})),
      deleteMany: jest.fn(async () => ({ count: 0 }))
    }
  }))
}));