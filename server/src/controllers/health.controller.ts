import { Request, Response } from 'express';
import { getDatabase } from '../repositories/db.js';
import { storageService } from '../services/storage.service.js';

export class HealthController {
  public async getHealth(_req: Request, res: Response): Promise<void> {
    let dbStatus = 'ok';
    let storageStatus = 'ok';

    try {
      const db = getDatabase();
      db.prepare('SELECT 1').get();
    } catch {
      dbStatus = 'degraded';
    }

    try {
      await storageService.listKeys('');
    } catch {
      storageStatus = 'degraded';
    }

    const isHealthy = dbStatus === 'ok' && storageStatus === 'ok';

    res.status(isHealthy ? 200 : 503).json({
      status: isHealthy ? 'ok' : 'degraded',
      service: 'awwcam-backend',
      timestamp: Date.now(),
      checks: {
        database: dbStatus,
        storage: storageStatus,
      },
    });
  }
}

export const healthController = new HealthController();

