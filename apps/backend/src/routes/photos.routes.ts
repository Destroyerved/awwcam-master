import { Router } from 'express';
import multer from 'multer';
import { photoController } from '../controllers/photo.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requireAdminKey } from '../middleware/adminAuth.js';
import {
  uploadRateLimiter,
  deleteRateLimiter,
  listRateLimiter,
  defaultRateLimiter,
} from '../middleware/rateLimit.js';
import { noCachePrivate, cacheablePrivatePhoto } from '../middleware/cachePolicy.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export const photosRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_UPLOAD_MB * 1024 * 1024,
    files: 5,
    fields: 30,
  },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream'];
    if (allowed.includes(file.mimetype) || file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(AppError.invalidImage(`Unsupported upload MIME type: ${file.mimetype}`));
    }
  },
});

// Maintenance routes (Protected strictly with X-Admin-Key)
photosRouter.get('/maintenance/audit', requireAdminKey, noCachePrivate, (req, res, next) =>
  photoController.auditOrphans(req, res, next)
);
photosRouter.post('/maintenance/cleanup', requireAdminKey, noCachePrivate, (req, res, next) =>
  photoController.cleanupOrphans(req, res, next)
);

// All user photo endpoints require verified Bearer JWT authentication
photosRouter.use(requireAuth);

// 1. Upload photo (idempotent multipart: original + processed/file/image + thumbnail)
photosRouter.post(
  '/',
  uploadRateLimiter,
  noCachePrivate,
  upload.fields([
    { name: 'original', maxCount: 1 },
    { name: 'processed', maxCount: 1 },
    { name: 'file', maxCount: 1 },
    { name: 'image', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 },
  ]),
  (req, res, next) => photoController.createPhoto(req, res, next)
);

// 2. List photos (paginated + filtered)
photosRouter.get('/', listRateLimiter, noCachePrivate, (req, res, next) =>
  photoController.listPhotos(req, res, next)
);

// 3. Quota Stats alias
photosRouter.get('/stats', defaultRateLimiter, noCachePrivate, (req, res, next) =>
  photoController.getClientStats(req, res, next)
);

// 4. Legacy sync manifest reconciliation (authenticated)
photosRouter.post('/sync', defaultRateLimiter, noCachePrivate, (req, res, next) =>
  photoController.syncManifest(req, res, next)
);

// 5. Photo metadata by ID
photosRouter.get('/:id', defaultRateLimiter, noCachePrivate, (req, res, next) =>
  photoController.getPhoto(req, res, next)
);

// 6. Optimistic concurrency photo update (baseVersion -> 409 CONFLICT with serverRecord)
photosRouter.patch('/:id', defaultRateLimiter, noCachePrivate, (req, res, next) =>
  photoController.updatePhoto(req, res, next)
);

// 7. Photo binary streams: processed (/file, /image), original (/original), thumbnail (/thumbnail)
photosRouter.get('/:id/file', defaultRateLimiter, cacheablePrivatePhoto, (req, res, next) =>
  photoController.getPhotoImage(req, res, next)
);
photosRouter.get('/:id/image', defaultRateLimiter, cacheablePrivatePhoto, (req, res, next) =>
  photoController.getPhotoImage(req, res, next)
);
photosRouter.get('/:id/original', defaultRateLimiter, cacheablePrivatePhoto, (req, res, next) =>
  photoController.getPhotoOriginal(req, res, next)
);
photosRouter.get('/:id/thumbnail', defaultRateLimiter, cacheablePrivatePhoto, (req, res, next) =>
  photoController.getPhotoThumbnail(req, res, next)
);

// 8. Soft-delete photo + cleanup storage
photosRouter.delete('/:id', deleteRateLimiter, noCachePrivate, (req, res, next) =>
  photoController.deletePhoto(req, res, next)
);
