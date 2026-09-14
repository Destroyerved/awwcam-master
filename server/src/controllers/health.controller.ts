import { Request, Response } from 'express';

export class HealthController {
  public getHealth(_req: Request, res: Response): void {
    res.status(200).json({
      status: 'ok',
      service: 'awwcam-backend',
      timestamp: Date.now(),
    });
  }
}

export const healthController = new HealthController();
