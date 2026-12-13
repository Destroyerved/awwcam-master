import { Router } from 'express';
import { filmProfileController } from '../controllers/filmProfile.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { defaultRateLimiter } from '../middleware/rateLimit.js';
import { noCachePrivate } from '../middleware/cachePolicy.js';

export const filmProfileRouter = Router();

filmProfileRouter.use(requireAuth, defaultRateLimiter, noCachePrivate);

filmProfileRouter.get('/', (req, res, next) => filmProfileController.listProfiles(req, res, next));
filmProfileRouter.post('/', (req, res, next) => filmProfileController.createProfile(req, res, next));
filmProfileRouter.patch('/:id', (req, res, next) =>
  filmProfileController.updateProfile(req, res, next)
);
filmProfileRouter.delete('/:id', (req, res, next) =>
  filmProfileController.deleteProfile(req, res, next)
);
