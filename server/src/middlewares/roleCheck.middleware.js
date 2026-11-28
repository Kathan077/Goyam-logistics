import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { USER_ROLES, hasPermission } from '../constants/roles.js';

/**
 * Middleware factory to authorize specific user roles
 * Note: ADMIN role always bypasses role checks with universal access.
 * @param  {...string} allowedRoles Roles permitted to access the route
 */
export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(
        ApiError.unauthorized('Authentication required before checking roles.', ERROR_CODES.UNAUTHORIZED)
      );
    }

    // Admin possesses universal access across all modules
    if (req.user.role === USER_ROLES.ADMIN) {
      return next();
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        ApiError.forbidden(
          `Access denied. Role '${req.user.role}' is not authorized to access this resource. Required: [${allowedRoles.join(', ')}]`,
          ERROR_CODES.FORBIDDEN
        )
      );
    }

    next();
  };
};

/**
 * Middleware factory to authorize based on granular permission key
 * @param {string} permission Permission key defined in ROLE_PERMISSIONS
 */
export const authorizePermission = (permission) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(
        ApiError.unauthorized('Authentication required before checking permissions.', ERROR_CODES.UNAUTHORIZED)
      );
    }

    if (!hasPermission(req.user.role, permission)) {
      return next(
        ApiError.forbidden(
          `Access denied. Your role '${req.user.role}' lacks permission: '${permission}'.`,
          ERROR_CODES.FORBIDDEN
        )
      );
    }

    next();
  };
};

/**
 * Middleware factory to enforce per-user module visibility & API permissions
 * Checks user.permissions.modules[moduleKey] for non-admin users.
 * @param {string} moduleKey Key under User.permissions.modules
 */
export const authorizeModule = (moduleKey) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(
        ApiError.unauthorized('Authentication required before checking module access.', ERROR_CODES.UNAUTHORIZED)
      );
    }

    if (req.user.role === USER_ROLES.ADMIN) {
      return next();
    }

    if (req.user.permissions?.modules?.[moduleKey] === false) {
      return next(
        ApiError.forbidden(
          `Access denied. You do not have permission for the '${moduleKey}' module.`,
          ERROR_CODES.FORBIDDEN
        )
      );
    }

    next();
  };
};

/**
 * Convenience shortcuts for common route protection guards
 */
export const requireAdmin = authorizeRoles(USER_ROLES.ADMIN);
export const requireBookingAccess = authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.BOOKING_EXECUTIVE);
export const requireOperationsAccess = authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE);
export const requireAccountsAccess = authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.ACCOUNTS);

export default {
  authorizeRoles,
  authorizePermission,
  authorizeModule,
  requireAdmin,
  requireBookingAccess,
  requireOperationsAccess,
  requireAccountsAccess,
};
