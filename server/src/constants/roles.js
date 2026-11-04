/**
 * User roles specification based on SRS section 2
 */
export const USER_ROLES = Object.freeze({
  ADMIN: 'ADMIN',
  EMPLOYEE: 'EMPLOYEE',
  BOOKING_EXECUTIVE: 'BOOKING_EXECUTIVE',
  OPERATIONS_EXECUTIVE: 'OPERATIONS_EXECUTIVE',
  ACCOUNTS: 'ACCOUNTS',
  VIEWER: 'VIEWER',
});

export const ROLES = USER_ROLES;

/**
 * Array of all supported role keys for Mongoose enum validation
 */
export const ALL_ROLES = Object.freeze(Object.values(USER_ROLES));

/**
 * Granular permissions mapped per role
 */
export const ROLE_PERMISSIONS = Object.freeze({
  [USER_ROLES.ADMIN]: [
    'manage_masters',
    'manage_settings',
    'manage_retention',
    'manage_users',
    'cancel_confirmed_booking',
    'unlock_closed_lr',
    'override_container_block',
    'create_booking',
    'edit_booking',
    'confirm_booking',
    'create_lr',
    'edit_lr',
    'assign_trip',
    'update_lr_status',
    'download_lr',
    'upload_pod',
    'enter_lr_expenses',
    'view_all',
  ],
  [USER_ROLES.BOOKING_EXECUTIVE]: [
    'create_booking',
    'edit_booking',
    'confirm_booking',
    'view_bookings',
    'view_masters',
  ],
  [USER_ROLES.OPERATIONS_EXECUTIVE]: [
    'view_bookings',
    'create_lr',
    'edit_lr',
    'assign_trip',
    'update_lr_status',
    'download_lr',
    'upload_pod',
    'view_lrs',
    'view_masters',
  ],
  [USER_ROLES.ACCOUNTS]: [
    'view_bookings',
    'view_lrs',
    'enter_lr_expenses',
    'view_lr_expenses',
    'view_financial_reports',
  ],
  [USER_ROLES.VIEWER]: [
    'view_bookings',
    'view_lrs',
    'view_reports',
    'read_only',
  ],
});

/**
 * Helper to check if a given role has a specific permission
 */
export const hasPermission = (role, permission) => {
  if (!role || !ROLE_PERMISSIONS[role]) return false;
  if (role === USER_ROLES.ADMIN) return true; // Admin has universal access
  return ROLE_PERMISSIONS[role].includes(permission);
};

/**
 * Helper to check if a user is an Admin
 */
export const isAdmin = (role) => role === USER_ROLES.ADMIN;

export default {
  USER_ROLES,
  ALL_ROLES,
  ROLE_PERMISSIONS,
  hasPermission,
  isAdmin,
};
