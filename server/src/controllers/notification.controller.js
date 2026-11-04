import notificationService from '../services/notification.service.js';
import { ApiResponse } from '../utils/apiResponse.js';

export const getUserNotifications = async (req, res, next) => {
  try {
    const result = await notificationService.getUserNotifications(req.user, req.query);
    return ApiResponse.paginated(res, result.notifications, {
      page: result.page,
      limit: req.query.limit || 20,
      total: result.total,
      totalPages: result.totalPages,
      unreadCount: result.unreadCount,
    });
  } catch (error) {
    next(error);
  }
};

export const getUnreadCount = async (req, res, next) => {
  try {
    const count = await notificationService.getUnreadNotificationCount(req.user);
    return ApiResponse.success(res, { unreadCount: count }, 'Unread count fetched');
  } catch (error) {
    next(error);
  }
};

export const markAsRead = async (req, res, next) => {
  try {
    const notification = await notificationService.markNotificationAsRead(req.params.id, req.user._id);
    return ApiResponse.success(res, notification, 'Notification marked as read');
  } catch (error) {
    next(error);
  }
};

export const markAllAsRead = async (req, res, next) => {
  try {
    const result = await notificationService.markAllNotificationsAsRead(req.user);
    return ApiResponse.success(res, result, 'All notifications marked as read');
  } catch (error) {
    next(error);
  }
};

export default {
  getUserNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
};
