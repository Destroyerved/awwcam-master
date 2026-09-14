import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

interface RateLimitRecord {
  timestamps: number[];
}

export function createRateLimiter(options?: { windowMs?: number; maxRequests?: number }) {
  const windowMs = options?.windowMs ?? env.RATE_LIMIT_WINDOW_MS;
  const maxRequests = options?.maxRequests ?? env.RATE_LIMIT_MAX_REQUESTS;
  const tracker = new Map<string, RateLimitRecord>();

  // Periodically clean up stale records every 5 minutes
  setInterval(() => {
    const now = Date.now();
    for (const [key, record] of tracker.entries()) {
      record.timestamps = record.timestamps.filter((ts) => now - ts < windowMs);
      if (record.timestamps.length === 0) {
        tracker.delete(key);
      }
    }
  }, 5 * 60 * 1000).unref();

  return function rateLimiter(req: Request, _res: Response, next: NextFunction): void {
    const clientKey = req.clientId || req.ip || 'anonymous';
    const now = Date.now();

    let record = tracker.get(clientKey);
    if (!record) {
      record = { timestamps: [] };
      tracker.set(clientKey, record);
    }

    // Filter out timestamps outside window
    record.timestamps = record.timestamps.filter((ts) => now - ts < windowMs);

    if (record.timestamps.length >= maxRequests) {
      return next(
        AppError.rateLimited(`Rate limit exceeded. Maximum ${maxRequests} requests per minute allowed.`)
      );
    }

    record.timestamps.push(now);
    next();
  };
}

export const defaultRateLimiter = createRateLimiter();
