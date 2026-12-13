import { Request, Response, NextFunction } from 'express';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { ApiErrorResponse } from '../types/api.js';

/**
 * Sanitizes messages in production to prevent leaking internal directory structures or SQL strings.
 */
function sanitizeMessageForClient(message: string): string {
  if (env.NODE_ENV !== 'production') {
    return message;
  }
  // If message looks like a stack trace, database syntax, or absolute file path, return a generic message
  if (
    message.includes('SELECT ') ||
    message.includes('INSERT ') ||
    message.includes('PRAGMA') ||
    message.includes(':\\') ||
    message.includes('/var/') ||
    message.includes('node_modules') ||
    message.includes('at ')
  ) {
    return 'A server error occurred while processing your request.';
  }
  return message;
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response<ApiErrorResponse>,
  _next: NextFunction
): void {
  const requestId = req.id;

  // 1. Handled AppError
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error(`AppError [${err.code}]: ${err.message}`, {
        requestId,
        code: err.code,
        statusCode: err.statusCode,
        details: err.details,
      });
    }

    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: sanitizeMessageForClient(err.message),
        details: env.NODE_ENV === 'production' ? undefined : err.details,
        requestId,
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
        requestId,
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
          requestId,
        },
      });
      return;
    }

    res.status(400).json({
      error: {
        code: 'INVALID_REQUEST',
        message: `Upload error: ${err.message}`,
        requestId,
      },
    });
    return;
  }

  // 4. Unhandled / Internal Error
  logger.error('[ErrorHandler] Unhandled internal error', {
    requestId,
    error: err instanceof Error ? err.stack || err.message : String(err),
  });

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
      requestId,
    },
  });
}
