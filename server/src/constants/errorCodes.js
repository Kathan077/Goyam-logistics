/**
 * Standardized Domain Error Codes for Goyam Logistics
 */
export const ERROR_CODES = Object.freeze({
  // Authentication & Authorization
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  USER_INACTIVE: 'USER_INACTIVE',

  // Booking Domain
  BOOKING_NOT_FOUND: 'BOOKING_NOT_FOUND',
  BOOKING_LOCKED: 'BOOKING_LOCKED',
  DUPLICATE_BOOKING_REF: 'DUPLICATE_BOOKING_REF',
  BOOKING_HAS_ACTIVE_LRS: 'BOOKING_HAS_ACTIVE_LRS',
  CONTAINER_QUANTITY_REDUCTION_BLOCKED: 'CONTAINER_QUANTITY_REDUCTION_BLOCKED',
  INVALID_BOOKING_STATUS_TRANSITION: 'INVALID_BOOKING_STATUS_TRANSITION',
  ADMIN_APPROVAL_REQUIRED: 'ADMIN_APPROVAL_REQUIRED',

  // LR Domain
  LR_NOT_FOUND: 'LR_NOT_FOUND',
  LR_CLOSED_LOCKED: 'LR_CLOSED_LOCKED',
  DEPARTURE_DATE_REQUIRED: 'DEPARTURE_DATE_REQUIRED',
  INVALID_DATE_SEQUENCE: 'INVALID_DATE_SEQUENCE',
  DUPLICATE_CONTAINER_ON_SAME_LR: 'DUPLICATE_CONTAINER_ON_SAME_LR',
  CONTAINER_SIZE_MISMATCH: 'CONTAINER_SIZE_MISMATCH',
  MARKET_TRANSPORTER_REQUIRED: 'MARKET_TRANSPORTER_REQUIRED',
  INVALID_LR_STATUS_TRANSITION: 'INVALID_LR_STATUS_TRANSITION',
  NEGATIVE_AMOUNT_NOT_ALLOWED: 'NEGATIVE_AMOUNT_NOT_ALLOWED',

  // Capacity Engine
  CAPACITY_EXCEEDED: 'CAPACITY_EXCEEDED',
  INVALID_TRUCK_SIZE: 'INVALID_TRUCK_SIZE',
  CONTAINER_LIMIT_REACHED: 'CONTAINER_LIMIT_REACHED',

  // Container Register & Retention
  CONTAINER_ALREADY_IN_USE: 'CONTAINER_ALREADY_IN_USE',
  INVALID_ISO_CONTAINER: 'INVALID_ISO_CONTAINER',
  RETENTION_PERIOD_OUT_OF_RANGE: 'RETENTION_PERIOD_OUT_OF_RANGE',
  CONTAINER_ON_ACTIVE_TRIP: 'CONTAINER_ON_ACTIVE_TRIP',

  // Masters
  MASTER_NOT_FOUND: 'MASTER_NOT_FOUND',
  DUPLICATE_MASTER_ENTRY: 'DUPLICATE_MASTER_ENTRY',
  EXPIRED_DRIVER_LICENSE: 'EXPIRED_DRIVER_LICENSE',
  EXPIRED_VEHICLE_DOCS: 'EXPIRED_VEHICLE_DOCS',

  // General & Validation
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',
  FILE_UPLOAD_ERROR: 'FILE_UPLOAD_ERROR',
  INTERNAL_SERVER_ERROR: 'INTERNAL_SERVER_ERROR',
  DATABASE_ERROR: 'DATABASE_ERROR',
});

/**
 * Human-friendly error message descriptions
 */
export const ERROR_MESSAGES = Object.freeze({
  [ERROR_CODES.UNAUTHORIZED]: 'Authentication required to access this resource.',
  [ERROR_CODES.FORBIDDEN]: 'You do not have the required permissions to perform this action.',
  [ERROR_CODES.INVALID_CREDENTIALS]: 'Invalid email or password.',
  [ERROR_CODES.TOKEN_EXPIRED]: 'Your session has expired. Please login again.',
  [ERROR_CODES.BOOKING_LOCKED]: 'This booking is confirmed and locked. Modifications require Admin approval.',
  [ERROR_CODES.DUPLICATE_BOOKING_REF]: 'Shipping line booking reference number must be unique.',
  [ERROR_CODES.BOOKING_HAS_ACTIVE_LRS]: 'Cannot delete a booking that has active LRs associated with it.',
  [ERROR_CODES.CONTAINER_QUANTITY_REDUCTION_BLOCKED]: 'Container quantity cannot be reduced below the count already assigned to LRs.',
  [ERROR_CODES.CAPACITY_EXCEEDED]: 'Total container length exceeds the truck physical capacity.',
  [ERROR_CODES.DEPARTURE_DATE_REQUIRED]: 'Departure date is mandatory before changing status to In Transit.',
  [ERROR_CODES.INVALID_DATE_SEQUENCE]: 'Departure date cannot be earlier than the LR creation date.',
  [ERROR_CODES.DUPLICATE_CONTAINER_ON_SAME_LR]: 'The same container number cannot appear twice on the same LR.',
  [ERROR_CODES.CONTAINER_ALREADY_IN_USE]: 'Container number is currently active in the register.',
  [ERROR_CODES.INVALID_ISO_CONTAINER]: 'Container number must follow ISO format (4 letters + 7 digits) with valid check-digit.',
  [ERROR_CODES.LR_CLOSED_LOCKED]: 'A Closed LR cannot be modified until unlocked by an Admin.',
  [ERROR_CODES.NEGATIVE_AMOUNT_NOT_ALLOWED]: 'Negative monetary amounts are not permitted.',
});

/**
 * Helper to get default message by error code
 */
export const getErrorMessage = (code, fallback = 'An unexpected error occurred.') => {
  return ERROR_MESSAGES[code] || fallback;
};

export default {
  ERROR_CODES,
  ERROR_MESSAGES,
  getErrorMessage,
};
