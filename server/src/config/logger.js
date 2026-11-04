import winston from 'winston';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import envConfig from './env.js';

// Resolve current directory and ensure logs directory exists
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const logDir = path.resolve(__dirname, '../../logs');

if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

// Custom format to stamp all logs in Indian Standard Time (IST)
const istTimestamp = winston.format((info) => {
  info.timestamp = new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour12: true,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return info;
});

// Human-readable console log format with colors
const consoleFormat = winston.format.combine(
  istTimestamp(),
  winston.format.colorize(),
  winston.format.printf(({ level, message, timestamp, stack }) => {
    return `[${timestamp} IST] ${level}: ${stack || message}`;
  })
);

// Structured JSON format for file transports
const fileFormat = winston.format.combine(
  istTimestamp(),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

/**
 * Production Winston Logger instance
 */
export const logger = winston.createLogger({
  level: envConfig.logging.level || 'info',
  transports: [
    // Standard terminal console transport
    new winston.transports.Console({
      format: consoleFormat,
    }),
    // Error only file transport
    new winston.transports.File({
      filename: path.join(logDir, 'error.log'),
      level: 'error',
      format: fileFormat,
      maxsize: 5 * 1024 * 1024, // 5MB rotation
      maxFiles: 5,
    }),
    // Combined activities file transport
    new winston.transports.File({
      filename: path.join(logDir, 'combined.log'),
      format: fileFormat,
      maxsize: 10 * 1024 * 1024, // 10MB rotation
      maxFiles: 5,
    }),
  ],
});

/**
 * Stream adapter for Express HTTP request logging with Morgan
 */
export const morganStream = {
  write: (message) => {
    logger.http ? logger.http(message.trim()) : logger.info(message.trim());
  },
};

export default logger;
