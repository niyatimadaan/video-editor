/**
 * Project Routes
 * 
 * Defines API routes for project CRUD operations and export functionality.
 */

import { Router } from 'express';
import { projectController } from '../controllers/projectController';

const router = Router();

// Project CRUD operations
router.post('/', (req, res) => projectController.createProject(req, res));
router.get('/', (req, res) => projectController.listProjects(req, res));
router.get('/:id', (req, res) => projectController.getProject(req, res));
router.put('/:id', (req, res) => projectController.updateProject(req, res));
router.delete('/:id', (req, res) => projectController.deleteProject(req, res));

// Auto-save endpoint for real-time editing
router.patch('/:id/autosave', (req, res) => projectController.autoSaveProject(req, res));

// Cleanup notifications
router.get('/cleanup/notifications', (req, res) => projectController.getCleanupNotifications(req, res));

// Admin cleanup endpoints
router.post('/cleanup/trigger', (req, res) => projectController.triggerManualCleanup(req, res));
router.get('/cleanup/stats', (req, res) => projectController.getCleanupStats(req, res));

// Notification endpoints
router.get('/notifications/preferences', (req, res) => projectController.getNotificationPreferences(req, res));
router.put('/notifications/preferences', (req, res) => projectController.updateNotificationPreferences(req, res));
router.post('/notifications/test', (req, res) => projectController.sendTestNotification(req, res));

// Export operations
router.post('/:id/export', (req, res) => projectController.exportProject(req, res));
router.get('/:id/export/status', (req, res) => projectController.getExportStatus(req, res));
router.delete('/:id/export/:jobId', (req, res) => projectController.cancelExportJob(req, res));

// Export queue statistics
router.get('/export/stats', (req, res) => projectController.getExportStats(req, res));

// Export formats and presets
router.get('/export/formats', (req, res) => projectController.getExportFormats(req, res));

export default router;