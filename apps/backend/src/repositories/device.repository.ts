import type { DeviceRecord, PlatformKind } from '@awwcam/shared-types';
import { getDatabase, runInTransaction } from './db.js';
import type { DeviceDbRecord } from '../types/auth.js';

export class DeviceRepository {
  private mapRow(row: any): DeviceDbRecord {
    let capabilities: Record<string, unknown> | null = null;
    if (row.capabilities_json) {
      try {
        capabilities = JSON.parse(row.capabilities_json);
      } catch {
        capabilities = null;
      }
    }

    return {
      id: row.id,
      userId: row.user_id,
      deviceName: row.device_name,
      platform: row.platform as PlatformKind,
      model: row.model ?? null,
      osVersion: row.os_version ?? null,
      appVersion: row.app_version ?? null,
      capabilitiesJson: capabilities,
      lastSeenAt: Number(row.last_seen_at),
      revokedAt: row.revoked_at !== null && row.revoked_at !== undefined ? Number(row.revoked_at) : null,
      createdAt: Number(row.created_at),
    };
  }

  public toDeviceRecord(device: DeviceDbRecord): DeviceRecord {
    return {
      id: device.id,
      userId: device.userId,
      deviceName: device.deviceName,
      platform: device.platform,
      model: device.model,
      osVersion: device.osVersion,
      appVersion: device.appVersion,
      capabilitiesJson: device.capabilitiesJson,
      lastSeenAt: device.lastSeenAt,
      revokedAt: device.revokedAt,
      createdAt: device.createdAt,
    };
  }

  public createDevice(device: DeviceDbRecord): DeviceDbRecord {
    const db = getDatabase();
    db.prepare(`
      INSERT INTO devices (
        id, user_id, device_name, platform, model, os_version, app_version,
        capabilities_json, last_seen_at, revoked_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      device.id,
      device.userId,
      device.deviceName,
      device.platform,
      device.model ?? null,
      device.osVersion ?? null,
      device.appVersion ?? null,
      device.capabilitiesJson ? JSON.stringify(device.capabilitiesJson) : null,
      device.lastSeenAt,
      device.revokedAt ?? null,
      device.createdAt
    );
    return device;
  }

  public findById(id: string, userId?: string): DeviceDbRecord | null {
    const db = getDatabase();
    const row = userId
      ? db.prepare('SELECT * FROM devices WHERE id = ? AND user_id = ?').get(id, userId)
      : db.prepare('SELECT * FROM devices WHERE id = ?').get(id);
    return row ? this.mapRow(row) : null;
  }

  public listByUser(userId: string): DeviceDbRecord[] {
    const db = getDatabase();
    const rows = db
      .prepare('SELECT * FROM devices WHERE user_id = ? ORDER BY last_seen_at DESC, created_at DESC')
      .all(userId);
    return rows.map((r) => this.mapRow(r));
  }

  public updateDevice(
    id: string,
    userId: string,
    updates: {
      deviceName?: string;
      appVersion?: string;
      capabilitiesJson?: Record<string, unknown>;
      lastSeenAt: number;
    }
  ): DeviceDbRecord | null {
    return runInTransaction((db) => {
      const existing = db.prepare('SELECT * FROM devices WHERE id = ? AND user_id = ?').get(id, userId);
      if (!existing) return null;

      const mapped = this.mapRow(existing);
      const nextName = updates.deviceName ?? mapped.deviceName;
      const nextAppVersion = updates.appVersion !== undefined ? updates.appVersion : mapped.appVersion;
      const nextCaps =
        updates.capabilitiesJson !== undefined ? updates.capabilitiesJson : mapped.capabilitiesJson;

      db.prepare(`
        UPDATE devices
        SET device_name = ?, app_version = ?, capabilities_json = ?, last_seen_at = ?
        WHERE id = ? AND user_id = ?
      `).run(
        nextName,
        nextAppVersion ?? null,
        nextCaps ? JSON.stringify(nextCaps) : null,
        updates.lastSeenAt,
        id,
        userId
      );

      const updated = db.prepare('SELECT * FROM devices WHERE id = ? AND user_id = ?').get(id, userId);
      return updated ? this.mapRow(updated) : null;
    });
  }

  public touchLastSeen(id: string, userId: string, timestamp: number): void {
    const db = getDatabase();
    db.prepare('UPDATE devices SET last_seen_at = ? WHERE id = ? AND user_id = ?').run(timestamp, id, userId);
  }

  public revokeDeviceAndTokens(id: string, userId: string, revokedAt: number): boolean {
    return runInTransaction((db) => {
      const existing = db
        .prepare('SELECT id FROM devices WHERE id = ? AND user_id = ?')
        .get(id, userId) as { id: string } | undefined;
      if (!existing) return false;

      db.prepare('UPDATE devices SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ? AND user_id = ?').run(
        revokedAt,
        id,
        userId
      );
      db.prepare(
        'UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, ?) WHERE user_id = ? AND device_id = ? AND revoked_at IS NULL'
      ).run(revokedAt, userId, id);

      return true;
    });
  }
}

export const deviceRepository = new DeviceRepository();
