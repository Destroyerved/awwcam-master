import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

interface RateLimitRecord {
  timestamps: number[];
}

export function createRateLimiter(options?: {
  windowMs?: number;
  maxRequests?: number;
  name?: string;
}) {
  const windowMs = options?.windowMs ?? env.RATE_LIMIT_WINDOW_MS;
  const maxRequests = options?.maxRequests ?? env.RATE_LIMIT_MAX_REQUESTS;
  const tracker = new Map<string, RateLimitRecord>();

  // Periodically clean up stale records every 2 minutes
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, record] of tracker.entries()) {
      record.timestamps = record.timestamps.filter((ts) => now - ts < windowMs);
      if (record.timestamps.length === 0) {
        tracker.delete(key);
      }
    }
  }, 2 * 60 * 1000);

  cleanupTimer.unref();

  return function rateLimiter(req: Request, res: Response, next: NextFunction): void {
    const rateKey = req.auth?.userId || req.ip || 'anonymous';
    const now = Date.now();

    let record = tracker.get(rateKey);
    if (!record) {
      record = { timestamps: [] };
      tracker.set(rateKey, record);
    }

    record.timestamps = record.timestamps.filter((ts) => now - ts < windowMs);

    if (record.timestamps.length >= maxRequests) {
      const oldestTs = record.timestamps[0] || now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldestTs + windowMs - now) / 1000));

      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('X-RateLimit-Reset', String(Math.ceil((oldestTs + windowMs) / 1000)));

      return next(
        AppError.rateLimited(
          `Rate limit exceeded${options?.name ? ` for ${options.name}` : ''}. Maximum ${maxRequests} requests per ${Math.round(
            windowMs / 1000
          )}s allowed. Please try again in ${retryAfterSeconds} seconds.`
        )
      );
    }

    record.timestamps.push(now);

    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - record.timestamps.length)));

    next();
  };
}

export const defaultRateLimiter = createRateLimiter({
  maxRequests: env.RATE_LIMIT_MAX_REQUESTS,
  name: 'general API',
});

export const authRateLimiter = createRateLimiter({
  maxRequests: env.RATE_LIMIT_AUTH_PER_MIN,
  name: 'authentication',
});

export const uploadRateLimiter = createRateLimiter({
  maxRequests: env.RATE_LIMIT_UPLOADS_PER_MIN,
  name: 'photo upload',
});

export const deleteRateLimiter = createRateLimiter({
  maxRequests: env.RATE_LIMIT_DELETES_PER_MIN,
  name: 'photo delete',
});

export const listRateLimiter = createRateLimiter({
  maxRequests: env.RATE_LIMIT_LIST_PER_MIN,
  name: 'photo listing',
});
