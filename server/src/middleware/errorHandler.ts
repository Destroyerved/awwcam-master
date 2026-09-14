import { Request, Response, NextFunction } from 'express';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { ApiErrorResponse } from '../types/api.js';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response<ApiErrorResponse>,
  _next: NextFunction
): void {
  // 1. Handled AppError
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
    return;
  }

  // 2. Zod Validation Error
  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'INVALID_REQUEST',
        message: 'Request validation failed.',
        details: err.errors.map((e) => ({
          path: e.path.join('.'),
          message: e.message,
        })),
      },
    });
    return;
  }

  // 3. Multer Upload Error
  if (err instanceof MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({
        error: {
          code: 'PHOTO_TOO_LARGE',
          message: `Uploaded file exceeds maximum limit of ${env.MAX_UPLOAD_MB} MB.`,
        },
      });
      return;
    }

    res.status(400).json({
      error: {
        code: 'INVALID_REQUEST',
        message: `Upload error: ${err.message}`,
      },
    });
    return;
  }

  // 4. Unhandled / Internal Error
  logger.error('[ErrorHandler] Unhandled error:', err);

  const message =
    env.NODE_ENV === 'production'
      ? 'An unexpected error occurred.'
      : err instanceof Error
      ? err.message
      : 'Internal server error.';

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message,
    },
  });
}
