import { Request, Response, NextFunction } from 'express';
import { PhotoUpdateRequestSchema } from '@awwcam/shared-types';
import { photoService } from '../services/photo.service.js';
import { syncService } from '../services/sync.service.js';
import { quotaService } from '../services/quota.service.js';
import { maintenanceService } from '../services/maintenance.service.js';
import {
  createPhotoBodySchema,
  listPhotosQuerySchema,
  syncManifestBodySchema,
  photoIdParamSchema,
} from '../validation/photo.schema.js';
import { AppError } from '../utils/errors.js';

export class PhotoController {
  public async createPhoto(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.auth!.userId;
      const deviceId = req.auth!.deviceId;
      const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
      const singleFile = req.file;

      let processedBuffer: Buffer | undefined;
      let originalBuffer: Buffer | undefined;
      let thumbnailBuffer: Buffer | undefined;
      let declaredMimeType = 'image/jpeg';
      let declaredOriginalMimeType: string | undefined;

      if (files?.processed?.[0]) {
        processedBuffer = files.processed[0].buffer;
        declaredMimeType = files.processed[0].mimetype || 'image/jpeg';
      } else if (files?.file?.[0]) {
        processedBuffer = files.file[0].buffer;
        declaredMimeType = files.file[0].mimetype || 'image/jpeg';
      } else if (files?.image?.[0]) {
        processedBuffer = files.image[0].buffer;
        declaredMimeType = files.image[0].mimetype || 'image/jpeg';
      } else if (singleFile) {
        processedBuffer = singleFile.buffer;
        declaredMimeType = singleFile.mimetype || 'image/jpeg';
      } else if (files?.original?.[0]) {
        processedBuffer = files.original[0].buffer;
        declaredMimeType = files.original[0].mimetype || 'image/jpeg';
      } else if (req.body.imageBase64) {
        const raw = String(req.body.imageBase64);
        const match = raw.match(/^data:([^;]+);base64,(.*)$/);
        if (match) {
          declaredMimeType = match[1];
          processedBuffer = Buffer.from(match[2], 'base64');
        } else {
          processedBuffer = Buffer.from(raw, 'base64');
        }
      }

      if (files?.original?.[0] && (files.processed?.[0] || files.file?.[0] || files.image?.[0] || singleFile)) {
        originalBuffer = files.original[0].buffer;
        declaredOriginalMimeType = files.original[0].mimetype || 'image/jpeg';
      }

      if (files?.thumbnail?.[0]) {
        thumbnailBuffer = files.thumbnail[0].buffer;
      } else if (req.body.thumbnailBase64) {
        const rawThumb = String(req.body.thumbnailBase64);
        const match = rawThumb.match(/^data:([^;]+);base64,(.*)$/);
        thumbnailBuffer = match
          ? Buffer.from(match[2], 'base64')
          : Buffer.from(rawThumb, 'base64');
      }

      if (!processedBuffer || processedBuffer.length === 0) {
        throw AppError.invalidImage('Photo file or image payload is required.');
      }

      const bodyParsed = createPhotoBodySchema.parse(req.body);

      const idempotencyHeader = (
        req.header('Idempotency-Key') || req.header('X-Upload-ID')
      )?.trim();
      if (idempotencyHeader && !bodyParsed.uploadId) {
        bodyParsed.uploadId = idempotencyHeader;
      }

      const created = await photoService.createPhoto(userId, deviceId, bodyParsed, processedBuffer, {
        originalBuffer,
        thumbnailBuffer,
        declaredMimeType,
        declaredOriginalMimeType,
        ipAddress: req.ip,
      });

      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }

  public async getPhoto(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = photoIdParamSchema.parse(req.params);
      const photo = await photoService.getPhoto(req.auth!.userId, id);
      res.status(200).json({ data: photo });
    } catch (err) {
      next(err);
    }
  }

  public async updatePhoto(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = photoIdParamSchema.parse(req.params);
      const body = PhotoUpdateRequestSchema.parse(req.body);
      const updated = await photoService.updatePhoto(
        req.auth!.userId,
        req.auth!.deviceId,
        id,
        body,
        req.ip
      );
      res.status(200).json({ data: updated });
    } catch (err) {
      next(err);
    }
  }

  public async getPhotoImage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = photoIdParamSchema.parse(req.params);
      const { data, mimeType } = await photoService.getPhotoImage(req.auth!.userId, id);

      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Length', data.length);
      res.setHeader('Cache-Control', 'private, max-age=86400');
      res.status(200).send(data);
    } catch (err) {
      next(err);
    }
  }

  public async getPhotoOriginal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = photoIdParamSchema.parse(req.params);
      const { data, mimeType } = await photoService.getPhotoOriginal(req.auth!.userId, id);

      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Length', data.length);
      res.setHeader('Cache-Control', 'private, max-age=86400');
      res.status(200).send(data);
    } catch (err) {
      next(err);
    }
  }

  public async getPhotoThumbnail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = photoIdParamSchema.parse(req.params);
      const { data, mimeType } = await photoService.getPhotoThumbnail(req.auth!.userId, id);

      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Length', data.length);
      res.setHeader('Cache-Control', 'private, max-age=86400');
      res.status(200).send(data);
    } catch (err) {
      next(err);
    }
  }

  public async listPhotos(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listPhotosQuerySchema.parse(req.query);
      const result = await photoService.listPhotos(req.auth!.userId, query);

      res.status(200).json({
        items: result.items,
        page: result.page,
        limit: result.limit,
        total: result.total,
        hasMore: result.hasMore,
      });
    } catch (err) {
      next(err);
    }
  }

  public async deletePhoto(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = photoIdParamSchema.parse(req.params);
      const result = await photoService.deletePhoto(req.auth!.userId, req.auth!.deviceId, id, req.ip);

      res.status(200).json({
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  public async syncManifest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = syncManifestBodySchema.parse(req.body);
      const manifest = await syncService.reconcileManifest(req.auth!.userId, body.clientPhotoIds);

      res.status(200).json({ data: manifest });
    } catch (err) {
      next(err);
    }
  }

  public async getClientStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stats = await quotaService.getStats(req.auth!.userId);
      res.status(200).json({ data: stats });
    } catch (err) {
      next(err);
    }
  }

  public async auditOrphans(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const audit = await maintenanceService.auditOrphans();
      res.status(200).json({ data: audit });
    } catch (err) {
      next(err);
    }
  }

  public async cleanupOrphans(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await maintenanceService.cleanupOrphans({ deleteUnreferenced: true });
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
}

export const photoController = new PhotoController();
