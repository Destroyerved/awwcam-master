import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger.js';

/**
 * Middleware that logs completed HTTP requests with structured metadata,
 * measuring execution duration and capturing status code.
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = req.startTime ?? Date.now();

  res.on('finish', () => {
    const durationMs = Date.now() - start;
    const isError = res.statusCode >= 400;

    const logData = {
      requestId: req.id,
      method: req.method,
      route: req.originalUrl || req.url,
      status: res.statusCode,
      durationMs,
      userId: req.auth?.userId,
      deviceId: req.auth?.deviceId,
      ip: req.ip,
    };

    if (isError) {
      if (res.statusCode >= 500) {
        logger.error(`HTTP request completed with error ${res.statusCode}`, logData);
      } else {
        logger.warn(`HTTP request rejected with client error ${res.statusCode}`, logData);
      }
    } else {
      logger.info(`HTTP request completed`, logData);
    }
  });

  next();
}
