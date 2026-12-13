import type {
  ResumableUploadComplete,
  ResumableUploadInit,
  ResumableUploadInitResponse,
  SharedPhotoMetadata,
} from '@awwcam/shared-types';
import { env } from '../config/env.js';
import { uploadRepository } from '../repositories/upload.repository.js';
import { photoRepository } from '../repositories/photo.repository.js';
import { storageService } from './storage.service.js';
import { quotaService } from './quota.service.js';
import { photoService } from './photo.service.js';
import { auditService } from './audit.service.js';
import { sha256Hex } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';

export class UploadService {
  public async initUpload(
    userId: string,
    authDeviceId: string,
    input: ResumableUploadInit,
    ipAddress?: string
  ): Promise<ResumableUploadInitResponse> {
    const maxBytes = env.MAX_UPLOAD_MB * 1024 * 1024;
    if (input.totalBytes > maxBytes) {
      throw AppError.photoTooLarge(
        `Upload totalBytes (${input.totalBytes}) exceeds maximum allowed ${env.MAX_UPLOAD_MB} MB.`
      );
    }

    const expectedChunks = Math.ceil(input.totalBytes / input.chunkSizeBytes);
    if (input.totalChunks !== expectedChunks) {
      throw AppError.invalidRequest(
        `Invalid chunk geometry: totalChunks (${input.totalChunks}) does not match ceil(totalBytes / chunkSizeBytes) (${expectedChunks}).`
      );
    }

    // Check existing uploadId across all owners first to prevent cross-user hijacking
    const anyExisting = uploadRepository.findByIdAnyOwner(input.uploadId);
    if (anyExisting) {
      if (anyExisting.userId !== userId) {
        throw AppError.conflict('This uploadId is already in use.');
      }

      if (anyExisting.status === 'completed') {
        throw AppError.conflict('This uploadId has already been completed.');
      }

      if (anyExisting.expiresAt > Date.now()) {
        return {
          uploadId: anyExisting.uploadId,
          chunkSizeBytes: anyExisting.chunkSizeBytes,
          totalChunks: anyExisting.totalChunks,
          receivedChunks: anyExisting.receivedChunks,
          expiresAt: anyExisting.expiresAt,
        };
      }
    }

    await quotaService.checkQuota(userId, input.totalBytes);

    const now = Date.now();
    const expiresAt = now + env.CHUNK_UPLOAD_TTL_MINUTES * 60 * 1000;

    const metadata: Record<string, unknown> = {};
    if (input.editRecipe) metadata.editRecipe = input.editRecipe;
    if (input.exif) metadata.exif = input.exif;
    if (input.aspectRatio) metadata.aspectRatio = input.aspectRatio;
    if (input.filmProfileId) metadata.filmProfileId = input.filmProfileId;
    if (input.captureTimestamp !== undefined) metadata.captureTimestamp = input.captureTimestamp;

    const record = uploadRepository.create({
      uploadId: input.uploadId,
      userId,
      deviceId: input.deviceId ?? authDeviceId,
      filename: input.filename,
      mimeType: input.mimeType,
      totalBytes: input.totalBytes,
      chunkSizeBytes: input.chunkSizeBytes,
      totalChunks: input.totalChunks,
      receivedChunks: [],
      sha256: input.sha256?.toLowerCase() ?? null,
      metadata: Object.keys(metadata).length > 0 ? metadata : null,
      status: 'pending',
      expiresAt,
      createdAt: now,
    });

    auditService.record({
      userId,
      deviceId: authDeviceId,
      action: 'RESUMABLE_UPLOAD_INIT',
      resourceType: 'upload',
      resourceId: record.uploadId,
      ipAddress: ipAddress ?? null,
      metadata: { totalBytes: record.totalBytes, totalChunks: record.totalChunks },
    });

    return {
      uploadId: record.uploadId,
      chunkSizeBytes: record.chunkSizeBytes,
      totalChunks: record.totalChunks,
      receivedChunks: record.receivedChunks,
      expiresAt: record.expiresAt,
    };
  }

  public async uploadChunk(
    userId: string,
    uploadId: string,
    chunkIndex: number,
    chunkBytes: Buffer
  ): Promise<{ uploadId: string; chunkIndex: number; received: boolean }> {
    const upload = uploadRepository.findById(uploadId, userId);
    if (!upload) {
      throw AppError.notFound('Resumable upload session not found.');
    }

    if (upload.status === 'completed') {
      throw AppError.conflict('Resumable upload session is already completed.');
    }

    if (upload.expiresAt <= Date.now()) {
      uploadRepository.updateStatus(uploadId, userId, 'expired');
      throw AppError.uploadExpired('Resumable upload session has expired.');
    }

    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= upload.totalChunks) {
      throw AppError.invalidRequest(
        `Invalid chunk index ${chunkIndex}. Expected 0..${upload.totalChunks - 1}.`
      );
    }

    if (!chunkBytes || chunkBytes.length === 0) {
      throw AppError.invalidRequest('Chunk payload cannot be empty.');
    }

    const isLastChunk = chunkIndex === upload.totalChunks - 1;
    const expectedLastSize =
      upload.totalBytes - upload.chunkSizeBytes * (upload.totalChunks - 1);

    if (!isLastChunk && chunkBytes.length !== upload.chunkSizeBytes) {
      throw AppError.invalidRequest(
        `Chunk ${chunkIndex} must be exactly ${upload.chunkSizeBytes} bytes (got ${chunkBytes.length}).`
      );
    }

    if (isLastChunk && chunkBytes.length !== expectedLastSize) {
      throw AppError.invalidRequest(
        `Final chunk ${chunkIndex} must be exactly ${expectedLastSize} bytes (got ${chunkBytes.length}).`
      );
    }

    await storageService.saveChunk(userId, uploadId, chunkIndex, chunkBytes);
    uploadRepository.recordReceivedChunk(uploadId, userId, chunkIndex);

    return {
      uploadId,
      chunkIndex,
      received: true,
    };
  }

  public async completeUpload(
    userId: string,
    deviceId: string,
    uploadId: string,
    payload: ResumableUploadComplete,
    ipAddress?: string
  ): Promise<SharedPhotoMetadata> {
    const upload = uploadRepository.findById(uploadId, userId);
    if (!upload) {
      throw AppError.notFound('Resumable upload session not found.');
    }

    if (upload.status === 'completed') {
      const existingPhoto = await photoRepository.getPhotoByUploadId(userId, uploadId);
      if (existingPhoto) {
        return photoRepository.toSharedMetadata(existingPhoto);
      }
    }

    if (upload.expiresAt <= Date.now()) {
      uploadRepository.updateStatus(uploadId, userId, 'expired');
      throw AppError.uploadExpired('Resumable upload session has expired.');
    }

    const receivedSet = new Set(upload.receivedChunks);
    const missingChunks: number[] = [];
    for (let i = 0; i < upload.totalChunks; i++) {
      if (!receivedSet.has(i)) {
        missingChunks.push(i);
      }
    }

    if (missingChunks.length > 0) {
      throw AppError.invalidRequest('Cannot complete upload: missing chunks.', { missingChunks });
    }

    const chunkBuffers: Buffer[] = [];
    for (let i = 0; i < upload.totalChunks; i++) {
      const chunkKey = storageService.generateChunkKey(userId, uploadId, i);
      const obj = await storageService.getObject(chunkKey);
      if (!obj) {
        throw AppError.invalidRequest(`Missing chunk ${i} in storage.`);
      }
      chunkBuffers.push(obj.data);
    }

    const assembled = Buffer.concat(chunkBuffers);
    if (assembled.length !== upload.totalBytes) {
      throw AppError.invalidRequest(
        `Assembled file size (${assembled.length}) does not match expected totalBytes (${upload.totalBytes}).`
      );
    }

    const expectedSha = payload.sha256?.toLowerCase() ?? upload.sha256?.toLowerCase();
    if (payload.sha256 && upload.sha256 && payload.sha256.toLowerCase() !== upload.sha256.toLowerCase()) {
      throw AppError.invalidRequest('Provided completion sha256 conflicts with init sha256.');
    }

    const actualSha = sha256Hex(assembled);
    if (expectedSha && actualSha !== expectedSha) {
      uploadRepository.updateStatus(uploadId, userId, 'failed');
      auditService.record({
        userId,
        deviceId,
        action: 'RESUMABLE_UPLOAD_CHECKSUM_MISMATCH',
        resourceType: 'upload',
        resourceId: uploadId,
        ipAddress: ipAddress ?? null,
        metadata: { expectedSha, actualSha },
      });
      throw AppError.invalidRequest(
        `SHA-256 verification failed: expected ${expectedSha}, got ${actualSha}.`
      );
    }

    const meta = upload.metadata ?? {};
    const photo = await photoService.createPhoto(
      userId,
      upload.deviceId ?? deviceId,
      {
        uploadId,
        editRecipe: meta.editRecipe as any,
        exif: meta.exif as any,
        aspectRatio: typeof meta.aspectRatio === 'string' ? meta.aspectRatio : undefined,
        filmProfileId: typeof meta.filmProfileId === 'string' ? meta.filmProfileId : undefined,
        captureTimestamp:
          typeof meta.captureTimestamp === 'number' ? meta.captureTimestamp : undefined,
        stripGps: payload.stripGps,
      },
      assembled,
      {
        declaredMimeType: upload.mimeType,
        ipAddress,
      }
    );

    uploadRepository.updateStatus(uploadId, userId, 'completed');

    // Best-effort cleanup of chunk artifacts
    for (let i = 0; i < upload.totalChunks; i++) {
      const chunkKey = storageService.generateChunkKey(userId, uploadId, i);
      try {
        await storageService.deleteObject(chunkKey);
      } catch {
        // Non-fatal chunk cleanup
      }
    }

    auditService.record({
      userId,
      deviceId,
      action: 'RESUMABLE_UPLOAD_COMPLETED',
      resourceType: 'photo',
      resourceId: photo.id,
      ipAddress: ipAddress ?? null,
      metadata: { uploadId, totalBytes: upload.totalBytes },
    });

    return photo;
  }
}

export const uploadService = new UploadService();
