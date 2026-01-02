/**
 * Performance Routes
 * 
 * API routes for performance monitoring and optimization
 */

import { Router } from 'express'
import { performanceController } from '../controllers/performanceController'

const router = Router()

// Memory management routes
router.get('/memory/stats', performanceController.getMemoryStats.bind(performanceController))
router.post('/memory/optimize', performanceController.optimizeMemory.bind(performanceController))
router.post('/memory/gc', performanceController.forceGarbageCollection.bind(performanceController))

// Cache management routes
router.get('/cache/stats', performanceController.getCacheStats.bind(performanceController))
router.post('/cache/cleanup', performanceController.cleanupCache.bind(performanceController))

// File management routes
router.post('/files/cleanup', performanceController.cleanupTempFiles.bind(performanceController))

// Job management routes
router.get('/jobs/stats', performanceController.getJobStats.bind(performanceController))
router.delete('/jobs/:jobId', performanceController.cancelJob.bind(performanceController))

// System health routes
router.get('/health', performanceController.getHealthStatus.bind(performanceController))

export default router