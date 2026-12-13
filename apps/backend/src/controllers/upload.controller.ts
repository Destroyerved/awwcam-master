import { Request, Response, NextFunction } from 'express';
import {
  ResumableUploadCompleteSchema,
  ResumableUploadInitSchema,
} from '@awwcam/shared-types';
import { uploadService } from '../services/upload.service.js';
import { uploadChunkParamsSchema, uploadIdParamSchema } from '../validation/common.schema.js';
import { AppError } from '../utils/errors.js';

export class UploadController {
  public async initUpload(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = ResumableUploadInitSchema.parse(req.body);
      const result = await uploadService.initUpload(
        req.auth!.userId,
        req.auth!.deviceId,
        body,
        req.ip
      );
      res.status(201).json({ data: result });
    } catch (err) {
      next(err);
    }
  }

  public async uploadChunk(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { uploadId, index } = uploadChunkParamsSchema.parse(req.params);
      if (!Buffer.isBuffer(req.body)) {
        throw AppError.invalidRequest('Chunk body must be sent as raw binary (application/octet-stream).');
      }

      const result = await uploadService.uploadChunk(req.auth!.userId, uploadId, index, req.body);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }

  public async completeUpload(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { uploadId } = uploadIdParamSchema.parse(req.params);
      const body = ResumableUploadCompleteSchema.parse(req.body ?? {});
      const photo = await uploadService.completeUpload(
        req.auth!.userId,
        req.auth!.deviceId,
        uploadId,
        body,
        req.ip
      );
      res.status(201).json({ data: photo });
    } catch (err) {
      next(err);
    }
  }
}

export const uploadController = new UploadController();
