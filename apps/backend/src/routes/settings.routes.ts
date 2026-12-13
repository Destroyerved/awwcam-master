import { Router } from 'express';
import { settingsController } from '../controllers/settings.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { defaultRateLimiter } from '../middleware/rateLimit.js';
import { noCachePrivate } from '../middleware/cachePolicy.js';

export const settingsRouter = Router();

settingsRouter.use(requireAuth, defaultRateLimiter, noCachePrivate);

settingsRouter.get('/', (req, res, next) => settingsController.getSettings(req, res, next));
settingsRouter.put('/', (req, res, next) => settingsController.updateSettings(req, res, next));
