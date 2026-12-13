import express, { Express } from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { healthRouter } from './routes/health.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { deviceRouter } from './routes/device.routes.js';
import { photosRouter } from './routes/photos.routes.js';
import { uploadRouter } from './routes/upload.routes.js';
import { albumRouter } from './routes/album.routes.js';
import { filmProfileRouter } from './routes/filmProfile.routes.js';
import { settingsRouter } from './routes/settings.routes.js';
import { syncRouter } from './routes/sync.routes.js';
import { storageRouter } from './routes/storage.routes.js';
import { auditRouter } from './routes/audit.routes.js';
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
        if (!origin) return callback(null, true);

        if (env.NODE_ENV === 'production') {
          if (allowedOrigins.includes(origin)) {
            return callback(null, true);
          }
          return callback(
            new AppError('FORBIDDEN', `CORS origin '${origin}' is not permitted in production.`, 403)
          );
        }

        if (
          allowedOrigins.includes(origin) ||
          allowedOrigins.includes('*') ||
          origin.startsWith('http://localhost:') ||
          origin.startsWith('http://127.0.0.1:')
        ) {
          return callback(null, true);
        }
        return callback(new AppError('FORBIDDEN', `CORS origin '${origin}' is not permitted.`, 403));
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
  app.use('/api/auth', authRouter);
  app.use('/api/devices', deviceRouter);
  app.use('/api/photos', photosRouter);
  app.use('/api/uploads', uploadRouter);
  app.use('/api/albums', albumRouter);
  app.use('/api/film-profiles', filmProfileRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/sync', syncRouter);
  app.use('/api/storage', storageRouter);
  app.use('/api/audit', auditRouter);

  // 8. 404 Catch-All
  app.use((_req, _res, next) => {
    next(new AppError('INVALID_REQUEST', 'API endpoint not found', 404));
  });

  // 9. Centralized Error Handler
  app.use(errorHandler);

  return app;
}
