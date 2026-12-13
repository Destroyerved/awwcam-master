import type { PlatformKind } from '@awwcam/shared-types';

export interface AuthContext {
  userId: string;
  deviceId: string;
  tokenId: string;
}

export interface JwtClaims {
  sub: string;
  did: string;
  iat: number;
  exp: number;
  jti: string;
}

export interface UserDbRecord {
  id: string;
  email: string;
  passwordHash: string;
  displayName: string;
  storageQuotaBytes: number;
  createdAt: number;
  updatedAt: number;
}

export interface DeviceDbRecord {
  id: string;
  userId: string;
  deviceName: string;
  platform: PlatformKind;
  model: string | null;
  osVersion: string | null;
  appVersion: string | null;
  capabilitiesJson: Record<string, unknown> | null;
  lastSeenAt: number;
  revokedAt: number | null;
  createdAt: number;
}

export interface RefreshTokenDbRecord {
  id: string;
  userId: string;
  deviceId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: number;
  revokedAt: number | null;
  replacedById: string | null;
  createdAt: number;
}

export interface AuditLogRecord {
  id: string;
  userId: string | null;
  deviceId: string | null;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  ipAddress: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: number;
}
