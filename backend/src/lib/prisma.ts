/**
 * Prisma Client Wrapper
 * 
 * Provides a fallback implementation when Prisma client generation fails
 */

import { PrismaClient } from '@prisma/client';

let prisma: PrismaClient;

try {
  prisma = new PrismaClient();
} catch (error) {
  console.warn('Prisma client initialization failed, using fallback:', error);
  
  // Create a mock client for development
  prisma = {
    project: {
      create: async (data: any) => {
        console.log('Mock: Creating project', data);
        return {
          id: 'mock-id-' + Date.now(),
          ...data.data,
          createdAt: new Date(),
          updatedAt: new Date()
        };
      },
      findMany: async (query: any) => {
        console.log('Mock: Finding projects', query);
        return [];
      },
      findFirst: async (query: any) => {
        console.log('Mock: Finding first project', query);
        return null;
      },
      update: async (query: any) => {
        console.log('Mock: Updating project', query);
        return {
          id: query.where.id,
          ...query.data,
          updatedAt: new Date()
        };
      },
      count: async (query: any) => {
        console.log('Mock: Counting projects', query);
        return 0;
      },
      updateMany: async (query: any) => {
        console.log('Mock: Updating many projects', query);
        return { count: 0 };
      }
    },
    exportJob: {
      create: async (data: any) => {
        console.log('Mock: Creating export job', data);
        return {
          id: 'mock-job-' + Date.now(),
          ...data.data,
          createdAt: new Date()
        };
      },
      findMany: async (query: any) => {
        console.log('Mock: Finding export jobs', query);
        return [];
      },
      findFirst: async (query: any) => {
        console.log('Mock: Finding first export job', query);
        return null;
      },
      update: async (query: any) => {
        console.log('Mock: Updating export job', query);
        return {
          id: query.where.id,
          ...query.data,
          updatedAt: new Date()
        };
      }
    },
    mediaCache: {
      create: async (data: any) => {
        console.log('Mock: Creating media cache', data);
        return {
          id: 'mock-cache-' + Date.now(),
          ...data.data,
          cachedAt: new Date()
        };
      },
      findFirst: async (query: any) => {
        console.log('Mock: Finding media cache', query);
        return null;
      },
      update: async (query: any) => {
        console.log('Mock: Updating media cache', query);
        return {
          id: query.where.id,
          ...query.data
        };
      },
      delete: async (query: any) => {
        console.log('Mock: Deleting media cache', query);
        return { id: query.where.id };
      },
      deleteMany: async (query: any) => {
        console.log('Mock: Deleting many media cache entries', query);
        return { count: 0 };
      }
    }
  } as any;
}

export { prisma };
export default prisma;