import { Router } from 'express';
import { syncController } from '../controllers/sync.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { defaultRateLimiter } from '../middleware/rateLimit.js';
import { noCachePrivate } from '../middleware/cachePolicy.js';

export const syncRouter = Router();

syncRouter.use(requireAuth, defaultRateLimiter, noCachePrivate);

syncRouter.post('/delta', (req, res, next) => syncController.syncDelta(req, res, next));
