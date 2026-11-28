import dotenv from 'dotenv';

// Load environment variables from .env file
dotenv.config();

// Critical variables required for application boot
const requiredEnvVars = ['MONGO_URI', 'JWT_SECRET'];

for (const envVar of requiredEnvVars) {
  if (!process.env[envVar]) {
    throw new Error(`[CONFIG ERROR] Missing required environment variable: ${envVar}`);
  }
}

/**
 * Validated and centralized application configuration
 */
export const envConfig = {
  port: parseInt(process.env.PORT || '5000', 10),
  env: process.env.NODE_ENV || 'development',
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: (process.env.NODE_ENV || 'development') === 'production',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  mongoUri: process.env.MONGO_URI,
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
  retention: {
    defaultDays: parseInt(process.env.RETENTION_DAYS_DEFAULT || '30', 10),
    minDays: parseInt(process.env.RETENTION_DAYS_MIN || '30', 10),
    maxDays: parseInt(process.env.RETENTION_DAYS_MAX || '60', 10),
  },
  prefixes: {
    booking: process.env.BOOKING_PREFIX || 'BK',
    lr: process.env.LR_PREFIX || 'LR',
  },
  upload: {
    dir: process.env.UPLOAD_DIR || 'uploads',
    maxSizeMb: parseInt(process.env.MAX_FILE_SIZE_MB || '10', 10),
  },
  logging: {
    level: process.env.LOG_LEVEL || 'info',
  },
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',
};

export default envConfig;
