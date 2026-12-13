import { randomUUID } from 'node:crypto';
import type {
  AuthSessionResponse,
  AuthTokens,
  LoginRequest,
  LogoutRequest,
  RegisterRequest,
  UserProfile,
} from '@awwcam/shared-types';
import { env } from '../config/env.js';
import { userRepository } from '../repositories/user.repository.js';
import { deviceRepository } from '../repositories/device.repository.js';
import { refreshTokenRepository } from '../repositories/refreshToken.repository.js';
import { auditService } from './audit.service.js';
import {
  generateOpaqueToken,
  hashPasswordScrypt,
  sha256Hex,
  signJwtHs256,
  verifyPasswordScrypt,
} from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';
import type { AuthContext, DeviceDbRecord, UserDbRecord } from '../types/auth.js';

export class AuthService {
  private issueSession(user: UserDbRecord, device: DeviceDbRecord): AuthSessionResponse {
    const now = Date.now();
    const access = signJwtHs256({ userId: user.id, deviceId: device.id });

    const refreshToken = generateOpaqueToken(32);
    const refreshId = randomUUID();
    const familyId = randomUUID();
    const expiresAt = now + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;

    refreshTokenRepository.insert({
      id: refreshId,
      userId: user.id,
      deviceId: device.id,
      familyId,
      tokenHash: sha256Hex(refreshToken),
      expiresAt,
      revokedAt: null,
      replacedById: null,
      createdAt: now,
    });

    const tokens: AuthTokens = {
      accessToken: access.token,
      refreshToken,
      expiresInSeconds: env.JWT_ACCESS_TTL_SECONDS,
      tokenType: 'Bearer',
    };

    return {
      user: userRepository.toUserProfile(user),
      device: deviceRepository.toDeviceRecord(device),
      tokens,
    };
  }

  public async register(input: RegisterRequest, ipAddress?: string): Promise<AuthSessionResponse> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = userRepository.findByEmail(normalizedEmail);
    if (existing) {
      auditService.record({
        userId: existing.id,
        action: 'AUTH_REGISTER_DUPLICATE',
        resourceType: 'user',
        resourceId: existing.id,
        ipAddress: ipAddress ?? null,
        metadata: { email: normalizedEmail },
      });
      throw AppError.conflict('An account with this email already exists.');
    }

    const now = Date.now();
    const userId = randomUUID();
    const defaultDisplay = normalizedEmail.split('@')[0]?.slice(0, 80) || 'Awwcam User';

    const user = userRepository.createUser({
      id: userId,
      email: normalizedEmail,
      passwordHash: hashPasswordScrypt(input.password),
      displayName: input.displayName?.trim() || defaultDisplay,
      storageQuotaBytes: env.MAX_STORAGE_MB_PER_CLIENT * 1024 * 1024,
      createdAt: now,
      updatedAt: now,
    });

    const device = deviceRepository.createDevice({
      id: randomUUID(),
      userId: user.id,
      deviceName: input.deviceName?.trim() || 'Primary Device',
      platform: input.platform ?? 'desktop-pwa',
      model: null,
      osVersion: null,
      appVersion: null,
      capabilitiesJson: null,
      lastSeenAt: now,
      revokedAt: null,
      createdAt: now,
    });

    auditService.record({
      userId: user.id,
      deviceId: device.id,
      action: 'AUTH_REGISTER',
      resourceType: 'user',
      resourceId: user.id,
      ipAddress: ipAddress ?? null,
      metadata: { platform: device.platform },
    });

    return this.issueSession(user, device);
  }

  public async login(
    input: LoginRequest & { deviceId?: string },
    ipAddress?: string
  ): Promise<AuthSessionResponse> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const user = userRepository.findByEmail(normalizedEmail);

    if (!user || !verifyPasswordScrypt(input.password, user.passwordHash)) {
      auditService.record({
        userId: user?.id ?? null,
        action: 'AUTH_LOGIN_FAILED',
        resourceType: 'user',
        resourceId: user?.id ?? null,
        ipAddress: ipAddress ?? null,
        metadata: { email: normalizedEmail },
      });
      throw AppError.unauthorized('Invalid email or password.');
    }

    const now = Date.now();
    let device: DeviceDbRecord | null = null;
    if (input.deviceId) {
      const existingDevice = deviceRepository.findById(input.deviceId, user.id);
      if (existingDevice && existingDevice.revokedAt === null) {
        deviceRepository.touchLastSeen(existingDevice.id, user.id, now);
        device = { ...existingDevice, lastSeenAt: now };
      }
    }

    if (!device) {
      device = deviceRepository.createDevice({
        id: randomUUID(),
        userId: user.id,
        deviceName: input.deviceName?.trim() || 'Awwcam Device',
        platform: input.platform ?? 'desktop-pwa',
        model: null,
        osVersion: null,
        appVersion: null,
        capabilitiesJson: null,
        lastSeenAt: now,
        revokedAt: null,
        createdAt: now,
      });
    }

    auditService.record({
      userId: user.id,
      deviceId: device.id,
      action: 'AUTH_LOGIN_SUCCESS',
      resourceType: 'device',
      resourceId: device.id,
      ipAddress: ipAddress ?? null,
      metadata: { platform: device.platform },
    });

    return this.issueSession(user, device);
  }

  public async refresh(refreshToken: string, ipAddress?: string): Promise<AuthSessionResponse> {
    const now = Date.now();
    const tokenHash = sha256Hex(refreshToken);
    const newTokenId = randomUUID();
    const newPlainRefreshToken = generateOpaqueToken(32);
    const newTokenHash = sha256Hex(newPlainRefreshToken);
    const newExpiresAt = now + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;

    const outcome = refreshTokenRepository.rotateTokenAtomically({
      tokenHash,
      newTokenId,
      newTokenHash,
      newExpiresAt,
      now,
    });

    if (outcome.status === 'NOT_FOUND') {
      auditService.record({
        action: 'AUTH_REFRESH_INVALID',
        resourceType: 'refresh_token',
        ipAddress: ipAddress ?? null,
      });
      throw AppError.unauthorized('Invalid refresh token.');
    }

    if (outcome.status === 'REUSE_DETECTED') {
      auditService.record({
        userId: outcome.record.userId,
        deviceId: outcome.record.deviceId,
        action: 'REFRESH_TOKEN_REUSE_DETECTED',
        resourceType: 'refresh_token',
        resourceId: outcome.record.id,
        ipAddress: ipAddress ?? null,
        metadata: {
          severity: 'CRITICAL',
          familyId: outcome.record.familyId,
          reusedTokenId: outcome.record.id,
        },
      });
      throw AppError.unauthorized('Refresh token reuse detected. Session family has been revoked.');
    }

    if (outcome.status === 'EXPIRED') {
      auditService.record({
        userId: outcome.record.userId,
        deviceId: outcome.record.deviceId,
        action: 'AUTH_REFRESH_EXPIRED',
        resourceType: 'refresh_token',
        resourceId: outcome.record.id,
        ipAddress: ipAddress ?? null,
      });
      throw AppError.unauthorized('Refresh token has expired.');
    }

    if (outcome.status === 'DEVICE_REVOKED') {
      auditService.record({
        userId: outcome.record.userId,
        deviceId: outcome.record.deviceId,
        action: 'AUTH_REFRESH_DEVICE_REVOKED',
        resourceType: 'device',
        resourceId: outcome.record.deviceId,
        ipAddress: ipAddress ?? null,
      });
      throw AppError.unauthorized('Device session has been revoked.');
    }

    const user = userRepository.findById(outcome.newRecord.userId);
    const device = deviceRepository.findById(outcome.newRecord.deviceId, outcome.newRecord.userId);
    if (!user || !device || device.revokedAt !== null) {
      throw AppError.unauthorized('User or device session is no longer active.');
    }

    const access = signJwtHs256({ userId: user.id, deviceId: device.id });

    auditService.record({
      userId: user.id,
      deviceId: device.id,
      action: 'AUTH_TOKEN_REFRESHED',
      resourceType: 'refresh_token',
      resourceId: outcome.newRecord.id,
      ipAddress: ipAddress ?? null,
      metadata: { familyId: outcome.newRecord.familyId },
    });

    return {
      user: userRepository.toUserProfile(user),
      device: deviceRepository.toDeviceRecord(device),
      tokens: {
        accessToken: access.token,
        refreshToken: newPlainRefreshToken,
        expiresInSeconds: env.JWT_ACCESS_TTL_SECONDS,
        tokenType: 'Bearer',
      },
    };
  }

  public async logout(
    auth: AuthContext,
    body: LogoutRequest,
    ipAddress?: string
  ): Promise<{ revoked: boolean }> {
    const now = Date.now();

    if (body.allDevices) {
      refreshTokenRepository.revokeAllForUser(auth.userId, now);
    } else if (body.refreshToken) {
      const tokenRow = refreshTokenRepository.findByTokenHash(sha256Hex(body.refreshToken));
      if (tokenRow && tokenRow.userId === auth.userId) {
        refreshTokenRepository.revokeFamily(tokenRow.familyId, now);
      }
      refreshTokenRepository.revokeAllForDevice(auth.userId, auth.deviceId, now);
    } else {
      refreshTokenRepository.revokeAllForDevice(auth.userId, auth.deviceId, now);
    }

    auditService.record({
      userId: auth.userId,
      deviceId: auth.deviceId,
      action: 'AUTH_LOGOUT',
      resourceType: 'device',
      resourceId: auth.deviceId,
      ipAddress: ipAddress ?? null,
      metadata: { allDevices: Boolean(body.allDevices) },
    });

    return { revoked: true };
  }

  public async getMe(userId: string): Promise<UserProfile> {
    const user = userRepository.findById(userId);
    if (!user) {
      throw AppError.unauthorized('User account not found.');
    }
    return userRepository.toUserProfile(user);
  }
}

export const authService = new AuthService();
