import http from 'http';
import app from './app.js';
import envConfig from './config/env.js';
import { connectDatabase } from './config/database.js';
import { logger } from './config/logger.js';
import { startScheduler, stopScheduler } from './jobs/scheduler.js';

let server;

/**
 * Bootstraps database connection, cron scheduler, and HTTP server
 */
const startServer = async () => {
  try {
    logger.info('🚀 [SYSTEM] Initializing Goyam Logistics Server...');

    // 1. Connect to MongoDB Atlas
    await connectDatabase();

    // 2. Start Background Cron Scheduler
    startScheduler();

    // 3. Create and start HTTP Server
    server = http.createServer(app);
    const PORT = envConfig.port || 5000;

    server.listen(PORT, () => {
      logger.info(`✨ [SERVER READY] Goyam Logistics Backend running on http://localhost:${PORT}`);
      logger.info(`🌐 [ENVIRONMENT] Mode: ${(envConfig.env || envConfig.nodeEnv || 'development').toUpperCase()} | Timezone: IST`);
      logger.info(`📡 [API ROOT] Base URL: http://localhost:${PORT}/api/v1`);
    });
  } catch (error) {
    logger.error(`💥 [BOOTSTRAP FAILURE] Could not start server: ${error.message}`, { error });
    process.exit(1);
  }
};

/**
 * Graceful termination handler
 */
const gracefulShutdown = (signal) => {
  logger.warn(`🛑 [SHUTDOWN] Received ${signal}. Starting graceful shutdown...`);

  // Stop cron background jobs
  stopScheduler();

  if (server) {
    server.close(() => {
      logger.info('🔌 [HTTP SERVER CLOSED] Remaining active HTTP connections terminated.');
      import('mongoose').then(({ default: mongoose }) => {
        mongoose.connection.close(false).then(() => {
          logger.info('📦 [DATABASE DISCONNECTED] MongoDB connection closed.');
          process.exit(0);
        });
      });
    });

    // Force exit if not cleanly shut down within 10 seconds
    setTimeout(() => {
      logger.error('⚠️ [FORCED SHUTDOWN] Could not close connections in time, forcing process exit.');
      process.exit(1);
    }, 10000).unref();
  } else {
    process.exit(0);
  }
};

// Process exception handlers
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  logger.error(`💥 [UNHANDLED REJECTION] Reason: ${reason?.message || reason}`);
});

process.on('uncaughtException', (error) => {
  logger.error(`💥 [UNCAUGHT EXCEPTION] ${error.message}`, { error });
  process.exit(1);
});

// Boot server
startServer();

export default server;
