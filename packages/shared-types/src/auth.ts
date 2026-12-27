import { z } from 'zod';
import { PlatformKindSchema } from './common.js';

export const RegisterRequestSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(10, 'Password must be at least 10 characters').max(128),
  displayName: z.string().trim().min(1).max(80).optional(),
  deviceName: z.string().trim().min(1).max(100).optional(),
  platform: PlatformKindSchema.optional(),
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(128),
  deviceName: z.string().trim().min(1).max(100).optional(),
  platform: PlatformKindSchema.optional(),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const RefreshRequestSchema = z.object({
  refreshToken: z.string().min(20).max(512),
});
export type RefreshRequest = z.infer<typeof RefreshRequestSchema>;

export const LogoutRequestSchema = z.object({
  refreshToken: z.string().min(20).max(512).optional(),
  allDevices: z.boolean().optional(),
});
export type LogoutRequest = z.infer<typeof LogoutRequestSchema>;

export const UserProfileSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  displayName: z.string(),
  storageQuotaBytes: z.number().int().nonnegative(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const AuthTokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresInSeconds: z.number().int().positive(),
  tokenType: z.literal('Bearer'),
});
export type AuthTokens = z.infer<typeof AuthTokensSchema>;

export const DeviceRegistrationSchema = z.object({
  deviceName: z.string().trim().min(1).max(100),
  platform: PlatformKindSchema,
  model: z.string().trim().max(120).optional(),
  osVersion: z.string().trim().max(64).optional(),
  appVersion: z.string().trim().max(32).optional(),
  capabilitiesJson: z.record(z.string(), z.unknown()).optional(),
});
export type DeviceRegistration = z.infer<typeof DeviceRegistrationSchema>;

export const DeviceUpdateSchema = z.object({
  deviceName: z.string().trim().min(1).max(100).optional(),
  appVersion: z.string().trim().max(32).optional(),
  capabilitiesJson: z.record(z.string(), z.unknown()).optional(),
});
export type DeviceUpdate = z.infer<typeof DeviceUpdateSchema>;

export const DeviceRecordSchema = z.object({
  id: z.string(),
  userId: z.string(),
  deviceName: z.string(),
  platform: PlatformKindSchema,
  model: z.string().nullable().optional(),
  osVersion: z.string().nullable().optional(),
  appVersion: z.string().nullable().optional(),
  capabilitiesJson: z.record(z.string(), z.unknown()).nullable().optional(),
  lastSeenAt: z.number().int(),
  revokedAt: z.number().int().nullable().optional(),
  createdAt: z.number().int(),
});
export type DeviceRecord = z.infer<typeof DeviceRecordSchema>;

export interface AuthSessionResponse {
  user: UserProfile;
  device: DeviceRecord;
  tokens: AuthTokens;
}
