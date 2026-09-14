import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

/**
 * Request timeout middleware to prevent hanging connections from occupying server resources.
 */
export function requestTimeoutMiddleware(timeoutMs = env.REQUEST_TIMEOUT_MS) {
  return function (_req: Request, res: Response, next: NextFunction): void {
    const timer = setTimeout(() => {
      if (!res.headersSent) {
        next(new AppError('INTERNAL_ERROR', 'Request timed out waiting for server processing.', 504));
      }
    }, timeoutMs);

    // Clear timeout on request finish or close
    res.on('finish', () => clearTimeout(timer));
    res.on('close', () => clearTimeout(timer));

    next();
  };
}
