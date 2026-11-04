import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import path from 'path';
import { fileURLToPath } from 'url';
import envConfig from './config/env.js';
import { logger, morganStream } from './config/logger.js';
import apiRouter from './routes/index.js';
import { errorHandler } from './middlewares/errorHandler.middleware.js';
import { ApiError } from './utils/customError.js';
import { apiLimiter } from './middlewares/rateLimiter.middleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsRootDir = path.resolve(__dirname, '../uploads');

const app = express();

// Trust reverse proxy (for correct IP detection in production/NGINX)
app.set('trust proxy', 1);

// 1. Security Headers
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// 2. CORS configuration
app.use(
  cors({
    origin: true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-company-id', 'X-Company-Id', 'Accept'],
  })
);

// 3. HTTP Request Logger via Morgan & Winston
app.use(
  morgan(envConfig.isProduction ? 'combined' : 'dev', {
    stream: morganStream,
  })
);

// 4. Body Parsers with 10MB limits for high payload documents
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 5. Static File Serving for Uploaded Attachments & PODs
app.use('/uploads', express.static(uploadsRootDir));

// 6. Global API Rate Limiter
app.use('/api/v1', apiLimiter);
app.use('/api', apiLimiter);

// 7. Mount Central API Routes (Supports /api/v1, /api, and direct root endpoints like /auth/login)
app.use('/api/v1', apiRouter);
app.use('/api', apiRouter);

// Root Welcome Route
app.get('/', (req, res) => {
  res.json({
    name: 'Goyam Logistics API Engine',
    version: '1.0.0',
    status: 'ACTIVE',
    documentation: '/api/v1/health',
  });
});

// Direct root route compatibility fallback for API endpoints
app.use('/', apiRouter);

// 8. 404 Route Not Found Handler
app.use((req, res, next) => {
  next(ApiError.notFound(`Route '${req.originalUrl}' does not exist on this server.`));
});

// 9. Centralized Error Handling Middleware
app.use(errorHandler);

export default app;
