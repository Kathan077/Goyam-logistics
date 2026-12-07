import mongoose from 'mongoose';
import inquiryService from '../services/inquiry.service.js';
import { Inquiry } from '../models/Inquiry.model.js';
import { generateQuotationPdf } from '../services/pdfGenerator.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';

export const getNextQuotationPreview = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    const companyId =
      rawCompanyId && rawCompanyId !== 'undefined' && rawCompanyId !== 'null'
        ? rawCompanyId
        : null;
    const preview = await inquiryService.getNextQuotationPreview(companyId);
    return ApiResponse.success(res, preview, 'Quotation preview retrieved successfully');
  } catch (error) {
    next(error);
  }
};

export const createInquiry = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.body.company;
    if (!rawCompanyId || !mongoose.Types.ObjectId.isValid(rawCompanyId)) {
      throw ApiError.badRequest('Operating transport company context is required to create an inquiry.');
    }
    const companyId = new mongoose.Types.ObjectId(rawCompanyId);

    const canManageRates =
      req.user?.role === 'ADMIN' ||
      req.user?.role === 'ACCOUNTS' ||
      req.user?.permissions?.admin_controls?.can_manage_quotations === true;
    const payload = { ...req.body, company: companyId };
    if (payload.is_active_rate_card && !canManageRates) {
      payload.is_active_rate_card = false;
    }

    const inquiry = await inquiryService.createInquiry(payload, req.user?._id);
    if (inquiry.is_active_rate_card && inquiry.customer) {
      await Inquiry.updateMany(
        {
          _id: { $ne: inquiry._id },
          customer: inquiry.customer,
          operation_type: inquiry.operation_type,
          container_size: inquiry.container_size,
          is_active_rate_card: true,
        },
        { $set: { is_active_rate_card: false, superseded_by: inquiry._id } }
      );
    }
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
    const canManageRates =
      req.user?.role === 'ADMIN' ||
      req.user?.role === 'ACCOUNTS' ||
      req.user?.permissions?.admin_controls?.can_manage_quotations === true;

    const existing = await Inquiry.findById(req.params.id).lean();
    if (!existing) throw ApiError.notFound('Quotation / Inquiry not found.');

    const payload = { ...req.body };
    if (
      payload.is_active_rate_card !== undefined &&
      payload.is_active_rate_card !== existing.is_active_rate_card &&
      !canManageRates
    ) {
      throw ApiError.forbidden('Only Admin or authorized Managers can activate/deactivate Customer Rate Agreements.');
    }

    const updated = await inquiryService.updateInquiry(req.params.id, payload);
    if (updated?.is_active_rate_card && updated?.customer) {
      await Inquiry.updateMany(
        {
          _id: { $ne: updated._id },
          customer: updated.customer,
          operation_type: updated.operation_type,
          container_size: updated.container_size,
          is_active_rate_card: true,
        },
        { $set: { is_active_rate_card: false, superseded_by: updated._id } }
      );
    }
    return ApiResponse.success(res, updated, 'Inquiry updated successfully');
  } catch (error) {
    next(error);
  }
};

export const matchCustomerRateCard = async (req, res, next) => {
  try {
    const customerId = req.query.customerId || req.query.customer;
    const { from, to } = req.query;
    const containerSize = req.query.containerSize || req.query.container_size;
    const operationType = req.query.operationType || req.query.operation_type;
    if (!customerId || !mongoose.Types.ObjectId.isValid(String(customerId))) {
      return ApiResponse.success(res, null, 'No customer specified');
    }
    const now = new Date();
    const q = {
      customer: new mongoose.Types.ObjectId(String(customerId)),
      $or: [{ is_active_rate_card: true }, { status: 'Quoted' }, { status: 'Converted' }],
    };
    if (operationType) q.operation_type = operationType;
    if (containerSize && containerSize !== 'Loose') q.container_size = containerSize;

    const candidates = await Inquiry.find(q)
      .sort({ is_active_rate_card: -1, createdAt: -1 })
      .limit(20)
      .lean();

    const norm = (s) => String(s || '').trim().toLowerCase();
    const fromN = norm(from);
    const toN = norm(to);

    let best = candidates.find((c) => {
      if (c.rate_valid_to && new Date(c.rate_valid_to) < now) return false;
      const cFrom = norm(c.empty_start_location || c.loaded_pickup_location || c.pickup_location);
      const cTo = norm(c.loaded_container_drop_location || c.drop_location);
      const fromMatch = !fromN || !cFrom || cFrom.includes(fromN) || fromN.includes(cFrom);
      const toMatch = !toN || !cTo || cTo.includes(toN) || toN.includes(cTo);
      return fromMatch && toMatch;
    });

    if (!best) {
      best = candidates.find((c) => c.is_active_rate_card && (!c.rate_valid_to || new Date(c.rate_valid_to) >= now)) || null;
    }

    return ApiResponse.success(res, best, best ? 'Matching rate card found' : 'No matching active quotation found');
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

export const downloadQuotationPdf = async (req, res, next) => {
  try {
    const doc = await inquiryService.getInquiryById(req.params.id);
    const companyDoc = await inquiryService.getInquiryCompanyDoc(doc.company);
    const pdfBuffer = await generateQuotationPdf(doc.toObject ? doc.toObject() : doc, companyDoc);
    const fileTag = String(doc.quotation_no || doc.inquiry_no || 'QUOTATION').replace(/[^a-zA-Z0-9_-]/g, '_');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Quotation_${fileTag}.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
};

export default {
  getNextQuotationPreview,
  createInquiry,
  getInquiries,
  getInquiryStats,
  getInquiryById,
  updateInquiry,
  matchCustomerRateCard,
  deleteInquiry,
  convertInquiryToBooking,
  downloadQuotationPdf,
};

