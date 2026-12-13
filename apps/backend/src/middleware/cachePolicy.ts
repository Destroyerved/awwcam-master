import { Request, Response, NextFunction } from 'express';

/**
 * Middleware for private API metadata and JSON endpoints:
 * Prevents intermediate caches, CDNs, or browsers from storing private metadata.
 */
export function noCachePrivate(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
}

/**
 * Middleware for binary photo and thumbnail streaming endpoints:
 * Allows client browser private cache for performance while prohibiting shared/public proxy caching.
 */
export function cacheablePrivatePhoto(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'private, max-age=86400, immutable');
  next();
}
