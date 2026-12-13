import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { AwwcamApiClient, MemoryTokenStorage } from '@awwcam/api-client';
import { createApp } from '../apps/backend/src/app.js';
import { initDatabase, closeDatabase } from '../apps/backend/src/repositories/db.js';
import { LocalStorageProvider } from '../apps/backend/src/storage/LocalStorageProvider.js';
import { storageService } from '../apps/backend/src/services/storage.service.js';
import { signJwtHs256 } from '../apps/backend/src/utils/crypto.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function walkFiles(dir: string): string[] {
  if (!fsSync.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fsSync.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

describe('Awwcam Ecosystem Security Audit Suite', () => {
  let tempDir: string;
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'awwcam-security-audit-'));
    const dbPath = path.join(tempDir, 'awwcam-security.sqlite');
    const storagePath = path.join(tempDir, 'storage');

    initDatabase(`sqlite://${dbPath}`);
    storageService.setProvider(new LocalStorageProvider(storagePath));

    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
    closeDatabase();
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
  });

  it('rejects X-Client-ID alone without Bearer JWT (401) across all protected endpoints', async () => {
    const fakeClientId = randomUUID();
    const endpoints: Array<{ method: string; path: string; body?: string }> = [
      { method: 'GET', path: '/api/auth/me' },
      { method: 'POST', path: '/api/auth/logout', body: '{}' },
      { method: 'GET', path: '/api/photos' },
      { method: 'POST', path: '/api/photos', body: '{}' },
      { method: 'POST', path: '/api/uploads/init', body: '{}' },
      { method: 'GET', path: '/api/albums' },
      { method: 'GET', path: '/api/devices' },
      { method: 'GET', path: '/api/film-profiles' },
      { method: 'GET', path: '/api/settings' },
      { method: 'POST', path: '/api/sync/delta', body: '{"sinceCursor":0,"mutations":[]}' },
      { method: 'GET', path: '/api/storage/quota' },
      { method: 'GET', path: '/api/audit' },
    ];

    for (const ep of endpoints) {
      const res = await fetch(`${baseUrl}${ep.path}`, {
        method: ep.method,
        headers: {
          'X-Client-ID': fakeClientId,
          ...(ep.body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: ep.body,
      });
      expect(res.status, `${ep.method} ${ep.path} must reject X-Client-ID without JWT`).toBe(401);
      const json = (await res.json()) as { error?: { code?: string } };
      expect(json.error?.code).toBe('UNAUTHORIZED');
    }
  });

  it('rejects tampered, malformed, wrong-secret, and expired JWTs with 401', async () => {
    const client = new AwwcamApiClient({ baseUrl, tokenStorage: new MemoryTokenStorage() });
    const session = await client.register({
      email: `jwt-sec-${randomUUID()}@awwcam.test`,
      password: 'SecurityAuditPass!2026',
      deviceName: 'Audit Device',
      platform: 'desktop-pwa',
    });
    expect(session.ok).toBe(true);

    const validJwt = session.data!.tokens.accessToken;
    const tamperedJwt = `${validJwt.slice(0, -6)}XXXXXX`;
    const wrongSecretJwt = signJwtHs256(
      { userId: session.data!.user.id, deviceId: session.data!.device.id, ttlSeconds: 300 },
      'completely-wrong-signing-secret-00000000'
    ).token;
    const expiredJwt = signJwtHs256({
      userId: session.data!.user.id,
      deviceId: session.data!.device.id,
      ttlSeconds: -5,
    }).token;

    for (const badToken of [tamperedJwt, 'not.a.valid.jwt', 'Bearer-garbage', wrongSecretJwt, expiredJwt]) {
      const res = await fetch(`${baseUrl}/api/photos`, {
        headers: { Authorization: `Bearer ${badToken}` },
      });
      expect(res.status).toBe(401);
      const json = (await res.json()) as { error?: { code?: string } };
      expect(json.error?.code).toBe('UNAUTHORIZED');
    }
  });

  it('enforces strict cross-user IDOR isolation across photos, binary streams, storage keys, albums, devices, film profiles, and uploads', async () => {
    const clientA = new AwwcamApiClient({ baseUrl, tokenStorage: new MemoryTokenStorage() });
    const clientB = new AwwcamApiClient({ baseUrl, tokenStorage: new MemoryTokenStorage() });

    const regA = await clientA.register({
      email: `idor-a-${randomUUID()}@awwcam.test`,
      password: 'UserAPassword!2026',
      deviceName: 'User A Phone',
      platform: 'android-native',
    });
    const regB = await clientB.register({
      email: `idor-b-${randomUUID()}@awwcam.test`,
      password: 'UserBPassword!2026',
      deviceName: 'User B Phone',
      platform: 'ios-pwa',
    });
    expect(regA.ok && regB.ok).toBe(true);

    const jpeg = await sharp({
      create: { width: 240, height: 180, channels: 3, background: { r: 100, g: 50, b: 180 } },
    })
      .jpeg()
      .toBuffer();

    const fd = new FormData();
    fd.append('file', new Blob([new Uint8Array(jpeg)], { type: 'image/jpeg' }), 'private.jpg');
    const photoA = (await clientA.uploadPhoto(fd, `idor_${randomUUID()}`)).data!;
    const albumA = (await clientA.createAlbum({ name: 'User A Secret Album' })).data!;
    const albumB = (await clientB.createAlbum({ name: 'User B Own Album' })).data!;
    const profileA = (
      await clientA.createCustomFilmProfile({
        name: 'User A Custom LUT',
        category: 'experimental',
        definition: { contrast: 1.2 },
      })
    ).data!;
    const uploadA = (
      await clientA.initResumableUpload({
        uploadId: `idor_up_${randomUUID()}`,
        filename: 'secret.jpg',
        mimeType: 'image/jpeg',
        totalBytes: jpeg.length,
        chunkSizeBytes: jpeg.length,
        totalChunks: 1,
      })
    ).data!;

    const tokenB = clientB.getTokenStorage().getTokens()!.accessToken;

    // User B cannot view, download binary, patch, or delete User A's photo
    expect((await clientB.getPhoto(photoA.id)).status).toBe(404);
    expect((await clientB.updatePhoto(photoA.id, { baseVersion: 1, isFavorite: true })).status).toBe(404);
    expect((await clientB.deletePhoto(photoA.id)).status).toBe(404);

    for (const variant of ['file', 'original', 'thumbnail'] as const) {
      const binRes = await fetch(clientB.getPhotoBinaryUrl(photoA.id, variant), {
        headers: { Authorization: `Bearer ${tokenB}` },
      });
      expect(binRes.status).toBe(404);
    }

    // User B cannot stream User A's storage key directly
    const foreignStorageKey = `users/${regA.data!.user.id}/photos/${photoA.id}.jpg`;
    const storageRes = await fetch(`${baseUrl}/api/storage/${foreignStorageKey}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    expect(storageRes.status).toBe(403);

    // User B cannot attach User A's photo to User B's album, nor hijack User A's album
    expect((await clientB.addPhotoToAlbum(albumB.id, photoA.id)).status).toBe(404);
    expect((await clientB.addPhotoToAlbum(albumA.id, photoA.id)).status).toBe(404);
    expect((await clientB.updateAlbum(albumA.id, { name: 'Hijacked' })).status).toBe(404);
    expect((await clientB.deleteAlbum(albumA.id)).status).toBe(404);

    // User B cannot modify or revoke User A's device
    expect((await clientB.updateDevice(regA.data!.device.id, { deviceName: 'Hijacked' })).status).toBe(404);
    expect((await clientB.revokeDevice(regA.data!.device.id)).status).toBe(404);

    // User B cannot modify or delete User A's custom film profile or complete User A's upload
    expect((await clientB.updateCustomFilmProfile(String(profileA.id), { name: 'Hijacked' })).status).toBe(404);
    expect((await clientB.deleteCustomFilmProfile(String(profileA.id))).status).toBe(404);
    expect((await clientB.completeResumableUpload(uploadA.uploadId)).status).toBe(404);
  });

  it('rejects SVG, HTML, script, executable, corrupted, and decompression-bomb uploads', async () => {
    const client = new AwwcamApiClient({ baseUrl, tokenStorage: new MemoryTokenStorage() });
    const reg = await client.register({
      email: `upload-sec-${randomUUID()}@awwcam.test`,
      password: 'UploadSecPass!2026',
      deviceName: 'Upload Sec',
      platform: 'desktop-pwa',
    });
    expect(reg.ok).toBe(true);

    const dangerousPayloads: Array<{ bytes: Uint8Array; name: string; mime: string }> = [
      {
        bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
        name: 'payload.svg',
        mime: 'image/svg+xml',
      },
      {
        bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><circle r="10"/></svg>'),
        name: 'disguised.jpg',
        mime: 'image/jpeg',
      },
      {
        bytes: Buffer.from('<!DOCTYPE html><html><script>fetch("/steal")</script></html>'),
        name: 'index.html',
        mime: 'text/html',
      },
      {
        bytes: Buffer.from('console.log("pwned")'),
        name: 'exploit.js',
        mime: 'application/javascript',
      },
      {
        bytes: Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00]),
        name: 'binary.jpg',
        mime: 'image/jpeg',
      },
      {
        bytes: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
        name: 'corrupted.jpg',
        mime: 'image/jpeg',
      },
    ];

    for (const item of dangerousPayloads) {
      const fd = new FormData();
      fd.append('file', new Blob([new Uint8Array(item.bytes)], { type: item.mime }), item.name);
      const res = await client.uploadPhoto(fd);
      expect(res.ok, `${item.name} (${item.mime}) must be rejected`).toBe(false);
      expect([400, 413, 415]).toContain(res.status);
    }

    // Pixel decompression bomb (> 50MP)
    const bombJpeg = await sharp({
      create: { width: 9000, height: 9000, channels: 3, background: { r: 0, g: 0, b: 0 } },
    })
      .jpeg()
      .toBuffer();

    const bombFd = new FormData();
    bombFd.append('file', new Blob([new Uint8Array(bombJpeg)], { type: 'image/jpeg' }), 'bomb.jpg');
    const bombRes = await client.uploadPhoto(bombFd);
    expect(bombRes.ok).toBe(false);
    expect(bombRes.status).toBe(400);
    expect(bombRes.error?.code).toBe('INVALID_IMAGE');
  });

  it('verifies no keystores, private keys, or .env files are tracked and no backend secrets appear in built web or Android sources', () => {
    const trackedSensitive = execFileSync(
      'git',
      [
        'ls-files',
        '*.keystore',
        '*.jks',
        '*.p12',
        '*.pem',
        '*.key',
        '.env',
        '.env.*',
        ':(exclude)*.example',
        ':(exclude)**/*.example',
        'keystore.properties',
        'local.properties',
        'google-services.json',
      ],
      { cwd: rootDir, encoding: 'utf8' }
    ).trim();
    expect(trackedSensitive).toBe('');

    const forbiddenPatterns = [
      'JWT_SECRET',
      'ADMIN_API_KEY',
      'S3_SECRET_KEY',
      'EPHEMERAL_DEV_JWT_SECRET',
      'BEGIN PRIVATE KEY',
      'BEGIN RSA PRIVATE KEY',
    ];

    const webDistFiles = walkFiles(path.join(rootDir, 'apps/web/dist'));
    for (const file of webDistFiles) {
      if (!/\.(js|mjs|css|html|json|webmanifest)$/i.test(file)) continue;
      const content = fsSync.readFileSync(file, 'utf8');
      for (const secretSymbol of forbiddenPatterns) {
        expect(
          content.includes(secretSymbol),
          `Secret identifier "${secretSymbol}" leaked into built web artifact ${path.relative(rootDir, file)}`
        ).toBe(false);
      }
    }

    const androidSrcFiles = walkFiles(path.join(rootDir, 'apps/android-native/app/src'));
    for (const file of androidSrcFiles) {
      if (!/\.(kt|java|xml|json|pro|properties)$/i.test(file)) continue;
      const content = fsSync.readFileSync(file, 'utf8');
      for (const secretSymbol of forbiddenPatterns) {
        expect(
          content.includes(secretSymbol),
          `Secret identifier "${secretSymbol}" found in Android source ${path.relative(rootDir, file)}`
        ).toBe(false);
      }
    }

    const androidGradle = fsSync.readFileSync(
      path.join(rootDir, 'apps/android-native/app/build.gradle.kts'),
      'utf8'
    );
    expect(androidGradle).not.toMatch(/storePassword\s*=\s*"[^"]+"/);
    expect(androidGradle).not.toMatch(/keyPassword\s*=\s*"[^"]+"/);
  });

  it('verifies security response headers and production JWT_SECRET startup enforcement', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(healthRes.headers.get('x-frame-options')).toBe('DENY');
    expect(healthRes.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(healthRes.headers.get('cross-origin-opener-policy')).toBe('same-origin');
    expect(healthRes.headers.get('cross-origin-resource-policy')).toBe('same-origin');
    expect(healthRes.headers.get('content-security-policy')).toBeTruthy();

    const { getEnv } = await import('../apps/backend/src/config/env.js');
    expect(() =>
      getEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'too-short',
      })
    ).toThrow(/JWT_SECRET/i);
  });
});
