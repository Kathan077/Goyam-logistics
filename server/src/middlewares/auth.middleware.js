import jwt from 'jsonwebtoken';
import envConfig from '../config/env.js';
import { User } from '../models/User.model.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

/**
 * Mandatory Authentication Middleware
 * Validates Bearer JWT tokens and attaches authenticated user entity to req.user.
 */
export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw ApiError.unauthorized(
        'Authentication required. Please provide a valid Bearer token.',
        ERROR_CODES.UNAUTHORIZED
      );
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      throw ApiError.unauthorized('Authentication token missing.', ERROR_CODES.UNAUTHORIZED);
    }

    let decoded;
    try {
      decoded = jwt.verify(token, envConfig.jwt.secret);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        throw ApiError.unauthorized('Session expired. Please log in again.', ERROR_CODES.TOKEN_EXPIRED);
      }
      throw ApiError.unauthorized('Invalid authentication token.', ERROR_CODES.UNAUTHORIZED);
    }

    const user = await User.findById(decoded.id);

    if (!user) {
      throw ApiError.unauthorized(
        'User associated with this token no longer exists.',
        ERROR_CODES.USER_NOT_FOUND
      );
    }

    if (!user.isActive) {
      throw ApiError.forbidden(
        'Your account has been deactivated. Please contact an Admin.',
        ERROR_CODES.USER_INACTIVE
      );
    }

    // Attach user to Express request context
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Optional Authentication Middleware
 * If token is present, validates and attaches req.user; otherwise proceeds anonymously without error.
 */
export const optionalAuthenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      if (token) {
        try {
          const decoded = jwt.verify(token, envConfig.jwt.secret);
          const user = await User.findById(decoded.id);
          if (user && user.isActive) {
            req.user = user;
          }
        } catch {
          // Token invalid, ignore for optional auth
        }
      }
    }
    next();
  } catch {
    next();
  }
};

export default {
  authenticate,
  optionalAuthenticate,
};
