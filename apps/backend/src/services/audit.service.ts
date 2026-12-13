import { auditRepository, type CreateAuditLogInput } from '../repositories/audit.repository.js';
import type { AuditLogRecord } from '../types/auth.js';

export class AuditService {
  public record(input: CreateAuditLogInput): AuditLogRecord {
    return auditRepository.insert(input);
  }

  public listUserEvents(userId: string, limit = 50, action?: string): AuditLogRecord[] {
    const safeLimit = Math.min(200, Math.max(1, limit));
    return auditRepository.listByUser(userId, safeLimit, action);
  }

  public listAdminEvents(params: {
    userId?: string;
    action?: string;
    limit?: number;
  }): AuditLogRecord[] {
    return auditRepository.listAllAdmin(params);
  }
}

export const auditService = new AuditService();
