import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { timingSafeEqual } from 'node:crypto';

/**
 * Middleware that protects internal administrative and maintenance endpoints.
 * Requires a valid X-Admin-Key header matching the configured ADMIN_API_KEY environment variable.
 */
export function requireAdminKey(req: Request, _res: Response, next: NextFunction): void {
  const configuredKey = env.ADMIN_API_KEY;

  // If no admin key is configured on the server, reject access to prevent unauthorized use
  if (!configuredKey || configuredKey.trim().length === 0) {
    return next(
      AppError.forbidden('Maintenance endpoints are disabled because ADMIN_API_KEY is not configured.')
    );
  }

  const incomingKey = req.headers['x-admin-key'];
  if (!incomingKey || typeof incomingKey !== 'string') {
    return next(AppError.unauthorized('X-Admin-Key header is required for maintenance operations.'));
  }

  // Constant-time string comparison to prevent timing attacks
  const incomingBuf = Buffer.from(incomingKey);
  const configuredBuf = Buffer.from(configuredKey);

  if (incomingBuf.length !== configuredBuf.length || !timingSafeEqual(incomingBuf, configuredBuf)) {
    return next(AppError.unauthorized('Invalid X-Admin-Key provided.'));
  }

  next();
}
