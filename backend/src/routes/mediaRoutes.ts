/**
 * Media Routes
 * 
 * Defines API routes for YouTube media validation and metadata extraction.
 */

import { Router } from 'express';
import { mediaController } from '../controllers/mediaController';

const router = Router();

// URL validation endpoint
router.post('/validate', (req, res) => mediaController.validateUrl(req, res));

// Metadata extraction endpoint
router.post('/metadata', (req, res) => mediaController.extractMetadata(req, res));

// Batch processing endpoint
router.post('/batch', (req, res) => mediaController.batchProcess(req, res));

// Video qualities endpoint
router.post('/qualities', (req, res) => mediaController.getQualities(req, res));

// Cache management endpoints
router.get('/cache/stats', (req, res) => mediaController.getCacheStats(req, res));
router.post('/cache/cleanup', (req, res) => mediaController.cleanupCache(req, res));
router.delete('/cache', (req, res) => mediaController.invalidateCache(req, res));

export default router;