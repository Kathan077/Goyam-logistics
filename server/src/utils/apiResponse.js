/**
 * Helper to generate current timestamp in Indian Standard Time (IST)
 */
const getIstTimestamp = () => {
  return new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour12: true,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
};

/**
 * Standardized REST API Response Formatter for Goyam Logistics
 */
export class ApiResponse {
  /**
   * Send a standard successful response (default 200 OK)
   */
  static success(res, data = null, message = 'Success', statusCode = 200, meta = {}) {
    return res.status(statusCode).json({
      success: true,
      statusCode,
      message,
      data,
      meta: {
        timestamp: `${getIstTimestamp()} IST`,
        ...meta,
      },
    });
  }

  /**
   * Send a resource created response (201 Created)
   */
  static created(res, data = null, message = 'Resource created successfully', meta = {}) {
    return this.success(res, data, message, 201, meta);
  }

  /**
   * Send a paginated collection response (200 OK)
   */
  static paginated(res, items = [], pagination = {}, message = 'Fetched successfully', extraMeta = {}) {
    const page = Math.max(1, parseInt(pagination.page || 1, 10));
    const limit = Math.max(1, parseInt(pagination.limit || 20, 10));
    const total = Math.max(0, parseInt(pagination.total || items.length, 10));
    const totalPages = Math.ceil(total / limit) || 1;

    return this.success(res, items, message, 200, {
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
      ...extraMeta,
    });
  }

  /**
   * Send an error response (for non-exception handled errors)
   */
  static error(res, message = 'An error occurred', statusCode = 400, errorCode = 'ERROR', errors = null) {
    return res.status(statusCode).json({
      success: false,
      statusCode,
      errorCode,
      message,
      errors: errors || undefined,
      meta: {
        timestamp: `${getIstTimestamp()} IST`,
      },
    });
  }
}

export default ApiResponse;
