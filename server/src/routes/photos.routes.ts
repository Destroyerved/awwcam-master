import { Router } from 'express';
import multer from 'multer';
import { photoController } from '../controllers/photo.controller.js';
import { requireClientId } from '../middleware/auth.js';
import { defaultRateLimiter } from '../middleware/rateLimit.js';
import { env } from '../config/env.js';

export const photosRouter = Router();

// Configure Multer for in-memory buffer processing
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_UPLOAD_MB * 1024 * 1024,
  },
});

// All photo endpoints require anonymous client identity
photosRouter.use(requireClientId);

// 1. Upload photo (rate limited)
photosRouter.post(
  '/',
  defaultRateLimiter,
  upload.fields([
    { name: 'image', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 },
  ]),
  (req, res, next) => photoController.createPhoto(req, res, next)
);

// 2. List photos (paginated)
photosRouter.get('/', (req, res, next) => photoController.listPhotos(req, res, next));

// 3. Client Quota Stats
photosRouter.get('/stats', (req, res, next) => photoController.getClientStats(req, res, next));

// 4. Sync manifest reconciliation
photosRouter.post('/sync', (req, res, next) => photoController.syncManifest(req, res, next));

// 5. Photo metadata by ID
photosRouter.get('/:id', (req, res, next) => photoController.getPhoto(req, res, next));

// 6. Photo full image binary stream
photosRouter.get('/:id/image', (req, res, next) => photoController.getPhotoImage(req, res, next));

// 7. Photo thumbnail binary stream
photosRouter.get('/:id/thumbnail', (req, res, next) => photoController.getPhotoThumbnail(req, res, next));

// 8. Delete photo (rate limited)
photosRouter.delete('/:id', defaultRateLimiter, (req, res, next) =>
  photoController.deletePhoto(req, res, next)
);
