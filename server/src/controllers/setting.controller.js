import { Setting } from '../models/Setting.model.js';
import { executeContainerRetentionPurge } from '../services/containerRegister.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { logAuditEvent } from '../middlewares/auditLogger.middleware.js';

/**
 * Get current system settings & retention policy
 */
export const getSettings = async (req, res, next) => {
  try {
    const settings = await Setting.getSettings();
    return ApiResponse.success(res, settings, 'System settings fetched successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Update system settings & retention policy (Admin only)
 * Rule (SRS Section 6.2): Retention period is configurable between 30 and 60 days.
 */
export const updateSettings = async (req, res, next) => {
  try {
    let settings = await Setting.getSettings();

    const allowedFields = [
      'retention_days',
      'booking_prefix',
      'lr_prefix',
      'yearly_sequence_reset',
      'duplicate_ref_mode',
      'expired_doc_action',
      'cutoff_alert_hours',
      'doc_expiry_alert_days',
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        settings[field] = req.body[field];
      }
    }

    settings.updated_by = req.user._id;
    await settings.save();

    await logAuditEvent({
      user: req.user,
      entity: 'Setting',
      entity_id: 'GLOBAL_CONFIG',
      action: 'UPDATE',
      details: `System settings updated: Retention Days = ${settings.retention_days}, Duplicate Ref Mode = ${settings.duplicate_ref_mode}`,
      req,
    });

    return ApiResponse.success(res, settings, 'System settings updated successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: Trigger manual Container Retention Purge run
 * Rule (SRS Section 6.2 & 6.4): Executes purge engine and records PurgeLog
 */
export const triggerManualPurge = async (req, res, next) => {
  try {
    const result = await executeContainerRetentionPurge();
    return ApiResponse.success(res, result, 'Manual container retention purge executed successfully');
  } catch (error) {
    next(error);
  }
};

export default {
  getSettings,
  updateSettings,
  triggerManualPurge,
};
