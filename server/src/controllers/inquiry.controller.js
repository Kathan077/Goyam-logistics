import mongoose from 'mongoose';
import inquiryService from '../services/inquiry.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';

export const createInquiry = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.body.company;
    if (!rawCompanyId || !mongoose.Types.ObjectId.isValid(rawCompanyId)) {
      throw ApiError.badRequest('Operating transport company context is required to create an inquiry.');
    }
    const companyId = new mongoose.Types.ObjectId(rawCompanyId);

    const inquiry = await inquiryService.createInquiry(
      { ...req.body, company: companyId },
      req.user?._id
    );
    return ApiResponse.created(res, inquiry, 'Inquiry created successfully');
  } catch (error) {
    next(error);
  }
};

export const getInquiries = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    const companyId =
      rawCompanyId && rawCompanyId !== 'undefined' && rawCompanyId !== 'null'
        ? rawCompanyId
        : undefined;

    const result = await inquiryService.getInquiries(
      { ...req.query, ...(companyId ? { company: companyId } : {}) },
      { page: req.query.page, limit: req.query.limit }
    );

    return ApiResponse.paginated(res, result.items, {
      page: result.page,
      limit: result.limit,
      total: result.total,
      totalPages: result.totalPages,
    });
  } catch (error) {
    next(error);
  }
};

export const getInquiryStats = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    const stats = await inquiryService.getInquiryStats(rawCompanyId);
    return ApiResponse.success(res, stats, 'Inquiry stats retrieved successfully');
  } catch (error) {
    next(error);
  }
};

export const getInquiryById = async (req, res, next) => {
  try {
    const doc = await inquiryService.getInquiryById(req.params.id);
    return ApiResponse.success(res, doc, 'Inquiry retrieved successfully');
  } catch (error) {
    next(error);
  }
};

export const updateInquiry = async (req, res, next) => {
  try {
    const updated = await inquiryService.updateInquiry(req.params.id, req.body);
    return ApiResponse.success(res, updated, 'Inquiry updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteInquiry = async (req, res, next) => {
  try {
    const result = await inquiryService.deleteInquiry(req.params.id);
    return ApiResponse.success(res, result, 'Inquiry deleted successfully');
  } catch (error) {
    next(error);
  }
};

export const convertInquiryToBooking = async (req, res, next) => {
  try {
    const result = await inquiryService.convertToBooking(
      req.params.id,
      req.body || {},
      req.user?._id
    );
    return ApiResponse.created(res, result, 'Inquiry successfully converted to Booking');
  } catch (error) {
    next(error);
  }
};

export default {
  createInquiry,
  getInquiries,
  getInquiryStats,
  getInquiryById,
  updateInquiry,
  deleteInquiry,
  convertInquiryToBooking,
};

