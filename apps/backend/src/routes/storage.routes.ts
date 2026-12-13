import { Router } from 'express';
import { storageController } from '../controllers/storage.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { defaultRateLimiter } from '../middleware/rateLimit.js';
import { cacheablePrivatePhoto, noCachePrivate } from '../middleware/cachePolicy.js';

export const storageRouter = Router();

storageRouter.use(requireAuth, defaultRateLimiter);

storageRouter.get('/quota', noCachePrivate, (req, res, next) =>
  storageController.getQuota(req, res, next)
);

storageRouter.get('/:key(*)', cacheablePrivatePhoto, (req, res, next) =>
  storageController.getObject(req, res, next)
);
