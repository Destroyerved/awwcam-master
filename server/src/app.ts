import express, { Express } from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { healthRouter } from './routes/health.routes.js';
import { photosRouter } from './routes/photos.routes.js';
import { storageRouter } from './routes/storage.routes.js';
import { errorHandler } from './middleware/errorHandler.js';
import { AppError } from './utils/errors.js';

export function createApp(): Express {
  const app = express();

  // 1. CORS configuration
  const allowedOrigins = env.CORS_ORIGIN.split(',').map((s) => s.trim());
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow requests with no origin (e.g. mobile apps, curl, tests)
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
          return callback(null, true);
        }
        return callback(new Error(`CORS policy does not allow access from ${origin}`));
      },
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Client-ID'],
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    })
  );

  // 2. Body parsers
  app.use(express.json({ limit: `${env.MAX_UPLOAD_MB + 5}mb` }));
  app.use(express.urlencoded({ extended: true, limit: `${env.MAX_UPLOAD_MB + 5}mb` }));

  // 3. Mount Routes
  app.use('/api', healthRouter);
  app.use('/api/photos', photosRouter);
  app.use('/api/storage', storageRouter);

  // 4. 404 Catch-All
  app.use((_req, _res, next) => {
    next(new AppError('INVALID_REQUEST', 'API endpoint not found', 404));
  });

  // 5. Centralized Error Handler
  app.use(errorHandler);

  return app;
}
