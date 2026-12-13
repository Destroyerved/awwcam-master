import { randomUUID } from 'node:crypto';
import type { DeviceRecord, DeviceRegistration, DeviceUpdate } from '@awwcam/shared-types';
import { deviceRepository } from '../repositories/device.repository.js';
import { auditService } from './audit.service.js';
import { AppError } from '../utils/errors.js';

export class DeviceService {
  public listDevices(userId: string): DeviceRecord[] {
    return deviceRepository.listByUser(userId).map((d) => deviceRepository.toDeviceRecord(d));
  }

  public registerDevice(
    userId: string,
    input: DeviceRegistration,
    ipAddress?: string
  ): DeviceRecord {
    const now = Date.now();
    const device = deviceRepository.createDevice({
      id: randomUUID(),
      userId,
      deviceName: input.deviceName,
      platform: input.platform,
      model: input.model ?? null,
      osVersion: input.osVersion ?? null,
      appVersion: input.appVersion ?? null,
      capabilitiesJson: input.capabilitiesJson ?? null,
      lastSeenAt: now,
      revokedAt: null,
      createdAt: now,
    });

    auditService.record({
      userId,
      deviceId: device.id,
      action: 'DEVICE_REGISTERED',
      resourceType: 'device',
      resourceId: device.id,
      ipAddress: ipAddress ?? null,
      metadata: { platform: device.platform, deviceName: device.deviceName },
    });

    return deviceRepository.toDeviceRecord(device);
  }

  public updateDevice(
    userId: string,
    deviceId: string,
    input: DeviceUpdate,
    ipAddress?: string
  ): DeviceRecord {
    const updated = deviceRepository.updateDevice(deviceId, userId, {
      deviceName: input.deviceName,
      appVersion: input.appVersion,
      capabilitiesJson: input.capabilitiesJson,
      lastSeenAt: Date.now(),
    });

    if (!updated) {
      throw AppError.notFound('Device not found.');
    }

    auditService.record({
      userId,
      deviceId: updated.id,
      action: 'DEVICE_UPDATED',
      resourceType: 'device',
      resourceId: updated.id,
      ipAddress: ipAddress ?? null,
    });

    return deviceRepository.toDeviceRecord(updated);
  }

  public revokeDevice(
    userId: string,
    deviceId: string,
    ipAddress?: string
  ): { revoked: boolean } {
    const now = Date.now();
    const revoked = deviceRepository.revokeDeviceAndTokens(deviceId, userId, now);
    if (!revoked) {
      throw AppError.notFound('Device not found.');
    }

    auditService.record({
      userId,
      deviceId,
      action: 'DEVICE_REVOKED',
      resourceType: 'device',
      resourceId: deviceId,
      ipAddress: ipAddress ?? null,
    });

    return { revoked: true };
  }
}

export const deviceService = new DeviceService();
