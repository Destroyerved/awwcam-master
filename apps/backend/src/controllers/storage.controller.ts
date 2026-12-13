import { Request, Response, NextFunction } from 'express';
import { quotaService } from '../services/quota.service.js';
import { storageService } from '../services/storage.service.js';
import { AppError } from '../utils/errors.js';

export class StorageController {
  public async getQuota(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const quota = await quotaService.getStats(req.auth!.userId);
      res.status(200).json({ data: quota });
    } catch (err) {
      next(err);
    }
  }

  public async getObject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawKey = req.params.key;
      const userId = req.auth!.userId;

      if (!rawKey || typeof rawKey !== 'string') {
        throw AppError.invalidRequest('Storage key parameter is required.');
      }

      if (!rawKey.startsWith(`users/${userId}/`)) {
        throw AppError.forbidden('Access to foreign storage key is prohibited.');
      }

      if (rawKey.startsWith(`users/${userId}/chunks/`)) {
        throw AppError.forbidden('Direct access to temporary chunk storage is prohibited.');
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
  }
}

export const storageController = new StorageController();
