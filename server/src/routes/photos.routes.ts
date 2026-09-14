import { Router } from 'express';
import multer from 'multer';
import { photoController } from '../controllers/photo.controller.js';
import { requireClientId } from '../middleware/auth.js';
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

// Configure Multer for in-memory buffer processing with strict size and field limits
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_UPLOAD_MB * 1024 * 1024,
    files: 3,
    fields: 20,
  },
  fileFilter: (_req, file, cb) => {
    // Early MIME pre-filter (actual bytes verified in imageValidator)
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream'];
    if (allowed.includes(file.mimetype) || file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(AppError.invalidImage(`Unsupported upload MIME type: ${file.mimetype}`));
    }
  },
});

// All photo endpoints require anonymous client identity
photosRouter.use(requireClientId);

// 1. Upload photo (strict upload rate limit, no-cache metadata response)
photosRouter.post(
  '/',
  uploadRateLimiter,
  noCachePrivate,
  upload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'image', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 },
  ]),
  (req, res, next) => photoController.createPhoto(req, res, next)
);

// 2. List photos (paginated: ?page=1&limit=20, list rate limit, no-cache metadata response)
photosRouter.get('/', listRateLimiter, noCachePrivate, (req, res, next) =>
  photoController.listPhotos(req, res, next)
);

// 3. Client Quota Stats
photosRouter.get('/stats', defaultRateLimiter, noCachePrivate, (req, res, next) =>
  photoController.getClientStats(req, res, next)
);

// 4. Sync manifest reconciliation
photosRouter.post('/sync', defaultRateLimiter, noCachePrivate, (req, res, next) =>
  photoController.syncManifest(req, res, next)
);

// 5. Maintenance routes (Protected with X-Admin-Key)
photosRouter.get('/maintenance/audit', requireAdminKey, noCachePrivate, (req, res, next) =>
  photoController.auditOrphans(req, res, next)
);
photosRouter.post('/maintenance/cleanup', requireAdminKey, noCachePrivate, (req, res, next) =>
  photoController.cleanupOrphans(req, res, next)
);

// 6. Photo metadata by ID
photosRouter.get('/:id', defaultRateLimiter, noCachePrivate, (req, res, next) =>
  photoController.getPhoto(req, res, next)
);

// 7. Photo binary streams: supports /:id/file and /:id/image (Cacheable private)
photosRouter.get('/:id/file', defaultRateLimiter, cacheablePrivatePhoto, (req, res, next) =>
  photoController.getPhotoImage(req, res, next)
);
photosRouter.get('/:id/image', defaultRateLimiter, cacheablePrivatePhoto, (req, res, next) =>
  photoController.getPhotoImage(req, res, next)
);

// 8. Photo thumbnail binary stream (Cacheable private)
photosRouter.get('/:id/thumbnail', defaultRateLimiter, cacheablePrivatePhoto, (req, res, next) =>
  photoController.getPhotoThumbnail(req, res, next)
);

// 9. Delete photo (strict delete rate limit)
photosRouter.delete('/:id', deleteRateLimiter, noCachePrivate, (req, res, next) =>
  photoController.deletePhoto(req, res, next)
);
