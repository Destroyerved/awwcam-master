import { Router } from 'express';
import { albumController } from '../controllers/album.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { defaultRateLimiter } from '../middleware/rateLimit.js';
import { noCachePrivate } from '../middleware/cachePolicy.js';

export const albumRouter = Router();

albumRouter.use(requireAuth, defaultRateLimiter, noCachePrivate);

albumRouter.get('/', (req, res, next) => albumController.listAlbums(req, res, next));
albumRouter.post('/', (req, res, next) => albumController.createAlbum(req, res, next));
albumRouter.patch('/:id', (req, res, next) => albumController.updateAlbum(req, res, next));
albumRouter.delete('/:id', (req, res, next) => albumController.deleteAlbum(req, res, next));
albumRouter.post('/:id/photos', (req, res, next) => albumController.addPhoto(req, res, next));
albumRouter.delete('/:id/photos/:photoId', (req, res, next) =>
  albumController.removePhoto(req, res, next)
);
