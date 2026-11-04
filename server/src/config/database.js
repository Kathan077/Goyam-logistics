import mongoose from 'mongoose';
import envConfig from './env.js';
import logger from './logger.js';

/**
 * Robust MongoDB connection manager with pooling and lifecycle listeners
 */
export const connectDatabase = async () => {
  try {
    const conn = await mongoose.connect(envConfig.mongoUri, {
      maxPoolSize: 20,              // High concurrency pool for multi-user booking & LR operations
      minPoolSize: 5,               // Retain warm connections
      serverSelectionTimeoutMS: 10000, // 10s timeout if cluster is unreachable
      socketTimeoutMS: 45000,       // 45s socket inactivity timeout
    });

    logger.info(`[DATABASE] MongoDB Connected: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (error) {
    logger.error(`[DATABASE] MongoDB Connection Failed: ${error.message}`);
    throw error;
  }
};

// Lifecycle Event Listeners
mongoose.connection.on('connected', () => {
  logger.info('[DATABASE] MongoDB connection status: CONNECTED');
});

mongoose.connection.on('disconnected', () => {
  logger.warn('[DATABASE] MongoDB connection status: DISCONNECTED');
});

mongoose.connection.on('reconnected', () => {
  logger.info('[DATABASE] MongoDB connection status: RECONNECTED');
});

mongoose.connection.on('error', (err) => {
  logger.error(`[DATABASE] MongoDB Connection Error: ${err.message}`);
});

/**
 * Graceful termination handler
 */
export const disconnectDatabase = async () => {
  try {
    await mongoose.disconnect();
    logger.info('[DATABASE] MongoDB Disconnected Gracefully.');
  } catch (error) {
    logger.error(`[DATABASE] Error disconnecting MongoDB: ${error.message}`);
  }
};

export default connectDatabase;
