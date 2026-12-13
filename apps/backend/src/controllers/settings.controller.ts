import { Request, Response, NextFunction } from 'express';
import { UserSettingsUpdateSchema } from '@awwcam/shared-types';
import { settingsService } from '../services/settings.service.js';

export class SettingsController {
  public async getSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const settings = settingsService.getSettings(req.auth!.userId);
      res.status(200).json({ data: settings });
    } catch (err) {
      next(err);
    }
  }

  public async updateSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = UserSettingsUpdateSchema.parse(req.body);
      const updated = settingsService.updateSettings(
        req.auth!.userId,
        req.auth!.deviceId,
        body,
        req.ip
      );
      res.status(200).json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
}

export const settingsController = new SettingsController();
