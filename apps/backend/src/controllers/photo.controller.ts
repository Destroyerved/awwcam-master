import { Request, Response, NextFunction } from 'express';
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
      const clientId = req.clientId!;
      const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
      const singleFile = req.file;

      let imageBuffer: Buffer | undefined;
      let thumbnailBuffer: Buffer | undefined;
      let mimeType = 'image/jpeg';

      // 1. Check multipart files: 'file' or 'image'
      if (files?.file?.[0]) {
        imageBuffer = files.file[0].buffer;
        mimeType = files.file[0].mimetype || 'image/jpeg';
      } else if (files?.image?.[0]) {
        imageBuffer = files.image[0].buffer;
        mimeType = files.image[0].mimetype || 'image/jpeg';
      } else if (singleFile) {
        imageBuffer = singleFile.buffer;
        mimeType = singleFile.mimetype || 'image/jpeg';
      } else if (req.body.imageBase64) {
        // Direct Base64 payload support
        const raw = String(req.body.imageBase64);
        const match = raw.match(/^data:([^;]+);base64,(.*)$/);
        if (match) {
          mimeType = match[1];
          imageBuffer = Buffer.from(match[2], 'base64');
        } else {
          imageBuffer = Buffer.from(raw, 'base64');
        }
      }

      if (files?.thumbnail?.[0]) {
        thumbnailBuffer = files.thumbnail[0].buffer;
      } else if (req.body.thumbnailBase64) {
        const rawThumb = String(req.body.thumbnailBase64);
        const match = rawThumb.match(/^data:([^;]+);base64,(.*)$/);
        thumbnailBuffer = match ? Buffer.from(match[2], 'base64') : Buffer.from(rawThumb, 'base64');
      }

      if (!imageBuffer || imageBuffer.length === 0) {
        throw AppError.invalidImage('Photo file or image payload is required.');
      }

      const bodyParsed = createPhotoBodySchema.parse(req.body);

      // Support Idempotency-Key / X-Upload-ID headers as fallback if not in form body
      const idempotencyHeader = (req.header('Idempotency-Key') || req.header('X-Upload-ID'))?.trim();
      if (idempotencyHeader && !bodyParsed.uploadId) {
        bodyParsed.uploadId = idempotencyHeader;
      }

      const created = await photoService.createPhoto(
        clientId,
        bodyParsed,
        imageBuffer,
        thumbnailBuffer,
        mimeType
      );

      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }

  public async getPhoto(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = photoIdParamSchema.parse(req.params);
      const photo = await photoService.getPhoto(req.clientId!, id);
      res.status(200).json({ data: photo });
    } catch (err) {
      next(err);
    }
  }

  public async getPhotoImage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = photoIdParamSchema.parse(req.params);
      const { data, mimeType } = await photoService.getPhotoImage(req.clientId!, id);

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
      const { data, mimeType } = await photoService.getPhotoThumbnail(req.clientId!, id);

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
      const result = await photoService.listPhotos(req.clientId!, query.page, query.limit);

      res.status(200).json({
        items: result.items,
        page: result.page,
        limit: result.limit,
        total: result.total,
      });
    } catch (err) {
      next(err);
    }
  }

  public async deletePhoto(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = photoIdParamSchema.parse(req.params);
      await photoService.deletePhoto(req.clientId!, id);

      res.status(200).json({
        data: {
          success: true,
          id,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  public async syncManifest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = syncManifestBodySchema.parse(req.body);
      const manifest = await syncService.reconcileManifest(req.clientId!, body.clientPhotoIds);

      res.status(200).json({ data: manifest });
    } catch (err) {
      next(err);
    }
  }

  public async getClientStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stats = await quotaService.getStats(req.clientId!);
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
