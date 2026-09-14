import { Request, Response, NextFunction } from 'express';
import { clientIdHeaderSchema } from '../validation/client.schema.js';
import { AppError } from '../utils/errors.js';

declare global {
  namespace Express {
    interface Request {
      clientId?: string;
    }
  }
}

/**
 * Middleware that extracts and strictly validates the anonymous X-Client-ID header.
 */
export function requireClientId(req: Request, _res: Response, next: NextFunction): void {
  const headerValue = req.headers['x-client-id'];

  if (!headerValue || typeof headerValue !== 'string') {
    return next(
      AppError.unauthorized('X-Client-ID header is required for this operation.')
    );
  }

  const result = clientIdHeaderSchema.safeParse(headerValue);
  if (!result.success) {
    return next(
      AppError.unauthorized('X-Client-ID header must be a valid UUIDv4 string.')
    );
  }

  req.clientId = result.data;
  next();
}
