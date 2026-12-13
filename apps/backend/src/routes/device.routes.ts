import { Router } from 'express';
import { deviceController } from '../controllers/device.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { defaultRateLimiter } from '../middleware/rateLimit.js';
import { noCachePrivate } from '../middleware/cachePolicy.js';

export const deviceRouter = Router();

deviceRouter.use(requireAuth, defaultRateLimiter, noCachePrivate);

deviceRouter.get('/', (req, res, next) => deviceController.listDevices(req, res, next));
deviceRouter.post('/', (req, res, next) => deviceController.registerDevice(req, res, next));
deviceRouter.patch('/:id', (req, res, next) => deviceController.updateDevice(req, res, next));
deviceRouter.delete('/:id', (req, res, next) => deviceController.revokeDevice(req, res, next));
