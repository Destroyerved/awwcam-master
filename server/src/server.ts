import { createApp } from './app.js';
import { env } from './config/env.js';
import { initDatabase, closeDatabase } from './repositories/db.js';
import { logger } from './utils/logger.js';

export async function startServer() {
  // 1. Initialize Database
  initDatabase(env.DATABASE_URL);

  // 2. Instantiate Express App
  const app = createApp();

  // 3. Start HTTP Listener
  const server = app.listen(env.PORT, () => {
    logger.info(`🚀 Awwcam Backend Server running on http://localhost:${env.PORT} [${env.NODE_ENV}]`);
  });

  // 4. Graceful Shutdown Handlers
  const shutdown = () => {
    logger.info('[Server] Received termination signal, shutting down gracefully...');
    server.close(() => {
      closeDatabase();
      logger.info('[Server] Closed all connections and database. Exiting.');
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  return { app, server };
}

// Automatically start if executed directly
if (process.argv[1]?.endsWith('server.ts') || process.argv[1]?.endsWith('server.js')) {
  startServer().catch((err) => {
    logger.error('Failed to start server:', err);
    process.exit(1);
  });
}
