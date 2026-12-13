import { Request, Response, NextFunction } from 'express';
import { auditService } from '../services/audit.service.js';
import { maintenanceService } from '../services/maintenance.service.js';
import { auditQuerySchema } from '../validation/common.schema.js';

export class AuditController {
  public async listUserEvents(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = auditQuerySchema.parse(req.query);
      const events = auditService.listUserEvents(req.auth!.userId, query.limit, query.action);
      res.status(200).json({ data: events });
    } catch (err) {
      next(err);
    }
  }

  public async listAdminEvents(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = auditQuerySchema.parse(req.query);
      const events = auditService.listAdminEvents({
        userId: query.userId,
        action: query.action,
        limit: query.limit,
      });
      res.status(200).json({ data: events });
    } catch (err) {
      next(err);
    }
  }

  public async auditOrphans(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const audit = await maintenanceService.auditOrphans();
      res.status(200).json({ data: audit });
    } catch (err) {
      next(err);
    }
  }

  public async cleanupOrphans(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await maintenanceService.cleanupOrphans({ deleteUnreferenced: true });
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
}

export const auditController = new AuditController();
