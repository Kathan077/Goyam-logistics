import mongoose from 'mongoose';
import bookingService from '../services/booking.service.js';
import { peekNextSequence, peekNextEntryNumber } from '../services/numberSequence.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';

/**
 * Create a new booking (Draft or Confirmed)
 */
export const createBooking = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.body.company;
    if (!rawCompanyId || !mongoose.Types.ObjectId.isValid(rawCompanyId)) {
      throw ApiError.badRequest('Operating transport company context is required to create a booking.');
    }
    const companyId = new mongoose.Types.ObjectId(rawCompanyId);

    const { booking, warning } = await bookingService.createBooking(
      { ...req.body, company: companyId },
      req.user._id
    );
    return ApiResponse.created(
      res,
      booking,
      warning ? `Booking created with warning: ${warning}` : 'Booking created successfully',
      { warning: warning || null }
    );
  } catch (error) {
    next(error);
  }
};

/**
 * Get paginated bookings with filters
 */
export const getBookings = async (req, res, next) => {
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
    const result = await bookingService.getBookings(filters, {
      page: req.query.page,
      limit: req.query.limit,
    });
    return ApiResponse.paginated(res, result.bookings, {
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
 * Get dashboard booking counters & statistics
 */
export const getBookingStats = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    const companyId =
      rawCompanyId && rawCompanyId !== 'undefined' && rawCompanyId !== 'null'
        ? rawCompanyId
        : undefined;

    const stats = await bookingService.getBookingStats(companyId);
    return ApiResponse.success(res, stats, 'Booking statistics fetched successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Get single booking by ID
 */
export const getBookingById = async (req, res, next) => {
  try {
    const booking = await bookingService.getBookingById(req.params.id);
    return ApiResponse.success(res, booking, 'Booking fetched successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Confirm a draft booking (locks fields per SRS)
 */
export const confirmBooking = async (req, res, next) => {
  try {
    const booking = await bookingService.confirmBooking(req.params.id, req.user._id);
    return ApiResponse.success(res, booking, 'Booking confirmed and locked successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Update an existing booking
 */
export const updateBooking = async (req, res, next) => {
  try {
    const { booking, warning } = await bookingService.updateBooking(
      req.params.id,
      req.body,
      req.user.role,
      req.user._id,
      req.user.name || req.user.email || 'User'
    );
    return ApiResponse.success(
      res,
      booking,
      warning ? `Booking updated with warning: ${warning}` : 'Booking updated successfully',
      200,
      { warning: warning || null }
    );
  } catch (error) {
    next(error);
  }
};

/**
 * Cancel a booking (Admin only)
 */
export const cancelBooking = async (req, res, next) => {
  try {
    const { cancellation_reason } = req.body;
    const booking = await bookingService.cancelBooking(
      req.params.id,
      cancellation_reason,
      req.user.role,
      req.user._id
    );
    return ApiResponse.success(res, booking, 'Booking cancelled successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: Unlock a locked booking for modification
 */
export const adminUnlockBooking = async (req, res, next) => {
  try {
    const booking = await bookingService.adminUnlockBooking(req.params.id, req.user._id);
    return ApiResponse.success(res, booking, 'Booking unlocked by administrator');
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: Lock a booking
 */
export const adminLockBooking = async (req, res, next) => {
  try {
    const booking = await bookingService.adminLockBooking(req.params.id, req.user._id);
    return ApiResponse.success(res, booking, 'Booking locked successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Live reference duplicate check endpoint for UI forms
 */
export const checkDuplicateRef = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    const { shipping_line, ref_no, exclude_id } = req.query;
    const result = await bookingService.checkDuplicateShippingLineRef(
      shipping_line,
      ref_no,
      exclude_id || null,
      rawCompanyId || null
    );
    return ApiResponse.success(res, result, 'Duplicate check performed');
  } catch (error) {
    next(error);
  }
};

/**
 * Add a new LR / Trip to an existing Booking
 */
export const addLRToBooking = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await bookingService.addLRToBooking(id, req.body, req.user._id);
    return ApiResponse.created(res, result, 'LR added to booking successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Get all LRs linked to a specific booking
 */
export const getBookingLRs = async (req, res, next) => {
  try {
    const { id } = req.params;
    const lrs = await bookingService.getBookingLRs(id);
    return ApiResponse.success(res, lrs, 'Booking LRs fetched successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Read-only preview of the next per-company Booking No & Entry No (does not consume sequence)
 */
export const getNextBookingNumbers = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    const companyId =
      rawCompanyId && rawCompanyId !== 'undefined' && rawCompanyId !== 'null'
        ? rawCompanyId
        : null;
    const finYear = typeof req.query.financial_year === 'string' ? req.query.financial_year : '';

    const [next_booking_no, next_entry_no] = await Promise.all([
      peekNextSequence('BOOKING', 'BK', companyId),
      peekNextEntryNumber(companyId, finYear),
    ]);

    return ApiResponse.success(
      res,
      { next_booking_no, next_entry_no, mode: 'AUTO' },
      'Next booking number preview fetched'
    );
  } catch (error) {
    next(error);
  }
};

export default {
  createBooking,
  getBookings,
  getBookingStats,
  getNextBookingNumbers,
  getBookingById,
  confirmBooking,
  updateBooking,
  cancelBooking,
  adminUnlockBooking,
  adminLockBooking,
  checkDuplicateRef,
  addLRToBooking,
  getBookingLRs,
};
