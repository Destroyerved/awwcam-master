import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApp } from './app.js';
import { initDatabase, closeDatabase, getDatabase } from './repositories/db.js';
import { LocalStorageProvider } from './storage/LocalStorageProvider.js';
import { storageService } from './services/storage.service.js';
import { sha256Hex, signJwtHs256 } from './utils/crypto.js';
import { registerTestUser } from './testHelpers.js';
import fs from 'node:fs/promises';
import path from 'node:path';

describe('Authentication, JWT, Refresh Rotation, Reuse Detection & Device Management', () => {
  const app = createApp();
  const testStorageDir = './data/test_auth_uploads';

  beforeAll(() => {
    initDatabase('sqlite://:memory:');
    storageService.setProvider(new LocalStorageProvider(testStorageDir));
  });

  afterAll(async () => {
    closeDatabase();
    await fs.rm(path.resolve(process.cwd(), testStorageDir), { recursive: true, force: true }).catch(() => {});
  });

  beforeEach(() => {
    const db = getDatabase();
    db.exec('DELETE FROM audit_logs;');
    db.exec('DELETE FROM refresh_tokens;');
    db.exec('DELETE FROM devices;');
    db.exec('DELETE FROM users;');
  });

  it('registers user with scrypt-hashed password, opaque hashed refresh token, and valid JWT claims', async () => {
    const email = `Photographer+${randomUUID().slice(0, 6)}@Example.COM`;
    const password = 'CorrectHorseBatteryStaple!99';

    const res = await request(app).post('/api/auth/register').send({
      email,
      password,
      displayName: 'Alice Film',
      deviceName: 'Pixel 9 Pro',
      platform: 'android-native',
    });

    expect(res.status).toBe(201);
    const session = res.body.data;
    expect(session.user.email).toBe(email.toLowerCase());
    expect(session.user.displayName).toBe('Alice Film');
    expect(session.user).not.toHaveProperty('passwordHash');
    expect(session.device.platform).toBe('android-native');
    expect(session.tokens.tokenType).toBe('Bearer');
    expect(session.tokens.expiresInSeconds).toBe(900);

    // Verify JWT payload structure (sub, did, iat, exp, jti)
    const jwtParts = session.tokens.accessToken.split('.');
    expect(jwtParts).toHaveLength(3);
    const claims = JSON.parse(Buffer.from(jwtParts[1], 'base64url').toString('utf8'));
    expect(claims.sub).toBe(session.user.id);
    expect(claims.did).toBe(session.device.id);
    expect(typeof claims.iat).toBe('number');
    expect(typeof claims.exp).toBe('number');
    expect(claims.exp - claims.iat).toBe(900);
    expect(typeof claims.jti).toBe('string');

    // Verify DB stores scrypt password hash and ONLY sha256 hash of refresh token
    const db = getDatabase();
    const userRow = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(session.user.id) as {
      password_hash: string;
    };
    expect(userRow.password_hash.startsWith('scrypt$')).toBe(true);
    expect(userRow.password_hash).not.toContain(password);

    const tokenRow = db
      .prepare('SELECT token_hash FROM refresh_tokens WHERE user_id = ?')
      .get(session.user.id) as { token_hash: string };
    expect(tokenRow.token_hash).toBe(sha256Hex(session.tokens.refreshToken));
    expect(tokenRow.token_hash).not.toBe(session.tokens.refreshToken);

    // GET /api/auth/me returns profile
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${session.tokens.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.id).toBe(session.user.id);
    expect(meRes.body.data.email).toBe(email.toLowerCase());
  });

  it('rejects duplicate email registration with 409 CONFLICT and weak passwords with 400', async () => {
    const email = `dup-${randomUUID()}@example.com`;
    await registerTestUser(app, { email, password: 'ValidPassword123!' });

    const dupRes = await request(app).post('/api/auth/register').send({
      email: email.toUpperCase(),
      password: 'ValidPassword123!',
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('CONFLICT');

    const weakRes = await request(app).post('/api/auth/register').send({
      email: `weak-${randomUUID()}@example.com`,
      password: 'short',
    });
    expect(weakRes.status).toBe(400);
    expect(weakRes.body.error.code).toBe('INVALID_REQUEST');
  });

  it('logs in case-insensitively and audits failed login attempts', async () => {
    const email = `login-${randomUUID()}@example.com`;
    const password = 'ValidPassword!456';
    const reg = await registerTestUser(app, { email, password });

    const badPassRes = await request(app).post('/api/auth/login').send({
      email,
      password: 'WrongPassword!456',
    });
    expect(badPassRes.status).toBe(401);
    expect(badPassRes.body.error.code).toBe('UNAUTHORIZED');

    const loginRes = await request(app).post('/api/auth/login').send({
      email: email.toUpperCase(),
      password,
      deviceName: 'iPhone Safari',
      platform: 'ios-pwa',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.id).toBe(reg.user.id);
    expect(loginRes.body.data.device.platform).toBe('ios-pwa');

    // Audit log contains AUTH_LOGIN_FAILED and AUTH_LOGIN_SUCCESS
    const auditRes = await request(app)
      .get('/api/audit')
      .set('Authorization', `Bearer ${loginRes.body.data.tokens.accessToken}`);
    expect(auditRes.status).toBe(200);
    const actions = auditRes.body.data.map((e: any) => e.action);
    expect(actions).toContain('AUTH_LOGIN_FAILED');
    expect(actions).toContain('AUTH_LOGIN_SUCCESS');
  });

  it('rotates refresh tokens once and revokes entire family + records critical audit log on reuse attack', async () => {
    const session = await registerTestUser(app);
    const originalRefresh = session.tokens.refreshToken;

    // 1. Legitimate refresh #1
    const refresh1 = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: originalRefresh });
    expect(refresh1.status).toBe(200);
    const rotatedRefresh1 = refresh1.body.data.tokens.refreshToken;
    expect(rotatedRefresh1).not.toBe(originalRefresh);

    // 2. Attacker replays the already-rotated originalRefresh!
    const attackRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: originalRefresh });
    expect(attackRes.status).toBe(401);
    expect(attackRes.body.error.code).toBe('UNAUTHORIZED');

    // 3. Even the legitimate newer token in the same family is now REVOKED!
    const postAttackRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: rotatedRefresh1 });
    expect(postAttackRes.status).toBe(401);

    // 4. Verify critical audit log entry was written
    const auditRes = await request(app)
      .get('/api/audit')
      .set('Authorization', `Bearer ${session.tokens.accessToken}`);
    expect(auditRes.status).toBe(200);
    const reuseEvent = auditRes.body.data.find(
      (e: any) => e.action === 'REFRESH_TOKEN_REUSE_DETECTED'
    );
    expect(reuseEvent).toBeDefined();
    expect(reuseEvent.metadata?.severity).toBe('CRITICAL');
  });

  it('rejects unauthenticated, X-Client-ID-only, tampered, and expired JWT requests with 401', async () => {
    const session = await registerTestUser(app);

    const protectedCalls = [
      request(app).get('/api/auth/me'),
      request(app).get('/api/photos'),
      request(app).get('/api/devices'),
      request(app).get('/api/albums'),
      request(app).get('/api/film-profiles'),
      request(app).get('/api/settings'),
      request(app).post('/api/sync/delta').send({ sinceCursor: 0, mutations: [] }),
      request(app).get('/api/storage/quota'),
      request(app).get('/api/audit'),
    ];

    for (const call of protectedCalls) {
      const res = await call;
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }

    // X-Client-ID-only MUST be rejected with 401
    const clientOnlyRes = await request(app)
      .get('/api/photos')
      .set('X-Client-ID', randomUUID());
    expect(clientOnlyRes.status).toBe(401);
    expect(clientOnlyRes.body.error.code).toBe('UNAUTHORIZED');

    // Tampered JWT
    const tampered = `${session.tokens.accessToken.slice(0, -4)}xxxx`;
    const tamperedRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tampered}`);
    expect(tamperedRes.status).toBe(401);

    // Expired JWT
    const expired = signJwtHs256({
      userId: session.user.id,
      deviceId: session.device.id,
      ttlSeconds: -10,
    });
    const expiredRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expired.token}`);
    expect(expiredRes.status).toBe(401);
  });

  it('supports device CRUD and immediately invalidates access + refresh tokens on device revocation', async () => {
    const sessionA = await registerTestUser(app, { deviceName: 'Desktop Studio' });
    const tokenA = sessionA.tokens.accessToken;

    // Register Device B
    const devBRes = await request(app)
      .post('/api/devices')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        deviceName: 'Galaxy S25 Ultra',
        platform: 'android-native',
        model: 'SM-S938B',
        osVersion: '15',
        appVersion: '2.0.0',
        capabilitiesJson: { supportsRawDng: true, hardwareLevel: 'LEVEL_3' },
      });
    expect(devBRes.status).toBe(201);
    const deviceB = devBRes.body.data;
    expect(deviceB.capabilitiesJson.supportsRawDng).toBe(true);

    // Log in on Device B to obtain Device B session tokens
    const loginB = await request(app).post('/api/auth/login').send({
      email: sessionA.user.email,
      password: 'SuperSecurePass!123',
      deviceId: deviceB.id,
    });
    expect(loginB.status).toBe(200);
    const tokenB = loginB.body.data.tokens.accessToken;
    const refreshB = loginB.body.data.tokens.refreshToken;

    // Update Device B
    const patchRes = await request(app)
      .patch(`/api/devices/${deviceB.id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ deviceName: 'Galaxy Pro Renamed', appVersion: '2.0.1' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.deviceName).toBe('Galaxy Pro Renamed');

    // List devices shows both
    const listRes = await request(app)
      .get('/api/devices')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(2);

    // Revoke Device B from Device A
    const revokeRes = await request(app)
      .delete(`/api/devices/${deviceB.id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.data.revoked).toBe(true);

    // Device B access token AND refresh token are immediately rejected
    const meB = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(meB.status).toBe(401);

    const refB = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: refreshB });
    expect(refB.status).toBe(401);

    // Device A remains valid
    const meA = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(meA.status).toBe(200);
  });

  it('revokes session on logout and allDevices logout', async () => {
    const s1 = await registerTestUser(app, { password: 'LogoutPass!123' });
    const s2 = await request(app).post('/api/auth/login').send({
      email: s1.user.email,
      password: 'LogoutPass!123',
      deviceName: 'Second Device',
    });

    // Logout allDevices from s1
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${s1.tokens.accessToken}`)
      .send({ allDevices: true });
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.data.revoked).toBe(true);

    // Neither refresh token works anymore
    const r1 = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: s1.tokens.refreshToken });
    const r2 = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: s2.body.data.tokens.refreshToken });
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
  });
});
