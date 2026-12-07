import { ApiError } from '../utils/customError.js';

/**
 * Memory-efficient sliding-window Rate Limiter Middleware
 * Automatically cleans up stale IP records to prevent memory leaks.
 */
export const createRateLimiter = ({
  windowMs = 15 * 60 * 1000, // 15 minutes window
  maxRequests = 100,
  message = 'Too many requests from this IP. Please try again later.',
  skipInDev = false,
} = {}) => {
  // Map storing IP -> { count: number, resetTime: number }
  const clients = new Map();

  // Periodic cleanup interval every 5 minutes
  setInterval(() => {
    const now = Date.now();
    for (const [ip, data] of clients.entries()) {
      if (now > data.resetTime) {
        clients.delete(ip);
      }
    }
  }, 5 * 60 * 1000).unref(); // unref ensures timer does not block Node process exit

  return (req, res, next) => {
    if (skipInDev && process.env.NODE_ENV !== 'production') {
      return next();
    }
    const ip = req.ip || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown-client';
    const now = Date.now();

    let clientData = clients.get(ip);

    if (!clientData || now > clientData.resetTime) {
      // First request or window expired: initialize window
      clientData = {
        count: 1,
        resetTime: now + windowMs,
      };
      clients.set(ip, clientData);
    } else {
      clientData.count += 1;
    }

    const remaining = Math.max(0, maxRequests - clientData.count);
    const retryAfterSec = Math.ceil((clientData.resetTime - now) / 1000);

    // Standard HTTP rate-limit headers
    res.setHeader('RateLimit-Limit', maxRequests);
    res.setHeader('RateLimit-Remaining', remaining);
    res.setHeader('RateLimit-Reset', Math.ceil(clientData.resetTime / 1000));

    if (clientData.count > maxRequests) {
      res.setHeader('Retry-After', retryAfterSec);
      return next(
        new ApiError(429, message, 'TOO_MANY_REQUESTS', [
          { message, retryAfterSeconds: retryAfterSec },
        ])
      );
    }

    next();
  };
};

/**
 * Strict limiter for sensitive authentication endpoints (10 attempts / 15 mins)
 */
export const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: 'Too many authentication attempts. Please try again after 15 minutes.',
});

/**
 * General API traffic limiter (3000 requests / 15 mins for active multi-tab ERP dispatch)
 */
export const apiLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10000,
  skipInDev: true,
  message: 'API rate limit exceeded. Please throttle your requests.',
});

export default {
  createRateLimiter,
  authLimiter,
  apiLimiter,
};
