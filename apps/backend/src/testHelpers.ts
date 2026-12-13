import request from 'supertest';
import sharp from 'sharp';
import type { Express } from 'express';
import { randomUUID } from 'node:crypto';
import type { AuthSessionResponse, PlatformKind } from '@awwcam/shared-types';

export async function registerTestUser(
  app: Express,
  overrides?: {
    email?: string;
    password?: string;
    displayName?: string;
    deviceName?: string;
    platform?: PlatformKind;
  }
): Promise<AuthSessionResponse> {
  const email = overrides?.email ?? `user-${randomUUID()}@example.com`;
  const password = overrides?.password ?? 'SuperSecurePass!123';

  const res = await request(app)
    .post('/api/auth/register')
    .send({
      email,
      password,
      displayName: overrides?.displayName ?? 'Test Photographer',
      deviceName: overrides?.deviceName ?? 'Test Studio',
      platform: overrides?.platform ?? 'desktop-pwa',
    });

  if (res.status !== 201) {
    throw new Error(`registerTestUser failed (${res.status}): ${JSON.stringify(res.body)}`);
  }

  return res.body.data as AuthSessionResponse;
}

export async function createJpegBuffer(
  width = 320,
  height = 240,
  color = { r: 40, g: 120, b: 220 }
): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: color },
  })
    .jpeg()
    .toBuffer();
}

export async function createWebpBuffer(
  width = 320,
  height = 240,
  color = { r: 80, g: 160, b: 90 }
): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: color },
  })
    .webp()
    .toBuffer();
}
