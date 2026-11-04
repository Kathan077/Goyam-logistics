import mongoose from 'mongoose';
import { Notification } from '../models/Notification.model.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

/**
 * Create a new Notification record
 *
 * @param {object} notificationData
 * @returns {Promise<object>} Created notification
 */
export const createNotification = async (notificationData) => {
  const notification = new Notification(notificationData);
  return await notification.save();
};

/**
 * Get notifications for a user based on their specific ID or role
 *
 * @param {object} user { _id, role }
 * @param {object} filters { is_read, limit, page, type }
 * @returns {Promise<{ notifications: Array, total: number, unreadCount: number, page: number, totalPages: number }>}
 */
export const getUserNotifications = async (user, filters = {}) => {
  const page = Math.max(1, parseInt(filters.page, 10) || 1);
  const limit = Math.max(1, Math.min(100, parseInt(filters.limit, 10) || 20));
  const skip = (page - 1) * limit;

  // Query condition: Targeted directly to user OR targeted to user's role OR 'ALL'
  const query = {
    $or: [
      { target_user: user._id },
      { target_role: user.role },
      { target_role: 'ALL' },
    ],
  };

  if (filters.is_read !== undefined) {
    query.is_read = filters.is_read === 'true' || filters.is_read === true;
  }

  if (filters.type) {
    query.type = filters.type;
  }

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Notification.countDocuments(query),
    Notification.countDocuments({ ...query, is_read: false }),
  ]);

  return {
    notifications,
    total,
    unreadCount,
    page,
    totalPages: Math.ceil(total / limit),
  };
};

/**
 * Mark a single notification as read
 *
 * @param {string|mongoose.Types.ObjectId} notificationId
 * @param {string|mongoose.Types.ObjectId} userId
 * @returns {Promise<object>} Updated notification
 */
export const markNotificationAsRead = async (notificationId, userId) => {
  const notification = await Notification.findById(notificationId);
  if (!notification) {
    throw new ApiError(404, 'Notification not found.', ERROR_CODES.RESOURCE_NOT_FOUND);
  }

  notification.is_read = true;
  notification.read_at = new Date();
  notification.read_by = userId;
  await notification.save();

  return notification;
};

/**
 * Mark all notifications matching user's scope as read
 *
 * @param {object} user { _id, role }
 * @returns {Promise<{ updatedCount: number }>}
 */
export const markAllNotificationsAsRead = async (user) => {
  const query = {
    $or: [
      { target_user: user._id },
      { target_role: user.role },
      { target_role: 'ALL' },
    ],
    is_read: false,
  };

  const result = await Notification.updateMany(query, {
    $set: {
      is_read: true,
      read_at: new Date(),
      read_by: user._id,
    },
  });

  return { updatedCount: result.modifiedCount };
};

/**
 * Get unread notification badge count
 *
 * @param {object} user { _id, role }
 * @returns {Promise<number>}
 */
export const getUnreadNotificationCount = async (user) => {
  return await Notification.countDocuments({
    $or: [
      { target_user: user._id },
      { target_role: user.role },
      { target_role: 'ALL' },
    ],
    is_read: false,
  });
};

/**
 * Helper to raise Cut-off Approaching Alert
 * Rule (SRS Section 9): 24h before cut-off with pending containers
 */
export const createCutoffAlert = async (booking, hoursRemaining, pendingContainers) => {
  return await createNotification({
    title: `Cut-Off Approaching: ${booking.booking_no}`,
    message: `Booking ${booking.booking_no} for ${booking.shipping_line_booking_ref_no} has cut-off in ${hoursRemaining} hours with ${pendingContainers} container(s) still pending.`,
    type: 'CUTOFF_APPROACHING',
    severity: hoursRemaining <= 12 ? 'CRITICAL' : 'WARNING',
    target_role: 'OPERATIONS_EXECUTIVE',
    reference_id: booking._id.toString(),
    reference_model: 'Booking',
  });
};

/**
 * Helper to raise Document Expiry Alert
 * Rule (SRS Section 9): Driver licence or Vehicle fitness/insurance expiring in 30 days
 */
export const createDocExpiryAlert = async ({ entityType, entityName, docType, expiryDate, daysRemaining }) => {
  return await createNotification({
    title: `${entityType} Document Expiring: ${entityName}`,
    message: `${docType} for ${entityName} is expiring in ${daysRemaining} day(s) on ${new Date(expiryDate).toLocaleDateString('en-IN')}.`,
    type: 'DOC_EXPIRY',
    severity: daysRemaining <= 7 ? 'CRITICAL' : 'WARNING',
    target_role: 'OPERATIONS_EXECUTIVE',
  });
};

/**
 * Helper to raise Pending POD Alert
 */
export const createPendingPODAlert = async (lr, daysElapsed) => {
  return await createNotification({
    title: `Pending POD: ${lr.lr_no}`,
    message: `LR ${lr.lr_no} was delivered ${daysElapsed} days ago but Proof of Delivery (POD) has not been uploaded.`,
    type: 'POD_PENDING',
    severity: daysElapsed > 3 ? 'CRITICAL' : 'WARNING',
    target_role: 'ACCOUNTS',
    reference_id: lr._id.toString(),
    reference_model: 'LR',
  });
};

export default {
  createNotification,
  getUserNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  getUnreadNotificationCount,
  createCutoffAlert,
  createDocExpiryAlert,
  createPendingPODAlert,
};
