import { ApiError } from '../utils/customError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { logger } from '../config/logger.js';
import { ERROR_CODES, getErrorMessage } from '../constants/errorCodes.js';
import envConfig from '../config/env.js';

/**
 * Global Centralized Error Handling Middleware
 * Intercepts all runtime exceptions, operational failures, Mongoose errors, and JWT errors.
 */
export const errorHandler = (err, req, res, next) => {
  let error = err;

  // 1. Handle Mongoose Validation Errors
  if (err.name === 'ValidationError') {
    const errorDetails = Object.values(err.errors || {}).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    error = new ApiError(
      400,
      'Validation failed for one or more fields.',
      ERROR_CODES.VALIDATION_ERROR,
      errorDetails
    );
  }

  // 2. Handle Mongoose CastError (Invalid MongoDB ObjectId)
  else if (err.name === 'CastError') {
    error = new ApiError(
      400,
      `Invalid identifier format for field '${err.path}': ${err.value}`,
      ERROR_CODES.VALIDATION_ERROR,
      [{ field: err.path, message: 'Invalid ID format.' }]
    );
  }

  // 3. Handle MongoDB Duplicate Key (E11000)
  else if (err.code === 11000) {
    const duplicateFields = Object.keys(err.keyValue || {});
    const fieldName = duplicateFields[0] || 'field';
    const fieldValue = err.keyValue ? err.keyValue[fieldName] : '';

    let domainCode = ERROR_CODES.DUPLICATE_MASTER_ENTRY;
    if (fieldName.includes('container')) domainCode = ERROR_CODES.CONTAINER_ALREADY_IN_USE;
    if (fieldName.includes('booking_ref')) domainCode = ERROR_CODES.DUPLICATE_BOOKING_REF;

    error = new ApiError(
      409,
      `Duplicate value entered for ${fieldName}: '${fieldValue}'. Must be unique.`,
      domainCode,
      [{ field: fieldName, message: `${fieldName} already exists.` }]
    );
  }

  // 4. Handle JSON Web Token Errors
  else if (err.name === 'JsonWebTokenError') {
    error = new ApiError(401, 'Invalid authentication token.', ERROR_CODES.UNAUTHORIZED);
  } else if (err.name === 'TokenExpiredError') {
    error = new ApiError(401, 'Authentication token has expired. Please log in again.', ERROR_CODES.TOKEN_EXPIRED);
  }

  // 5. Handle Malformed JSON Payload in Request Body
  else if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    error = new ApiError(400, 'Malformed JSON payload in request body.', ERROR_CODES.VALIDATION_ERROR);
  }

  // 6. Handle Multer File Upload Errors
  else if (err.name === 'MulterError') {
    let multerMsg = err.message;
    if (err.code === 'LIMIT_FILE_SIZE') {
      multerMsg = `File size exceeds the maximum limit of ${envConfig.upload.maxSizeMb}MB.`;
    }
    error = new ApiError(400, multerMsg, ERROR_CODES.FILE_UPLOAD_ERROR);
  }

  // 7. Fallback for unhandled native Errors
  else if (!(error instanceof ApiError)) {
    const message = envConfig.nodeEnv === 'production'
      ? getErrorMessage(ERROR_CODES.INTERNAL_SERVER_ERROR)
      : err.message || 'Internal server error';

    error = new ApiError(500, message, ERROR_CODES.INTERNAL_SERVER_ERROR, null, false);
  }

  // Log error via Winston with context
  const logMessage = `[${req.method}] ${req.originalUrl} - Status: ${error.statusCode} - ErrorCode: ${error.errorCode} - ${error.message}`;
  if (error.statusCode >= 500) {
    logger.error(`${logMessage}\nStack: ${err.stack}`);
  } else {
    logger.warn(logMessage);
  }

  // Send standardized JSON error response
  return ApiResponse.error(
    res,
    error.message,
    error.statusCode,
    error.errorCode,
    error.errors
  );
};

export default errorHandler;
