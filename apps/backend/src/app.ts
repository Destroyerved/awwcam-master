import express, { Express } from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { healthRouter } from './routes/health.routes.js';
import { photosRouter } from './routes/photos.routes.js';
import { storageRouter } from './routes/storage.routes.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { requestLogger } from './middleware/requestLogger.js';
import { securityHeadersMiddleware } from './middleware/securityHeaders.js';
import { requestTimeoutMiddleware } from './middleware/timeout.js';
import { errorHandler } from './middleware/errorHandler.js';
import { AppError } from './utils/errors.js';

export function createApp(): Express {
  const app = express();

  // 1. Request ID Tracking (attached first to correlate all logs & responses)
  app.use(requestIdMiddleware);

  // 2. Structured Request Logger
  app.use(requestLogger);

  // 3. HTTP Security Headers
  app.use(securityHeadersMiddleware);

  // 4. Strict CORS configuration
  const allowedOrigins = env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean);
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow requests with no origin (e.g. mobile apps, curl, server-to-server, tests)
        if (!origin) return callback(null, true);

        if (env.NODE_ENV === 'production') {
          // Strict origin matching in production (no wildcard allow-all)
          if (allowedOrigins.includes(origin)) {
            return callback(null, true);
          }
          return callback(new AppError('FORBIDDEN', `CORS origin '${origin}' is not permitted in production.`, 403));
        } else {
          // Development / Test: allow configured origins or localhost
          if (
            allowedOrigins.includes(origin) ||
            allowedOrigins.includes('*') ||
            origin.startsWith('http://localhost:') ||
            origin.startsWith('http://127.0.0.1:')
          ) {
            return callback(null, true);
          }
          return callback(new AppError('FORBIDDEN', `CORS origin '${origin}' is not permitted.`, 403));
        }
      },
      credentials: true,
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-Client-ID',
        'X-Request-ID',
        'X-Admin-Key',
        'Idempotency-Key',
        'X-Upload-ID',
      ],
      exposedHeaders: [
        'X-Request-ID',
        'Retry-After',
        'X-RateLimit-Limit',
        'X-RateLimit-Remaining',
        'X-RateLimit-Reset',
      ],
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    })
  );

  // 5. Request Timeouts (prevents hanging requests)
  app.use(requestTimeoutMiddleware(env.REQUEST_TIMEOUT_MS));

  // 6. Body parsers with payload bounds
  app.use(express.json({ limit: `${env.MAX_UPLOAD_MB + 5}mb` }));
  app.use(express.urlencoded({ extended: true, limit: `${env.MAX_UPLOAD_MB + 5}mb` }));

  // 7. Mount Routes
  app.use('/api', healthRouter);
  app.use('/api/photos', photosRouter);
  app.use('/api/storage', storageRouter);

  // 8. 404 Catch-All
  app.use((_req, _res, next) => {
    next(new AppError('INVALID_REQUEST', 'API endpoint not found', 404));
  });

  // 9. Centralized Error Handler (with production error sanitization and requestId correlation)
  app.use(errorHandler);

  return app;
}
