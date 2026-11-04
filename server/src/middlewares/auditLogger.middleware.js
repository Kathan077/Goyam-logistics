import { AuditLog } from '../models/AuditLog.model.js';
import { logger } from '../config/logger.js';

/**
 * Programmatic helper to record immutable audit trail entries
 * Designed for services and controllers during state changes, overrides, or purges.
 */
export const logAuditEvent = async ({
  user = null,
  entity,
  entity_id,
  action,
  field = null,
  old_value = null,
  new_value = null,
  details = '',
  req = null,
}) => {
  try {
    const ipAddress = req?.ip || req?.socket?.remoteAddress || null;
    const userAgent = req?.headers ? req.headers['user-agent'] : null;

    await AuditLog.create({
      user: user?._id || user?.id || null,
      user_name: user?.name || 'System',
      user_role: user?.role || 'SYSTEM',
      entity: String(entity),
      entity_id: String(entity_id),
      action,
      field,
      old_value,
      new_value,
      details,
      ip_address: ipAddress,
      user_agent: userAgent,
    });
  } catch (error) {
    // Non-blocking catch to ensure business transaction is not disrupted by audit logger
    logger.error(`[AUDIT TRAIL FAILURE] Failed to write audit log for ${entity} (${entity_id}): ${error.message}`);
  }
};

/**
 * Express middleware factory to automatically capture audit trail upon successful HTTP responses
 * @param {string} action Audit action ('CREATE', 'UPDATE', 'CANCEL', 'DOWNLOAD', etc.)
 * @param {string} entity Entity name ('Booking', 'LR', 'Master', etc.)
 * @param {Function} [idExtractor] Custom function (req, res) => entityId string
 */
export const auditAction = (action, entity, idExtractor = null) => {
  return (req, res, next) => {
    // Attach listener to response finish event
    res.on('finish', () => {
      // Record audit only on successful HTTP status codes (200 - 299)
      if (res.statusCode >= 200 && res.statusCode < 300) {
        let entityId = null;

        if (typeof idExtractor === 'function') {
          try {
            entityId = idExtractor(req, res);
          } catch {
            entityId = req.params?.id || 'UNKNOWN';
          }
        } else {
          entityId = req.params?.id || req.body?._id || req.body?.id || 'UNKNOWN';
        }

        logAuditEvent({
          user: req.user,
          entity,
          entity_id: entityId,
          action,
          details: `${action} operation completed via ${req.method} ${req.originalUrl}`,
          req,
        });
      }
    });

    next();
  };
};

export default {
  logAuditEvent,
  auditAction,
};
