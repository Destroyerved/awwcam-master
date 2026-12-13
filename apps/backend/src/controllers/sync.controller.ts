import { Request, Response, NextFunction } from 'express';
import { SyncDeltaRequestSchema } from '@awwcam/shared-types';
import { syncService } from '../services/sync.service.js';

export class SyncController {
  public async syncDelta(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = SyncDeltaRequestSchema.parse(req.body ?? {});
      const delta = await syncService.processDeltaSync(
        req.auth!.userId,
        req.auth!.deviceId,
        body,
        req.ip
      );
      res.status(200).json({ data: delta });
    } catch (err) {
      next(err);
    }
  }
}

export const syncController = new SyncController();
