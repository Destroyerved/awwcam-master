import { Router } from 'express';
import { storageService } from '../services/storage.service.js';
import { requireClientId } from '../middleware/auth.js';
import { defaultRateLimiter } from '../middleware/rateLimit.js';
import { cacheablePrivatePhoto } from '../middleware/cachePolicy.js';
import { AppError } from '../utils/errors.js';

export const storageRouter = Router();

// Storage route with client isolation
storageRouter.get('/:key(*)', requireClientId, defaultRateLimiter, cacheablePrivatePhoto, async (req, res, next) => {
  try {
    const rawKey = req.params.key;
    const clientId = req.clientId!;

    if (!rawKey || typeof rawKey !== 'string') {
      throw AppError.invalidRequest('Storage key parameter is required.');
    }

    // Verify key starts strictly with client prefix
    if (!rawKey.startsWith(`clients/${clientId}/`)) {
      throw AppError.forbidden('Access to foreign storage key is prohibited.');
    }

    const obj = await storageService.getObject(rawKey);
    if (!obj) {
      throw AppError.photoNotFound('Object not found in storage.');
    }

    res.setHeader('Content-Type', obj.mimeType);
    res.setHeader('Content-Length', obj.size);
    res.status(200).send(obj.data);
  } catch (err) {
    next(err);
  }
});
