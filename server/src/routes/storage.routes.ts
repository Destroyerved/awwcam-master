import { Router } from 'express';
import { storageService } from '../services/storage.service.js';
import { requireClientId } from '../middleware/auth.js';
import { AppError } from '../utils/errors.js';

export const storageRouter = Router();

// Storage route with client isolation
storageRouter.get('/:key(*)', requireClientId, async (req, res, next) => {
  try {
    const key = req.params.key;
    const clientId = req.clientId!;

    // Ensure the key strictly belongs to the requesting client
    if (!key.startsWith(`clients/${clientId}/`)) {
      throw AppError.forbidden('Access to foreign storage key is prohibited.');
    }

    const obj = await storageService.getObject(key);
    if (!obj) {
      throw AppError.photoNotFound('Object not found in storage.');
    }

    res.setHeader('Content-Type', obj.mimeType);
    res.setHeader('Content-Length', obj.size);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.status(200).send(obj.data);
  } catch (err) {
    next(err);
  }
});
