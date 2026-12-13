import { Request, Response, NextFunction } from 'express';
import { filmProfileService } from '../services/filmProfile.service.js';
import {
  customFilmProfileCreateSchema,
  customFilmProfileUpdateSchema,
  idParamSchema,
} from '../validation/common.schema.js';

export class FilmProfileController {
  public async listProfiles(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const profiles = filmProfileService.listProfiles(req.auth!.userId);
      res.status(200).json({ data: profiles });
    } catch (err) {
      next(err);
    }
  }

  public async createProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = customFilmProfileCreateSchema.parse(req.body);
      const profile = filmProfileService.createCustomProfile(
        req.auth!.userId,
        req.auth!.deviceId,
        body,
        req.ip
      );
      res.status(201).json({ data: profile });
    } catch (err) {
      next(err);
    }
  }

  public async updateProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = idParamSchema.parse(req.params);
      const body = customFilmProfileUpdateSchema.parse(req.body);
      const updated = filmProfileService.updateCustomProfile(
        req.auth!.userId,
        req.auth!.deviceId,
        id,
        body,
        req.ip
      );
      res.status(200).json({ data: updated });
    } catch (err) {
      next(err);
    }
  }

  public async deleteProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = idParamSchema.parse(req.params);
      const result = filmProfileService.deleteCustomProfile(
        req.auth!.userId,
        req.auth!.deviceId,
        id,
        req.ip
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
}

export const filmProfileController = new FilmProfileController();
