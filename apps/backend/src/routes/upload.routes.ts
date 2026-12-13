import express, { Router } from 'express';
import { uploadController } from '../controllers/upload.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadRateLimiter, defaultRateLimiter } from '../middleware/rateLimit.js';
import { noCachePrivate } from '../middleware/cachePolicy.js';

export const uploadRouter = Router();

uploadRouter.use(requireAuth, noCachePrivate);

uploadRouter.post('/init', uploadRateLimiter, (req, res, next) =>
  uploadController.initUpload(req, res, next)
);

uploadRouter.put(
  '/:uploadId/chunks/:index',
  defaultRateLimiter,
  express.raw({ type: 'application/octet-stream', limit: '15mb' }),
  (req, res, next) => uploadController.uploadChunk(req, res, next)
);

uploadRouter.post('/:uploadId/complete', uploadRateLimiter, (req, res, next) =>
  uploadController.completeUpload(req, res, next)
);
