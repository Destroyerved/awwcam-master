import { randomUUID } from 'node:crypto';
import { getDatabase } from './db.js';
import type { AuditLogRecord } from '../types/auth.js';

export interface CreateAuditLogInput {
  userId?: string | null;
  deviceId?: string | null;
  action: string;
  resourceType?: string | null;
  resourceId?: string | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt?: number;
}

export class AuditRepository {
  private mapRow(row: any): AuditLogRecord {
    let metadata: Record<string, unknown> | null = null;
    if (row.metadata_json) {
      try {
        metadata = JSON.parse(row.metadata_json);
      } catch {
        metadata = null;
      }
    }

    return {
      id: row.id,
      userId: row.user_id ?? null,
      deviceId: row.device_id ?? null,
      action: row.action,
      resourceType: row.resource_type ?? null,
      resourceId: row.resource_id ?? null,
      ipAddress: row.ip_address ?? null,
      metadata,
      createdAt: Number(row.created_at),
    };
  }

  public insert(input: CreateAuditLogInput): AuditLogRecord {
    const db = getDatabase();
    const record: AuditLogRecord = {
      id: randomUUID(),
      userId: input.userId ?? null,
      deviceId: input.deviceId ?? null,
      action: input.action,
      resourceType: input.resourceType ?? null,
      resourceId: input.resourceId ?? null,
      ipAddress: input.ipAddress ?? null,
      metadata: input.metadata ?? null,
      createdAt: input.createdAt ?? Date.now(),
    };

    db.prepare(`
      INSERT INTO audit_logs (
        id, user_id, device_id, action, resource_type, resource_id, ip_address, metadata_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      record.id,
      record.userId,
      record.deviceId,
      record.action,
      record.resourceType,
      record.resourceId,
      record.ipAddress,
      record.metadata ? JSON.stringify(record.metadata) : null,
      record.createdAt
    );

    return record;
  }

  public listByUser(userId: string, limit = 50, action?: string): AuditLogRecord[] {
    const db = getDatabase();
    if (action) {
      const rows = db
        .prepare(
          'SELECT * FROM audit_logs WHERE user_id = ? AND action = ? ORDER BY created_at DESC LIMIT ?'
        )
        .all(userId, action, limit);
      return rows.map((r) => this.mapRow(r));
    }
    const rows = db
      .prepare('SELECT * FROM audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
      .all(userId, limit);
    return rows.map((r) => this.mapRow(r));
  }

  public listAllAdmin(params: { userId?: string; action?: string; limit?: number }): AuditLogRecord[] {
    const db = getDatabase();
    const conditions: string[] = [];
    const args: any[] = [];

    if (params.userId) {
      conditions.push('user_id = ?');
      args.push(params.userId);
    }
    if (params.action) {
      conditions.push('action = ?');
      args.push(params.action);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = Math.min(500, Math.max(1, params.limit ?? 100));
    args.push(limit);

    const rows = db
      .prepare(`SELECT * FROM audit_logs ${whereClause} ORDER BY created_at DESC LIMIT ?`)
      .all(...args);
    return rows.map((r) => this.mapRow(r));
  }
}

export const auditRepository = new AuditRepository();
