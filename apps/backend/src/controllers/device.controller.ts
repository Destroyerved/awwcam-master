import { Request, Response, NextFunction } from 'express';
import { DeviceRegistrationSchema, DeviceUpdateSchema } from '@awwcam/shared-types';
import { deviceService } from '../services/device.service.js';
import { idParamSchema } from '../validation/common.schema.js';

export class DeviceController {
  public async listDevices(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const devices = deviceService.listDevices(req.auth!.userId);
      res.status(200).json({ data: devices });
    } catch (err) {
      next(err);
    }
  }

  public async registerDevice(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = DeviceRegistrationSchema.parse(req.body);
      const device = deviceService.registerDevice(req.auth!.userId, body, req.ip);
      res.status(201).json({ data: device });
    } catch (err) {
      next(err);
    }
  }

  public async updateDevice(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = idParamSchema.parse(req.params);
      const body = DeviceUpdateSchema.parse(req.body);
      const updated = deviceService.updateDevice(req.auth!.userId, id, body, req.ip);
      res.status(200).json({ data: updated });
    } catch (err) {
      next(err);
    }
  }

  public async revokeDevice(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = idParamSchema.parse(req.params);
      const result = deviceService.revokeDevice(req.auth!.userId, id, req.ip);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
}

export const deviceController = new DeviceController();
