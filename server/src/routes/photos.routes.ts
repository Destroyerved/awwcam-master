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

// 1. Upload photo (rate limited) - accepts 'file' or 'image' field + optional 'thumbnail'
photosRouter.post(
  '/',
  defaultRateLimiter,
  upload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'image', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 },
  ]),
  (req, res, next) => photoController.createPhoto(req, res, next)
);

// 2. List photos (paginated: ?page=1&limit=20)
photosRouter.get('/', (req, res, next) => photoController.listPhotos(req, res, next));

// 3. Client Quota Stats
photosRouter.get('/stats', (req, res, next) => photoController.getClientStats(req, res, next));

// 4. Sync manifest reconciliation
photosRouter.post('/sync', (req, res, next) => photoController.syncManifest(req, res, next));

// 5. Maintenance routes
photosRouter.get('/maintenance/audit', (req, res, next) => photoController.auditOrphans(req, res, next));
photosRouter.post('/maintenance/cleanup', (req, res, next) => photoController.cleanupOrphans(req, res, next));

// 6. Photo metadata by ID
photosRouter.get('/:id', (req, res, next) => photoController.getPhoto(req, res, next));

// 7. Photo binary streams: supports /:id/file and /:id/image
photosRouter.get('/:id/file', (req, res, next) => photoController.getPhotoImage(req, res, next));
photosRouter.get('/:id/image', (req, res, next) => photoController.getPhotoImage(req, res, next));

// 8. Photo thumbnail binary stream
photosRouter.get('/:id/thumbnail', (req, res, next) => photoController.getPhotoThumbnail(req, res, next));

// 9. Delete photo (rate limited)
photosRouter.delete('/:id', defaultRateLimiter, (req, res, next) =>
  photoController.deletePhoto(req, res, next)
);
