/**
 * Export Routes
 * 
 * Defines API routes for export download functionality.
 */

import { Router } from 'express';
import { exportController } from '../controllers/exportController';
import { exportQueue } from '../services/exportQueue';

const router = Router();

// Download completed export
router.get('/download/:jobId', (req, res) => exportController.downloadExport(req, res));

// Get download information
router.get('/info/:jobId', (req, res) => exportController.getDownloadInfo(req, res));

// Download statistics
router.get('/stats', (req, res) => exportController.getDownloadStats(req, res));

// Cleanup expired downloads (admin endpoint)
router.post('/cleanup', (req, res) => exportController.cleanupExpiredDownloads(req, res));

// Debug: Get queue status
router.get('/queue/debug', (req, res) => {
  res.json(exportQueue.getQueueDebugInfo());
});

// Debug: Get DB jobs
router.get('/queue/db', async (req, res) => {
  const { default: prisma } = await import('../lib/prisma');
  const jobs = await prisma.exportJob.findMany({
    orderBy: { createdAt: 'desc' },
    take: 10
  });
  res.json(jobs);
});

// Debug: Clear all stuck jobs
router.post('/queue/clear', async (req, res) => {
  const { default: prisma } = await import('../lib/prisma');
  const result = await prisma.exportJob.updateMany({
    where: {
      status: {
        in: ['queued', 'processing']
      }
    },
    data: {
      status: 'failed',
      errorMessage: 'Cancelled - queue cleared',
      completedAt: new Date()
    }
  });
  res.json({ message: `Cleared ${result.count} stuck jobs` });
});

export default router;