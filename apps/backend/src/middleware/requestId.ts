import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'node:crypto';
import type { AuthContext } from '../types/auth.js';

declare module 'express-serve-static-core' {
  interface Request {
    id: string;
    startTime?: number;
    auth?: AuthContext;
  }
}

/**
 * Middleware that assigns a unique request ID to every incoming HTTP request.
 * If a valid X-Request-ID header is provided by the client, it is reused (sanitized);
 * otherwise a new UUIDv4 is generated.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.headers['x-request-id'];

  let requestId: string;
  if (typeof incomingId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(incomingId.trim())) {
    requestId = incomingId.trim();
  } else {
    requestId = randomUUID();
  }

  req.id = requestId;
  req.startTime = Date.now();
  res.setHeader('X-Request-ID', requestId);

  next();
}
