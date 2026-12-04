import { ContainerRegister } from '../models/ContainerRegister.model.js';
import { PurgeLog } from '../models/PurgeLog.model.js';
import { Setting } from '../models/Setting.model.js';
import { LR } from '../models/LR.model.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { isLRDeliveredOrClosed } from '../constants/statuses.js';
import { getEffectiveDate, calculateRemovalDate } from '../utils/dateHelper.js';
import { logAuditEvent } from '../middlewares/auditLogger.middleware.js';
import { logger } from '../config/logger.js';

/**
 * Check if a list of container numbers are available or currently active in the register
 * @param {Array<string>} containerNumbers
 * @param {string|null} [excludeLRId]
 * @returns {Promise<{ isAvailable: boolean, conflictingContainers: string[] }>}
 */
export const validateContainersAvailability = async (
  containerNumbers = [],
  excludeLRId = null,
  allowSameBookingId = null
) => {
  if (!Array.isArray(containerNumbers) || containerNumbers.length === 0) {
    return { isAvailable: true, conflictingContainers: [] };
  }

  const cleanNumbers = containerNumbers.map((c) => (typeof c === 'string' ? c : c.container_no || '').trim().toUpperCase()).filter(Boolean);

  const query = { container_no: { $in: cleanNumbers } };
  if (excludeLRId) {
    query.lr = { $ne: excludeLRId };
  }

  const existingEntries = await ContainerRegister.find(query).select('container_no lr_no booking');
  const filteredConflicts = allowSameBookingId
    ? existingEntries.filter((e) => String(e.booking || '') !== String(allowSameBookingId))
    : existingEntries;
  const conflictingContainers = filteredConflicts.map((e) => e.container_no);

  return {
    isAvailable: conflictingContainers.length === 0,
    conflictingContainers,
    existingEntries: filteredConflicts,
  };
};

/**
 * Register containers upon LR creation
 * Rule (SRS Section 6.2): Saves containers to register with calculated retention window
 */
export const registerContainersForLR = async ({
  lrId,
  lrNo,
  bookingId,
  bookingNo,
  containers = [],
  plannedDate,
  departureDate = null,
  user = null,
  allowSameBooking = false,
}) => {
  const settings = await Setting.getSettings();
  const retentionDays = settings.retention_days || 30;

  const numbers = containers
    .map((c) => (typeof c === 'string' ? c : c.container_no || '').trim().toUpperCase())
    .filter(Boolean);

  if (numbers.length === 0) {
    return [];
  }

  // Check for conflicts in active register
  const { isAvailable, conflictingContainers } = await validateContainersAvailability(
    numbers,
    lrId,
    allowSameBooking ? bookingId : null
  );

  if (!isAvailable) {
    throw ApiError.conflict(
      `Container number '${conflictingContainers.join(', ')}' already in use in active register.`,
      ERROR_CODES.CONTAINER_ALREADY_IN_USE,
      conflictingContainers.map((c) => ({
        field: 'containers',
        message: `Container ${c} is already allocated to an active trip.`,
      }))
    );
  }

  const effectiveDate = getEffectiveDate(plannedDate, departureDate);
  const removalDate = calculateRemovalDate(effectiveDate, retentionDays);

  let insertNumbers = numbers;
  const updatedExisting = [];
  if (allowSameBooking && bookingId) {
    const sameBookingExisting = await ContainerRegister.find({
      container_no: { $in: numbers },
      booking: bookingId,
    });
    const existingSet = new Set(sameBookingExisting.map((doc) => doc.container_no));
    for (const doc of sameBookingExisting) {
      doc.lr = lrId;
      doc.lr_no = lrNo;
      doc.effective_date = effectiveDate;
      doc.removal_date = removalDate;
      doc.retention_days = retentionDays;
      await doc.save();
      updatedExisting.push(doc);
    }
    insertNumbers = numbers.filter((n) => !existingSet.has(n));
  }

  const registerDocs = insertNumbers.map((container_no) => ({
    container_no,
    lr: lrId,
    lr_no: lrNo,
    booking: bookingId,
    booking_no: bookingNo,
    effective_date: effectiveDate,
    removal_date: removalDate,
    retention_days: retentionDays,
  }));

  const inserted = registerDocs.length > 0 ? await ContainerRegister.insertMany(registerDocs) : [];
  const resultDocs = [...updatedExisting, ...inserted];

  await logAuditEvent({
    user,
    entity: 'ContainerRegister',
    entity_id: lrNo,
    action: 'CREATE',
    details: `Registered ${numbers.length} container(s) for LR ${lrNo} with retention until ${removalDate.toISOString().split('T')[0]}`,
  });

  return resultDocs;
};

/**
 * Release containers immediately when an LR is cancelled
 * Rule (SRS Section 6.4 Safeguard 3): Cancelled LR gives its containers back immediately
 */
export const releaseContainersForLR = async (lrId, user = null, reason = 'LR Cancelled') => {
  const entries = await ContainerRegister.find({ lr: lrId });
  if (entries.length === 0) return { releasedCount: 0 };

  const containerNumbers = entries.map((e) => e.container_no);
  const result = await ContainerRegister.deleteMany({ lr: lrId });

  await logAuditEvent({
    user,
    entity: 'ContainerRegister',
    entity_id: String(lrId),
    action: 'CANCEL',
    details: `Released ${result.deletedCount} container(s) (${containerNumbers.join(', ')}) due to: ${reason}`,
  });

  return { releasedCount: result.deletedCount, containerNumbers };
};

/**
 * Recalculate container retention dates when employee edits planned or departure date
 * Rule (SRS Section 6.2 Rule 6): Recalculated automatically on date change
 */
export const recalculateRetentionForLR = async (lrId, { plannedDate, departureDate = null }, user = null) => {
  const settings = await Setting.getSettings();
  const retentionDays = settings.retention_days || 30;

  const effectiveDate = getEffectiveDate(plannedDate, departureDate);
  const removalDate = calculateRemovalDate(effectiveDate, retentionDays);

  const updateResult = await ContainerRegister.updateMany(
    { lr: lrId },
    {
      $set: {
        effective_date: effectiveDate,
        removal_date: removalDate,
        retention_days: retentionDays,
      },
    }
  );

  await logAuditEvent({
    user,
    entity: 'ContainerRegister',
    entity_id: String(lrId),
    action: 'DATE_CHANGE',
    details: `Recalculated retention removal date to ${removalDate.toISOString().split('T')[0]} for ${updateResult.modifiedCount} container(s).`,
  });

  return { modifiedCount: updateResult.modifiedCount, newRemovalDate: removalDate };
};

/**
 * Admin override for container duplicate block
 * Rule (SRS Section 6.4 Safeguard 5): Admin can override duplicate container block with a recorded reason
 */
export const adminOverrideContainerBlock = async ({
  containerNumber,
  lrId,
  lrNo,
  bookingId,
  bookingNo,
  plannedDate,
  departureDate = null,
  reason,
  adminUser,
}) => {
  if (!reason || reason.trim().length < 5) {
    throw ApiError.badRequest('A detailed override reason of at least 5 characters is mandatory.', ERROR_CODES.VALIDATION_ERROR);
  }

  const cleanNumber = containerNumber.trim().toUpperCase();
  const settings = await Setting.getSettings();
  const effectiveDate = getEffectiveDate(plannedDate, departureDate);
  const removalDate = calculateRemovalDate(effectiveDate, settings.retention_days || 30);

  // Upsert or overwrite the container register entry with override metadata
  const doc = await ContainerRegister.findOneAndUpdate(
    { container_no: cleanNumber },
    {
      $set: {
        lr: lrId,
        lr_no: lrNo,
        booking: bookingId,
        booking_no: bookingNo,
        effective_date: effectiveDate,
        removal_date: removalDate,
        is_overridden: true,
        override_reason: reason.trim(),
        overridden_by: adminUser._id,
      },
    },
    { upsert: true, new: true }
  );

  await logAuditEvent({
    user: adminUser,
    entity: 'ContainerRegister',
    entity_id: cleanNumber,
    action: 'ADMIN_OVERRIDE',
    details: `Admin overridden container duplicate block for ${cleanNumber} on LR ${lrNo}. Reason: ${reason}`,
  });

  return doc;
};

/**
 * Daily Scheduled Purge Engine
 * Rules (SRS Section 6.2 Rule 5 & SRS 6.4 Safeguard 2 & 4):
 * - Removes every register entry whose Removal Date has passed.
 * - Open trips stay blocked even after Removal Date (if LR not Delivered or Closed).
 * - Records PurgeLog entry and immutable audit log.
 */
export const executeContainerRetentionPurge = async () => {
  const startTime = Date.now();
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  // Find all register entries whose removal date has arrived
  const candidates = await ContainerRegister.find({
    removal_date: { $lte: todayEnd },
  }).populate('lr', 'status');

  const purgedContainers = [];
  const skippedContainers = [];
  const idsToDelete = [];

  for (const entry of candidates) {
    const lrStatus = entry.lr?.status;

    // SRS 6.4 Safeguard 2: Open trips stay blocked!
    // If LR is NOT Delivered or Closed, the container stays blocked.
    if (entry.lr && !isLRDeliveredOrClosed(lrStatus)) {
      skippedContainers.push(entry.container_no);
      logger.warn(
        `[PURGE SAFEGUARD] Container ${entry.container_no} removal date passed but trip status is '${lrStatus}'. Skipped from purge.`
      );
    } else {
      idsToDelete.push(entry._id);
      purgedContainers.push(entry.container_no);
    }
  }

  if (idsToDelete.length > 0) {
    await ContainerRegister.deleteMany({ _id: { $in: idsToDelete } });
  }

  const durationMs = Date.now() - startTime;

  // Record PurgeLog entry (SRS 6.4 Safeguard 4)
  const purgeLogDoc = await PurgeLog.create({
    run_date: new Date(),
    purged_count: purgedContainers.length,
    purged_containers: purgedContainers,
    skipped_active_trips_count: skippedContainers.length,
    skipped_containers: skippedContainers,
    execution_duration_ms: durationMs,
    status: 'SUCCESS',
  });

  // Record AuditLog
  await logAuditEvent({
    entity: 'ContainerRegister',
    entity_id: `PURGE-${Date.now()}`,
    action: 'PURGE',
    details: `Daily Retention Purge executed: ${purgedContainers.length} purged, ${skippedContainers.length} skipped on active trips. Duration: ${durationMs}ms`,
  });

  logger.info(
    `[PURGE COMPLETED] Container purge finished: ${purgedContainers.length} purged, ${skippedContainers.length} skipped. Duration: ${durationMs}ms`
  );

  return {
    purgedCount: purgedContainers.length,
    purgedContainers,
    skippedActiveTripsCount: skippedContainers.length,
    skippedContainers,
    durationMs,
    purgeLogId: purgeLogDoc._id,
  };
};

export default {
  validateContainersAvailability,
  registerContainersForLR,
  releaseContainersForLR,
  recalculateRetentionForLR,
  adminOverrideContainerBlock,
  executeContainerRetentionPurge,
};
