import lrService from '../services/lr.service.js';
import { Booking } from '../models/Booking.model.js';
import { peekNextSequence, peekNextLREntryNumber } from '../services/numberSequence.service.js';
import { generateLRPdf } from '../services/pdfGenerator.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

/**
 * Create a new Lorry Receipt (LR)
 */
export const createLR = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.body.company;
    const lr = await lrService.createLR(
      {
        ...req.body,
        ...(rawCompanyId ? { company: rawCompanyId } : {}),
      },
      req.user._id
    );
    return ApiResponse.created(res, lr, 'LR created successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Get paginated LRs with filters
 */
export const getLRs = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    const companyId =
      rawCompanyId && rawCompanyId !== 'undefined' && rawCompanyId !== 'null'
        ? rawCompanyId
        : undefined;

    const filters = {
      ...req.query,
      ...(companyId ? { company: companyId } : {}),
    };

    const result = await lrService.getLRs(filters, {
      page: req.query.page,
      limit: req.query.limit,
    });
    return ApiResponse.paginated(res, result.lrs, {
      page: result.page,
      limit: req.query.limit || 20,
      total: result.total,
      totalPages: result.totalPages,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get dashboard LR statistics & financial summary
 */
export const getLRStats = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    const companyId =
      rawCompanyId && rawCompanyId !== 'undefined' && rawCompanyId !== 'null'
        ? rawCompanyId
        : undefined;

    const stats = await lrService.getLRStats(companyId);
    return ApiResponse.success(res, stats, 'LR statistics fetched successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Get single LR by ID
 */
export const getLRById = async (req, res, next) => {
  try {
    const lr = await lrService.getLRById(req.params.id);
    return ApiResponse.success(res, lr, 'LR fetched successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Update an LR
 */
export const updateLR = async (req, res, next) => {
  try {
    const lr = await lrService.updateLR(
      req.params.id,
      req.body,
      req.user.role,
      req.user._id
    );
    return ApiResponse.success(res, lr, 'LR updated successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Transition LR Lifecycle Status
 */
export const updateLRStatus = async (req, res, next) => {
  try {
    const { status, departure_date, delivery_date, cancellation_reason, notes } = req.body;
    const lr = await lrService.updateLRStatus(
      req.params.id,
      status,
      { departure_date, delivery_date, cancellation_reason, notes },
      req.user.role,
      req.user._id
    );
    return ApiResponse.success(res, lr, `LR status transitioned to ${status} successfully`);
  } catch (error) {
    next(error);
  }
};

/**
 * Download high-speed LR PDF (Company Copy or Driver Copy)
 * Generates stream buffer under 3 seconds per SRS Section 4.7
 */
export const downloadLRPdf = async (req, res, next) => {
  try {
    const lr = await lrService.getLRById(req.params.id);
    const copyType = (req.query.copy || 'COMPANY').toUpperCase();

    const pdfBuffer = await generateLRPdf(lr, copyType);

    const filename = `${lr.lr_no}_${copyType}_COPY.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);

    return res.end(pdfBuffer);
  } catch (error) {
    next(error);
  }
};

/**
 * Upload Proof of Delivery (POD)
 */
export const uploadPOD = async (req, res, next) => {
  try {
    if (!req.file && !req.body.pod_url) {
      throw new ApiError(400, 'POD document file is required.', ERROR_CODES.VALIDATION_ERROR);
    }

    const podUrl = req.file ? `/uploads/pods/${req.file.filename}` : req.body.pod_url;
    const remarks = req.body.remarks || '';

    const lr = await lrService.uploadPOD(req.params.id, podUrl, remarks, req.user._id);
    return ApiResponse.success(res, lr, 'Proof of Delivery (POD) uploaded successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: Unlock a closed LR for editing
 */
export const adminUnlockLR = async (req, res, next) => {
  try {
    const reason = req.body.reason || 'Admin unlocked';
    const lr = await lrService.adminUnlockLR(req.params.id, req.user._id, reason);
    return ApiResponse.success(res, lr, 'LR unlocked by administrator');
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: Lock an LR
 */
export const adminLockLR = async (req, res, next) => {
  try {
    const lr = await lrService.adminLockLR(req.params.id, req.user._id);
    return ApiResponse.success(res, lr, 'LR locked successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Read-only preview of the next per-company LR Number (does not consume sequence)
 */
export const getNextLRNumberPreview = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    let companyId =
      rawCompanyId && rawCompanyId !== 'undefined' && rawCompanyId !== 'null'
        ? rawCompanyId
        : null;

    if (req.query.booking_id) {
      const bookingDoc = await Booking.findById(req.query.booking_id).select('company').lean();
      if (bookingDoc?.company) companyId = bookingDoc.company;
    }

    const finYear = req.query.financial_year || '';
    const [next_lr_no, next_lr_entry_no] = await Promise.all([
      peekNextSequence('LR', 'LR', companyId),
      peekNextLREntryNumber(companyId, finYear),
    ]);

    return ApiResponse.success(
      res,
      { next_lr_no, next_lr_entry_no, mode: 'AUTO' },
      'Next LR number preview fetched'
    );
  } catch (error) {
    next(error);
  }
};

export default {
  createLR,
  getLRs,
  getLRStats,
  getNextLRNumberPreview,
  getLRById,
  updateLR,
  updateLRStatus,
  downloadLRPdf,
  uploadPOD,
  adminUnlockLR,
  adminLockLR,
};
