import { Router } from 'express';
import { auditController } from '../controllers/audit.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requireAdminKey } from '../middleware/adminAuth.js';
import { defaultRateLimiter } from '../middleware/rateLimit.js';
import { noCachePrivate } from '../middleware/cachePolicy.js';

export const auditRouter = Router();

// User's own security/activity audit events
auditRouter.get('/', requireAuth, defaultRateLimiter, noCachePrivate, (req, res, next) =>
  auditController.listUserEvents(req, res, next)
);

// Admin-protected audit & maintenance endpoints (X-Admin-Key)
auditRouter.get('/admin', requireAdminKey, noCachePrivate, (req, res, next) =>
  auditController.listAdminEvents(req, res, next)
);
auditRouter.get('/maintenance/audit', requireAdminKey, noCachePrivate, (req, res, next) =>
  auditController.auditOrphans(req, res, next)
);
auditRouter.post('/maintenance/cleanup', requireAdminKey, noCachePrivate, (req, res, next) =>
  auditController.cleanupOrphans(req, res, next)
);
