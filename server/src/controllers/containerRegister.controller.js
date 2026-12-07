import mongoose from 'mongoose';
import { ContainerRegister } from '../models/ContainerRegister.model.js';
import { LR } from '../models/LR.model.js';
import { Booking } from '../models/Booking.model.js';
import {
  validateContainersAvailability,
  releaseContainersForLR,
  adminOverrideContainerBlock,
} from '../services/containerRegister.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { logAuditEvent } from '../middlewares/auditLogger.middleware.js';
import { escapeRegex } from '../utils/regexHelper.js';

/**
 * Get Container Register with dynamic 30-day retention countdown and KPI metrics
 * Rule (SRS Section 6.2): Real-time retention countdown, days in yard, and detention warning levels
 */
export const getContainerRegister = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const { search, risk, shipping_line, size } = req.query;

    const filter = {};

    // Text search by container, lr, or booking
    if (search && search.trim()) {
      const q = escapeRegex(search.trim().toUpperCase());
      filter.$or = [
        { container_no: { $regex: q, $options: 'i' } },
        { lr_no: { $regex: q, $options: 'i' } },
        { booking_no: { $regex: q, $options: 'i' } },
      ];
    }

    // Fetch all matching container records
    const [rawEntries] = await Promise.all([
      ContainerRegister.find(filter)
        .populate({
          path: 'lr',
          select:
            'lr_no company vehicle_number truck_size driver_name driver_mobile status planned_date departure_date transporter_name container_lines containers payload_capacity tare_weight container_category container_allocation_status shipping_line_seal_no e_seal_no operation_type lr_category',
        })
        .populate({
          path: 'booking',
          select:
            'booking_no company customer consignor consignee shipping_line port pod container_status commodity container_category payload_capacity tare_weight shipping_line_seal_no operation_type',
          populate: [
            { path: 'customer', select: 'name phone' },
            { path: 'shipping_line', select: 'name code' },
          ],
        })
        .sort({ effective_date: -1 })
        .lean(),
    ]);

    const companyScope = req.headers['x-company-id'] || req.query.company;
    const scopedEntries =
      companyScope && mongoose.Types.ObjectId.isValid(companyScope)
        ? rawEntries.filter(
            (e) =>
              String(e.lr?.company || '') === String(companyScope) ||
              String(e.booking?.company || '') === String(companyScope)
          )
        : rawEntries;

    const now = Date.now();

    // Map each entry to calculate dynamic retention days & risk status
    const enriched = scopedEntries.map((entry) => {
      const effDate = entry.effective_date ? new Date(entry.effective_date).getTime() : now;
      const daysElapsed = Math.max(0, Math.floor((now - effDate) / (1000 * 60 * 60 * 24)));
      const retentionDays = entry.retention_days || 30;
      const daysRemaining = Math.max(0, retentionDays - daysElapsed);
      const percentUsed = Math.min(100, Math.round((daysElapsed / retentionDays) * 100));

      let riskStatus = 'safe'; // 0 - 15 days
      if (daysElapsed >= 25 || daysRemaining <= 5) {
        riskStatus = 'critical'; // > 25 days: Detention Risk
      } else if (daysElapsed >= 16 || daysRemaining <= 14) {
        riskStatus = 'warning'; // 16 - 25 days: Approaching Detention
      }

      return {
        ...entry,
        days_elapsed: daysElapsed,
        days_remaining: daysRemaining,
        retention_days: retentionDays,
        percent_used: percentUsed,
        risk_status: riskStatus,
      };
    });

    // Calculate KPI Stats across all active entries
    const stats = {
      totalActive: enriched.length,
      safeCount: enriched.filter((e) => e.risk_status === 'safe').length,
      warningCount: enriched.filter((e) => e.risk_status === 'warning').length,
      criticalCount: enriched.filter((e) => e.risk_status === 'critical').length,
    };

    // Apply risk filter if requested
    let filteredList = enriched;
    if (risk && risk !== 'all') {
      filteredList = filteredList.filter((e) => e.risk_status === risk);
    }
    if (size && size !== 'all') {
      filteredList = filteredList.filter((e) => e.lr?.truck_size === size || e.lr?.container_lines?.[0]?.container_size === size);
    }
    if (shipping_line && shipping_line !== 'all') {
      filteredList = filteredList.filter(
        (e) => String(e.booking?.shipping_line?._id) === shipping_line || e.booking?.shipping_line?.name === shipping_line
      );
    }

    // Paginate in-memory after enriched filtering
    const paginated = filteredList.slice(skip, skip + limit);

    return ApiResponse.paginated(
      res,
      paginated,
      {
        page,
        limit,
        total: filteredList.length,
        totalPages: Math.ceil(filteredList.length / limit),
      },
      'Container register records retrieved successfully.',
      { stats }
    );
  } catch (err) {
    next(err);
  }
};

/**
 * Validate container availability
 * Rule (SRS Section 6.3): Duplicate check before LR assignment
 */
export const validateContainer = async (req, res, next) => {
  try {
    const { containerNumber } = req.params;
    const { excludeLRId } = req.query;

    const result = await validateContainersAvailability([containerNumber], excludeLRId || null);
    return ApiResponse.success(res, result, 'Container availability checked.');
  } catch (err) {
    next(err);
  }
};

/**
 * Manually release container from active register
 * (e.g. Empty returned to Shipping Line yard or customer gate out completed)
 */
export const releaseContainerById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const entry = await ContainerRegister.findById(id);
    if (!entry) {
      throw new ApiError(404, 'Container register entry not found.', ERROR_CODES.NOT_FOUND);
    }

    const containerNo = entry.container_no;
    const lrNo = entry.lr_no;

    await ContainerRegister.findByIdAndDelete(id);

    await logAuditEvent({
      user: req.user,
      entity: 'ContainerRegister',
      entity_id: String(id),
      action: 'RELEASE',
      details: `Container ${containerNo} (LR ${lrNo}) manually released from active register. Reason: ${reason || 'Manual Gate Out / Released'}`,
    });

    return ApiResponse.success(
      res,
      { container_no: containerNo, lr_no: lrNo },
      `Container ${containerNo} successfully released from active register.`
    );
  } catch (err) {
    next(err);
  }
};

/**
 * Admin override duplicate container block
 * Rule (SRS Section 6.4 Safeguard 5): Admin override with mandatory recorded reason
 */
export const overrideContainer = async (req, res, next) => {
  try {
    const { containerNumber, lrId, lrNo, bookingId, bookingNo, plannedDate, departureDate, reason } = req.body;

    const overriddenEntry = await adminOverrideContainerBlock({
      containerNumber,
      lrId,
      lrNo,
      bookingId,
      bookingNo,
      plannedDate,
      departureDate,
      reason,
      adminUser: req.user,
    });

    return ApiResponse.success(
      res,
      overriddenEntry,
      `Container ${containerNumber} duplicate block overridden successfully.`
    );
  } catch (err) {
    next(err);
  }
};
