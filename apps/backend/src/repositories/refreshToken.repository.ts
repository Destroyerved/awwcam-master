import { getDatabase, runInTransaction } from './db.js';
import type { RefreshTokenDbRecord } from '../types/auth.js';

export type RefreshRotationOutcome =
  | { status: 'NOT_FOUND' }
  | { status: 'REUSE_DETECTED'; record: RefreshTokenDbRecord }
  | { status: 'EXPIRED'; record: RefreshTokenDbRecord }
  | { status: 'DEVICE_REVOKED'; record: RefreshTokenDbRecord }
  | { status: 'ROTATED'; oldRecord: RefreshTokenDbRecord; newRecord: RefreshTokenDbRecord };

export class RefreshTokenRepository {
  private mapRow(row: any): RefreshTokenDbRecord {
    return {
      id: row.id,
      userId: row.user_id,
      deviceId: row.device_id,
      familyId: row.family_id,
      tokenHash: row.token_hash,
      expiresAt: Number(row.expires_at),
      revokedAt: row.revoked_at !== null && row.revoked_at !== undefined ? Number(row.revoked_at) : null,
      replacedById: row.replaced_by_id ?? null,
      createdAt: Number(row.created_at),
    };
  }

  public insert(record: RefreshTokenDbRecord): void {
    const db = getDatabase();
    db.prepare(`
      INSERT INTO refresh_tokens (
        id, user_id, device_id, family_id, token_hash, expires_at, revoked_at, replaced_by_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      record.id,
      record.userId,
      record.deviceId,
      record.familyId,
      record.tokenHash,
      record.expiresAt,
      record.revokedAt ?? null,
      record.replacedById ?? null,
      record.createdAt
    );
  }

  public findByTokenHash(tokenHash: string): RefreshTokenDbRecord | null {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM refresh_tokens WHERE token_hash = ?').get(tokenHash);
    return row ? this.mapRow(row) : null;
  }

  public revokeFamily(familyId: string, revokedAt: number): number {
    const db = getDatabase();
    const res = db
      .prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE family_id = ? AND revoked_at IS NULL')
      .run(revokedAt, familyId);
    return Number(res.changes);
  }

  public revokeAllForUser(userId: string, revokedAt: number): number {
    const db = getDatabase();
    const res = db
      .prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
      .run(revokedAt, userId);
    return Number(res.changes);
  }

  public revokeAllForDevice(userId: string, deviceId: string, revokedAt: number): number {
    const db = getDatabase();
    const res = db
      .prepare(
        'UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND device_id = ? AND revoked_at IS NULL'
      )
      .run(revokedAt, userId, deviceId);
    return Number(res.changes);
  }

  /**
   * Atomically validates and rotates a single-use refresh token inside BEGIN IMMEDIATE.
   * Any attempt to present an already-replaced or revoked token immediately revokes the
   * entire token family and returns REUSE_DETECTED.
   */
  public rotateTokenAtomically(params: {
    tokenHash: string;
    newTokenId: string;
    newTokenHash: string;
    newExpiresAt: number;
    now: number;
  }): RefreshRotationOutcome {
    return runInTransaction((db) => {
      const row = db
        .prepare('SELECT * FROM refresh_tokens WHERE token_hash = ?')
        .get(params.tokenHash);
      if (!row) {
        return { status: 'NOT_FOUND' };
      }

      const record = this.mapRow(row);

      // Reuse detection: token already rotated or revoked
      if (record.revokedAt !== null || record.replacedById !== null) {
        db.prepare(
          'UPDATE refresh_tokens SET revoked_at = ? WHERE family_id = ? AND revoked_at IS NULL'
        ).run(params.now, record.familyId);
        return { status: 'REUSE_DETECTED', record };
      }

      // Expiration check
      if (record.expiresAt <= params.now) {
        db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL').run(
          params.now,
          record.id
        );
        return { status: 'EXPIRED', record };
      }

      // Device revocation check
      const deviceRow = db
        .prepare('SELECT revoked_at FROM devices WHERE id = ? AND user_id = ?')
        .get(record.deviceId, record.userId) as { revoked_at: number | null } | undefined;
      if (!deviceRow || deviceRow.revoked_at !== null) {
        db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL').run(
          params.now,
          record.id
        );
        return { status: 'DEVICE_REVOKED', record };
      }

      // Single-use CAS update on old token
      const updateRes = db
        .prepare(`
          UPDATE refresh_tokens
          SET revoked_at = ?, replaced_by_id = ?
          WHERE id = ? AND revoked_at IS NULL AND replaced_by_id IS NULL
        `)
        .run(params.now, params.newTokenId, record.id);

      if (Number(updateRes.changes) !== 1) {
        db.prepare(
          'UPDATE refresh_tokens SET revoked_at = ? WHERE family_id = ? AND revoked_at IS NULL'
        ).run(params.now, record.familyId);
        return { status: 'REUSE_DETECTED', record };
      }

      const newRecord: RefreshTokenDbRecord = {
        id: params.newTokenId,
        userId: record.userId,
        deviceId: record.deviceId,
        familyId: record.familyId,
        tokenHash: params.newTokenHash,
        expiresAt: params.newExpiresAt,
        revokedAt: null,
        replacedById: null,
        createdAt: params.now,
      };

      db.prepare(`
        INSERT INTO refresh_tokens (
          id, user_id, device_id, family_id, token_hash, expires_at, revoked_at, replaced_by_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?)
      `).run(
        newRecord.id,
        newRecord.userId,
        newRecord.deviceId,
        newRecord.familyId,
        newRecord.tokenHash,
        newRecord.expiresAt,
        newRecord.createdAt
      );

      db.prepare('UPDATE devices SET last_seen_at = ? WHERE id = ?').run(params.now, record.deviceId);

      return { status: 'ROTATED', oldRecord: record, newRecord };
    });
  }
}

export const refreshTokenRepository = new RefreshTokenRepository();
