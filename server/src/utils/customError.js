import { ERROR_CODES, getErrorMessage } from '../constants/errorCodes.js';

/**
 * Standardized API Error Class for Goyam Logistics
 * Encapsulates HTTP status codes, operational flags, and domain error codes.
 */
export class ApiError extends Error {
  constructor(
    statusCode = 500,
    message = 'An unexpected error occurred.',
    errorCode = ERROR_CODES.INTERNAL_SERVER_ERROR,
    errors = null,
    isOperational = true
  ) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.errors = errors;
    this.isOperational = isOperational;

    Error.captureStackTrace(this, this.constructor);
  }

  /**
   * 400 Bad Request
   */
  static badRequest(
    message = getErrorMessage(ERROR_CODES.VALIDATION_ERROR),
    errorCode = ERROR_CODES.VALIDATION_ERROR,
    errors = null
  ) {
    return new ApiError(400, message, errorCode, errors);
  }

  /**
   * 401 Unauthorized
   */
  static unauthorized(
    message = getErrorMessage(ERROR_CODES.UNAUTHORIZED),
    errorCode = ERROR_CODES.UNAUTHORIZED
  ) {
    return new ApiError(401, message, errorCode);
  }

  /**
   * 403 Forbidden
   */
  static forbidden(
    message = getErrorMessage(ERROR_CODES.FORBIDDEN),
    errorCode = ERROR_CODES.FORBIDDEN
  ) {
    return new ApiError(403, message, errorCode);
  }

  /**
   * 404 Not Found
   */
  static notFound(
    message = getErrorMessage(ERROR_CODES.RESOURCE_NOT_FOUND),
    errorCode = ERROR_CODES.RESOURCE_NOT_FOUND
  ) {
    return new ApiError(404, message, errorCode);
  }

  /**
   * 409 Conflict (e.g. Duplicate reference, duplicate container)
   */
  static conflict(
    message = getErrorMessage(ERROR_CODES.DUPLICATE_BOOKING_REF),
    errorCode = ERROR_CODES.DUPLICATE_BOOKING_REF
  ) {
    return new ApiError(409, message, errorCode);
  }

  /**
   * 422 Unprocessable Entity
   */
  static unprocessable(
    message = 'Unprocessable entity data.',
    errorCode = ERROR_CODES.VALIDATION_ERROR,
    errors = null
  ) {
    return new ApiError(422, message, errorCode, errors);
  }

  /**
   * 500 Internal Server Error
   */
  static internal(
    message = getErrorMessage(ERROR_CODES.INTERNAL_SERVER_ERROR),
    errorCode = ERROR_CODES.INTERNAL_SERVER_ERROR
  ) {
    return new ApiError(500, message, errorCode, null, false);
  }
}

export default ApiError;
