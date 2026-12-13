import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { AwwcamApiClient, MemoryTokenStorage } from '@awwcam/api-client';
import { createApp } from '../apps/backend/src/app.js';
import { initDatabase, closeDatabase } from '../apps/backend/src/repositories/db.js';
import { LocalStorageProvider } from '../apps/backend/src/storage/LocalStorageProvider.js';
import { storageService } from '../apps/backend/src/services/storage.service.js';
import { signJwtHs256 } from '../apps/backend/src/utils/crypto.js';

function sha256Hex(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

async function createTestJpeg(
  width: number,
  height: number,
  background = { r: 220, g: 120, b: 40 }
): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background },
  })
    .jpeg({ quality: 90 })
    .toBuffer();
}

describe('Cross-Platform API Contract Suite (@awwcam/api-client <-> @awwcam/backend)', () => {
  let tempDir: string;
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'awwcam-api-contract-'));
    const dbPath = path.join(tempDir, 'awwcam-contract.sqlite');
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

  it('executes full auth, device, idempotent photo, resumable upload, optimistic concurrency, albums, custom profiles, settings, and delta sync flow', async () => {
    const tokenStorage = new MemoryTokenStorage();
    const client = new AwwcamApiClient({ baseUrl, tokenStorage });

    // 0. Health check
    const healthRes = await client.health();
    expect(healthRes.ok).toBe(true);
    expect(healthRes.status).toBe(200);
    expect(healthRes.data?.status).toBe('ok');

    // 1. Register -> Login -> GetMe -> RegisterDevice -> ListDevices
    const email = `contract-${randomUUID()}@awwcam.test`;
    const password = 'ContractSuitePassword!2026';

    const regRes = await client.register({
      email,
      password,
      displayName: 'Contract Photographer',
      deviceName: 'Studio Desktop Mac',
      platform: 'desktop-pwa',
    });
    expect(regRes.ok).toBe(true);
    expect(regRes.status).toBe(201);
    expect(regRes.data?.user.email).toBe(email.toLowerCase());
    expect(regRes.data?.device.platform).toBe('desktop-pwa');
    expect(client.isAuthenticated()).toBe(true);

    const loginRes = await client.login({
      email,
      password,
      deviceName: 'Pixel 9 Pro',
      platform: 'android-native',
    });
    expect(loginRes.ok).toBe(true);
    expect(loginRes.status).toBe(200);
    expect(loginRes.data?.user.id).toBe(regRes.data?.user.id);

    const meRes = await client.getMe();
    expect(meRes.ok).toBe(true);
    expect(meRes.status).toBe(200);
    expect(meRes.data?.email).toBe(email.toLowerCase());

    const regDevRes = await client.registerDevice({
      deviceName: 'iPhone 16 Pro Safari',
      platform: 'ios-pwa',
      model: 'iPhone17,1',
      osVersion: 'iOS 18.4',
      appVersion: '2.0.0',
      capabilitiesJson: { isIosSafari: true, supportsRawDng: false },
    });
    expect(regDevRes.ok).toBe(true);
    expect(regDevRes.status).toBe(201);
    expect(regDevRes.data?.platform).toBe('ios-pwa');

    const devicesRes = await client.listDevices();
    expect(devicesRes.ok).toBe(true);
    expect(devicesRes.status).toBe(200);
    expect(devicesRes.data?.length).toBeGreaterThanOrEqual(3);

    // 2. Idempotent photo upload (original + processed + thumbnail + editRecipe + exif) -> download variants
    const origJpeg = await createTestJpeg(640, 480, { r: 30, g: 80, b: 140 });
    const procJpeg = await createTestJpeg(320, 180, { r: 210, g: 130, b: 60 });
    const thumbJpeg = await createTestJpeg(160, 90, { r: 210, g: 130, b: 60 });
    const uploadId = `contract_photo_${randomUUID()}`;

    const buildMultipart = () => {
      const fd = new FormData();
      fd.append('uploadId', uploadId);
      fd.append('filmProfileId', 'film-10');
      fd.append('aspectRatio', '16:9');
      fd.append('stripGps', 'true');
      fd.append(
        'editRecipe',
        JSON.stringify({
          schemaVersion: 1,
          filmProfileId: 'film-10',
          filmStrength: 0.85,
          filterId: 'none',
          photoMode: 'none',
          paletteId: 'none',
          aspectRatio: '16:9',
          frameStyle: 'none',
          adjustments: { exposure: 0.2, contrast: 12 },
          mirrorSelfie: false,
        })
      );
      fd.append(
        'exif',
        JSON.stringify({
          make: 'Google',
          model: 'Pixel 9 Pro',
          iso: 400,
          focalLengthMm: 6.9,
          hasGpsData: true,
        })
      );
      fd.append('original', new Blob([new Uint8Array(origJpeg)], { type: 'image/jpeg' }), 'original.jpg');
      fd.append('processed', new Blob([new Uint8Array(procJpeg)], { type: 'image/jpeg' }), 'processed.jpg');
      fd.append('thumbnail', new Blob([new Uint8Array(thumbJpeg)], { type: 'image/jpeg' }), 'thumb.jpg');
      return fd;
    };

    const upload1 = await client.uploadPhoto(buildMultipart(), uploadId);
    expect(upload1.ok).toBe(true);
    expect(upload1.status).toBe(201);
    const photo1 = upload1.data!;
    expect(photo1.uploadId).toBe(uploadId);
    expect(photo1.filmProfileId).toBe('film-10');
    expect(photo1.editRecipe.filmStrength).toBe(0.85);
    expect(photo1.exif?.gpsStripped).toBe(true);
    expect(photo1.exif?.hasGpsData).toBe(false);
    expect(photo1.version).toBe(1);

    // Retry with identical Idempotency-Key -> must return identical photo ID without duplicating
    const upload2 = await client.uploadPhoto(buildMultipart(), uploadId);
    expect(upload2.ok).toBe(true);
    expect(upload2.data?.id).toBe(photo1.id);

    const listAfterIdempotent = await client.listPhotos();
    expect(listAfterIdempotent.ok).toBe(true);
    expect(listAfterIdempotent.data?.total).toBe(1);

    // Download file, original, thumbnail and verify distinct dimensions & JPEG headers
    const accessToken = tokenStorage.getTokens()!.accessToken;
    const expectedDims: Record<'file' | 'original' | 'thumbnail', { width: number; height: number }> = {
      file: { width: 320, height: 180 },
      original: { width: 640, height: 480 },
      thumbnail: { width: 160, height: 90 },
    };
    for (const variant of ['file', 'original', 'thumbnail'] as const) {
      const binRes = await fetch(client.getPhotoBinaryUrl(photo1.id, variant), {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      expect(binRes.status).toBe(200);
      expect(binRes.headers.get('content-type')).toContain('image/jpeg');
      const bytes = Buffer.from(await binRes.arrayBuffer());
      expect(bytes.length).toBeGreaterThan(100);
      expect(bytes[0]).toBe(0xff);
      expect(bytes[1]).toBe(0xd8);
      expect(bytes[2]).toBe(0xff);
      const meta = await sharp(bytes).metadata();
      expect(meta.width).toBe(expectedDims[variant].width);
      expect(meta.height).toBe(expectedDims[variant].height);
    }

    const getSingleRes = await client.getPhoto(photo1.id);
    expect(getSingleRes.ok).toBe(true);
    expect(getSingleRes.data?.id).toBe(photo1.id);

    const updDevRes = await client.updateDevice(regDevRes.data!.id, {
      deviceName: 'iPhone 16 Pro Max Safari',
      appVersion: '2.0.1',
    });
    expect(updDevRes.ok).toBe(true);
    expect(updDevRes.data?.deviceName).toBe('iPhone 16 Pro Max Safari');

    const revDevRes = await client.revokeDevice(regDevRes.data!.id);
    expect(revDevRes.ok).toBe(true);
    expect(revDevRes.data?.revoked).toBe(true);

    // 3. Resumable chunked upload (init -> chunks -> complete with SHA-256 verification)
    const chunkedImage = await createTestJpeg(800, 600, { r: 60, g: 140, b: 200 });
    const chunkSize = Math.ceil(chunkedImage.length / 3);
    const totalChunks = Math.ceil(chunkedImage.length / chunkSize);
    const expectedSha = sha256Hex(chunkedImage);
    const resumableId = `res_${randomUUID()}`;

    const initRes = await client.initResumableUpload({
      uploadId: resumableId,
      filename: 'resumable-roll.jpg',
      mimeType: 'image/jpeg',
      totalBytes: chunkedImage.length,
      chunkSizeBytes: chunkSize,
      totalChunks,
      sha256: expectedSha,
      filmProfileId: 'film-07',
      aspectRatio: '3:2',
    });
    expect(initRes.ok).toBe(true);
    expect(initRes.status).toBe(201);
    expect(initRes.data?.receivedChunks).toEqual([]);

    for (let i = 0; i < totalChunks; i += 1) {
      const slice = chunkedImage.subarray(i * chunkSize, (i + 1) * chunkSize);
      const chunkRes = await client.uploadChunk(resumableId, i, slice);
      expect(chunkRes.ok).toBe(true);
      expect(chunkRes.data?.received).toBe(true);
    }

    const completeRes = await client.completeResumableUpload(resumableId, {
      sha256: expectedSha,
      stripGps: true,
    });
    expect(completeRes.ok).toBe(true);
    expect(completeRes.status).toBe(201);
    const photo2 = completeRes.data!;
    expect(photo2.width).toBe(800);
    expect(photo2.height).toBe(600);
    expect(photo2.filmProfileId).toBe('film-07');

    // 4. Optimistic concurrency PATCH /api/photos/:id -> 409 CONFLICT on stale baseVersion
    const patchOk = await client.updatePhoto(photo1.id, {
      baseVersion: 1,
      isFavorite: true,
      filmProfileId: 'film-17',
    });
    expect(patchOk.ok).toBe(true);
    expect(patchOk.status).toBe(200);
    expect(patchOk.data?.version).toBe(2);
    expect(patchOk.data?.isFavorite).toBe(true);

    const patchConflict = await client.updatePhoto(photo1.id, {
      baseVersion: 1, // Stale!
      isFavorite: false,
    });
    expect(patchConflict.ok).toBe(false);
    expect(patchConflict.status).toBe(409);
    expect(patchConflict.error?.code).toBe('CONFLICT');
    expect((patchConflict.error?.details as { serverVersion?: number })?.serverVersion).toBe(2);

    // 5. Albums CRUD + attach/detach photo
    const createAlbumRes = await client.createAlbum({
      name: 'Kyoto Midnight',
      description: 'Anamorphic and halation frames',
    });
    expect(createAlbumRes.ok).toBe(true);
    expect(createAlbumRes.status).toBe(201);
    const albumId = createAlbumRes.data!.id;

    const addPhotoRes = await client.addPhotoToAlbum(albumId, photo1.id);
    expect(addPhotoRes.ok).toBe(true);
    expect(addPhotoRes.data?.added).toBe(true);

    const albumPhotosRes = await client.listPhotos({ albumId });
    expect(albumPhotosRes.ok).toBe(true);
    expect(albumPhotosRes.data?.items.map((p) => p.id)).toEqual([photo1.id]);

    const updateAlbumRes = await client.updateAlbum(albumId, {
      name: 'Kyoto Midnight 2026',
      coverPhotoId: photo1.id,
      baseVersion: 2, // addPhotoToAlbum bumped album version to 2
    });
    expect(updateAlbumRes.ok).toBe(true);
    expect(updateAlbumRes.data?.name).toBe('Kyoto Midnight 2026');

    const removePhotoRes = await client.removePhotoFromAlbum(albumId, photo1.id);
    expect(removePhotoRes.ok).toBe(true);
    expect(removePhotoRes.data?.removed).toBe(true);

    const deleteAlbumRes = await client.deleteAlbum(albumId);
    expect(deleteAlbumRes.ok).toBe(true);
    expect(deleteAlbumRes.data?.deleted).toBe(true);

    // 6. Custom film profiles CRUD & User settings sync
    const profilesList = await client.listFilmProfiles();
    expect(profilesList.ok).toBe(true);
    expect(profilesList.data?.systemProfiles).toHaveLength(18);

    const createProfile = await client.createCustomFilmProfile({
      name: 'Studio Warm Negative',
      category: 'analog',
      definition: { contrast: 1.08, saturation: 1.12, bloomStrength: 0.18 },
    });
    expect(createProfile.ok).toBe(true);
    expect(createProfile.status).toBe(201);
    const customProfileId = String(createProfile.data?.id);

    const patchProfile = await client.updateCustomFilmProfile(customProfileId, {
      name: 'Studio Warm Negative v2',
      baseVersion: 1,
    });
    expect(patchProfile.ok).toBe(true);
    expect(patchProfile.data?.version).toBe(2);

    const delProfile = await client.deleteCustomFilmProfile(customProfileId);
    expect(delProfile.ok).toBe(true);
    expect(delProfile.data?.deleted).toBe(true);

    const getSettings = await client.getSettings();
    expect(getSettings.ok).toBe(true);
    expect(getSettings.data?.version).toBe(1);

    const putSettings = await client.updateSettings({
      baseVersion: 1,
      defaultFilmProfileId: 'film-13',
      perDeviceControlLayouts: {
        'pixel-9-pro': {
          presetId: 'street',
          presetName: 'Street',
          enabledControls: ['ISO', 'SHUTTER_SPEED', 'EV_COMPENSATION'],
          orderedControls: ['EV_COMPENSATION', 'ISO', 'SHUTTER_SPEED'],
          quickAccessControls: ['EV_COMPENSATION'],
          hideAdvancedControls: false,
        },
      },
    });
    expect(putSettings.ok).toBe(true);
    expect(putSettings.data?.version).toBe(2);
    expect(putSettings.data?.defaultFilmProfileId).toBe('film-13');

    // 7. Delta sync returning mutations & conflicts
    const deltaInit = await client.syncDelta({ sinceCursor: 0, mutations: [] });
    expect(deltaInit.ok).toBe(true);
    expect(deltaInit.data?.photos).toHaveLength(2);
    const cursor1 = deltaInit.data!.nextCursor;
    expect(cursor1).toBeGreaterThan(0);

    const conflictAlbum = await client.createAlbum({ name: 'Sync Conflict Roll' });
    expect(conflictAlbum.ok).toBe(true);
    const conflictAlbumId = conflictAlbum.data!.id;

    const deltaWithMutations = await client.syncDelta({
      sinceCursor: cursor1,
      deviceId: loginRes.data?.device.id,
      mutations: [
        {
          entityType: 'photo',
          entityId: photo2.id,
          operation: 'upsert',
          baseVersion: 1,
          payload: { isFavorite: true },
        },
        {
          entityType: 'album',
          entityId: conflictAlbumId,
          operation: 'upsert',
          baseVersion: 99, // Stale / mismatched version -> triggers conflict
          payload: { name: 'Should Conflict' },
        },
      ],
    });
    expect(deltaWithMutations.ok).toBe(true);
    expect(deltaWithMutations.data?.appliedMutations).toEqual([photo2.id]);
    expect(deltaWithMutations.data?.conflicts).toHaveLength(1);
    expect(deltaWithMutations.data?.conflicts[0]).toMatchObject({
      entityType: 'album',
      entityId: conflictAlbumId,
      clientBaseVersion: 99,
      serverVersion: 1,
    });

    const quotaBeforeDelete = await client.getStorageQuota();
    expect(quotaBeforeDelete.ok).toBe(true);
    expect(quotaBeforeDelete.data?.photoCount).toBe(2);
    expect(quotaBeforeDelete.data?.usedBytes).toBeGreaterThan(0);

    const deleteRes = await client.deletePhoto(photo2.id);
    expect(deleteRes.ok).toBe(true);
    expect(deleteRes.data?.deleted).toBe(true);

    const quotaAfterDelete = await client.getStorageQuota();
    expect(quotaAfterDelete.ok).toBe(true);
    expect(quotaAfterDelete.data?.photoCount).toBe(1);
  });

  it('handles single-flight 401 refresh rotation, detects refresh-token reuse attacks, and revokes tokens on logout', async () => {
    const storage = new MemoryTokenStorage();
    let refreshHttpCalls = 0;

    const countingFetch: typeof fetch = async (input, init) => {
      if (String(input).endsWith('/api/auth/refresh')) {
        refreshHttpCalls += 1;
      }
      return globalThis.fetch(input, init);
    };

    const client = new AwwcamApiClient({
      baseUrl,
      tokenStorage: storage,
      fetchImpl: countingFetch,
    });

    const reg = await client.register({
      email: `rotation-${randomUUID()}@awwcam.test`,
      password: 'RotationPassword!2026',
      displayName: 'Token Rotation Tester',
      deviceName: 'Pixel 9',
      platform: 'android-native',
    });
    expect(reg.ok).toBe(true);

    const initialRefresh = reg.data!.tokens.refreshToken;
    const expiredJwt = signJwtHs256({
      userId: reg.data!.user.id,
      deviceId: reg.data!.device.id,
      ttlSeconds: -30,
    }).token;

    // Simulate expired access token while keeping valid refresh token
    storage.setTokens({
      accessToken: expiredJwt,
      refreshToken: initialRefresh,
    });

    const [me1, me2] = await Promise.all([client.getMe(), client.getMe()]);
    expect(me1.ok).toBe(true);
    expect(me2.ok).toBe(true);
    expect(refreshHttpCalls).toBe(1); // Single-flight refresh guarantee

    const rotatedTokens = storage.getTokens()!;
    expect(rotatedTokens.refreshToken).not.toBe(initialRefresh);

    // Simulate attacker replaying the already-rotated initialRefresh token
    const attackRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: initialRefresh }),
    });
    expect(attackRes.status).toBe(401);

    // Entire family (including the legitimate rotated refresh token) must now be revoked!
    const victimPostAttackRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: rotatedTokens.refreshToken }),
    });
    expect(victimPostAttackRes.status).toBe(401);

    // Audit log records REFRESH_TOKEN_REUSE_DETECTED
    const auditRes = await client.getAuditLogs(20);
    expect(auditRes.ok).toBe(true);
    expect(
      auditRes.data?.some((evt) => evt.action === 'REFRESH_TOKEN_REUSE_DETECTED')
    ).toBe(true);

    // Fresh login + logout revokes active tokens cleanly
    const freshLogin = await client.login({
      email: reg.data!.user.email,
      password: 'RotationPassword!2026',
      deviceName: 'Desktop Studio',
      platform: 'desktop-pwa',
    });
    expect(freshLogin.ok).toBe(true);
    const activeRefreshBeforeLogout = storage.getTokens()!.refreshToken;

    const logoutRes = await client.logout();
    expect(logoutRes.ok).toBe(true);
    expect(logoutRes.data?.revoked).toBe(true);
    expect(storage.getTokens()).toBeNull();
    expect(client.isAuthenticated()).toBe(false);

    const postLogoutRefresh = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: activeRefreshBeforeLogout }),
    });
    expect(postLogoutRefresh.status).toBe(401);
  });
});
