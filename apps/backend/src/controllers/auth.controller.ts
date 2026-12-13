import { Request, Response, NextFunction } from 'express';
import {
  LogoutRequestSchema,
  RefreshRequestSchema,
  RegisterRequestSchema,
} from '@awwcam/shared-types';
import { authService } from '../services/auth.service.js';
import { extendedLoginSchema } from '../validation/common.schema.js';

export class AuthController {
  public async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = RegisterRequestSchema.parse(req.body);
      const session = await authService.register(body, req.ip);
      res.status(201).json({ data: session });
    } catch (err) {
      next(err);
    }
  }

  public async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = extendedLoginSchema.parse(req.body);
      const session = await authService.login(body, req.ip);
      res.status(200).json({ data: session });
    } catch (err) {
      next(err);
    }
  }

  public async refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = RefreshRequestSchema.parse(req.body);
      const session = await authService.refresh(body.refreshToken, req.ip);
      res.status(200).json({ data: session });
    } catch (err) {
      next(err);
    }
  }

  public async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = LogoutRequestSchema.parse(req.body ?? {});
      const result = await authService.logout(req.auth!, body, req.ip);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }

  public async me(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const profile = await authService.getMe(req.auth!.userId);
      res.status(200).json({ data: profile });
    } catch (err) {
      next(err);
    }
  }
}

export const authController = new AuthController();
