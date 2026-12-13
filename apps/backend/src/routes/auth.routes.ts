import { Router } from 'express';
import { authController } from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { authRateLimiter, defaultRateLimiter } from '../middleware/rateLimit.js';
import { noCachePrivate } from '../middleware/cachePolicy.js';

export const authRouter = Router();

authRouter.post('/register', authRateLimiter, noCachePrivate, (req, res, next) =>
  authController.register(req, res, next)
);
authRouter.post('/login', authRateLimiter, noCachePrivate, (req, res, next) =>
  authController.login(req, res, next)
);
authRouter.post('/refresh', authRateLimiter, noCachePrivate, (req, res, next) =>
  authController.refresh(req, res, next)
);
authRouter.post('/logout', requireAuth, defaultRateLimiter, noCachePrivate, (req, res, next) =>
  authController.logout(req, res, next)
);
authRouter.get('/me', requireAuth, defaultRateLimiter, noCachePrivate, (req, res, next) =>
  authController.me(req, res, next)
);
