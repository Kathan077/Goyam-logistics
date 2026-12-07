import { AuditLog } from '../models/AuditLog.model.js';
import { safeRegex } from '../utils/regexHelper.js';

/**
 * Record an immutable audit log entry
 *
 * @param {object} auditData
 * @returns {Promise<object>} Created AuditLog
 */
export const recordAuditLog = async ({
  user = null,
  entity,
  entity_id,
  action,
  field = null,
  old_value = null,
  new_value = null,
  details = '',
  ip_address = null,
  user_agent = null,
}) => {
  const logEntry = new AuditLog({
    user: user?._id || (typeof user === 'string' ? user : null),
    user_name: user?.name || 'System',
    user_role: user?.role || 'SYSTEM',
    entity,
    entity_id: String(entity_id),
    action,
    field,
    old_value: old_value !== null ? String(old_value) : null,
    new_value: new_value !== null ? String(new_value) : null,
    details,
    ip_address,
    user_agent,
  });

  return await logEntry.save();
};

/**
 * Fetch paginated audit logs with multi-field search and filters
 *
 * @param {object} filters
 * @param {object} pagination
 * @returns {Promise<{ logs: Array, total: number, page: number, totalPages: number }>}
 */
export const getAuditLogs = async (filters = {}, pagination = {}) => {
  const page = Math.max(1, parseInt(pagination.page, 10) || 1);
  const limit = Math.max(1, Math.min(100, parseInt(pagination.limit, 10) || 50));
  const skip = (page - 1) * limit;

  const query = {};

  if (filters.entity) {
    query.entity = filters.entity;
  }

  if (filters.entity_id) {
    query.entity_id = filters.entity_id;
  }

  if (filters.action) {
    query.action = filters.action;
  }

  if (filters.user) {
    query.user = filters.user;
  }

  if (filters.from_date || filters.to_date) {
    query.createdAt = {};
    if (filters.from_date) {
      query.createdAt.$gte = new Date(filters.from_date);
    }
    if (filters.to_date) {
      query.createdAt.$lte = new Date(filters.to_date);
    }
  }

  if (filters.search && filters.search.trim()) {
    const searchRegex = safeRegex(filters.search);
    query.$or = [
      { entity_id: searchRegex },
      { user_name: searchRegex },
      { details: searchRegex },
    ];
  }

  const [logs, total] = await Promise.all([
    AuditLog.find(query)
      .populate('user', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    AuditLog.countDocuments(query),
  ]);

  return {
    logs,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
};

/**
 * Fetch complete audit trail for a specific entity instance (e.g. an LR or Booking)
 *
 * @param {string} entity e.g. 'LR', 'Booking'
 * @param {string} entity_id e.g. 'LR-2026-00001' or MongoDB ObjectId
 * @returns {Promise<Array>} Chronological audit entries
 */
export const getEntityAuditTrail = async (entity, entity_id) => {
  return await AuditLog.find({
    entity,
    entity_id: String(entity_id),
  })
    .populate('user', 'name email role')
    .sort({ createdAt: 1 })
    .lean();
};

export default {
  recordAuditLog,
  getAuditLogs,
  getEntityAuditTrail,
};
