import { Request, Response, NextFunction } from 'express';
import {
  AlbumCreateSchema,
  AlbumPhotoActionSchema,
  AlbumUpdateSchema,
} from '@awwcam/shared-types';
import { albumService } from '../services/album.service.js';
import { albumPhotoParamsSchema, idParamSchema } from '../validation/common.schema.js';

export class AlbumController {
  public async listAlbums(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const albums = albumService.listAlbums(req.auth!.userId);
      res.status(200).json({ data: albums });
    } catch (err) {
      next(err);
    }
  }

  public async createAlbum(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = AlbumCreateSchema.parse(req.body);
      const album = await albumService.createAlbum(req.auth!.userId, req.auth!.deviceId, body, req.ip);
      res.status(201).json({ data: album });
    } catch (err) {
      next(err);
    }
  }

  public async updateAlbum(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = idParamSchema.parse(req.params);
      const body = AlbumUpdateSchema.parse(req.body);
      const album = await albumService.updateAlbum(
        req.auth!.userId,
        req.auth!.deviceId,
        id,
        body,
        req.ip
      );
      res.status(200).json({ data: album });
    } catch (err) {
      next(err);
    }
  }

  public async deleteAlbum(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = idParamSchema.parse(req.params);
      const result = albumService.deleteAlbum(req.auth!.userId, req.auth!.deviceId, id, req.ip);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }

  public async addPhoto(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = idParamSchema.parse(req.params);
      const body = AlbumPhotoActionSchema.parse(req.body);
      const result = albumService.addPhotoToAlbum(req.auth!.userId, id, body.photoId);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }

  public async removePhoto(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id, photoId } = albumPhotoParamsSchema.parse(req.params);
      const result = albumService.removePhotoFromAlbum(req.auth!.userId, id, photoId);
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
}

export const albumController = new AlbumController();
