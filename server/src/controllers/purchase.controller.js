import mongoose from 'mongoose';
import purchaseService from '../services/purchase.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';

export const createPurchase = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.body.company;
    if (!rawCompanyId || !mongoose.Types.ObjectId.isValid(rawCompanyId)) {
      throw ApiError.badRequest('Operating transport company context is required to create a purchase record.');
    }
    const purchase = await purchaseService.createPurchase(
      { ...req.body, company: new mongoose.Types.ObjectId(rawCompanyId) },
      req.user?._id
    );
    return ApiResponse.created(res, purchase, 'Purchase record created successfully');
  } catch (error) {
    next(error);
  }
};

export const getPurchases = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    const companyId =
      rawCompanyId && rawCompanyId !== 'undefined' && rawCompanyId !== 'null'
        ? rawCompanyId
        : undefined;

    const result = await purchaseService.getPurchases(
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

export const getPurchaseStats = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    const stats = await purchaseService.getPurchaseStats(rawCompanyId);
    return ApiResponse.success(res, stats, 'Purchase stats retrieved successfully');
  } catch (error) {
    next(error);
  }
};

export const getPurchaseById = async (req, res, next) => {
  try {
    const doc = await purchaseService.getPurchaseById(req.params.id);
    return ApiResponse.success(res, doc, 'Purchase record retrieved successfully');
  } catch (error) {
    next(error);
  }
};

export const updatePurchase = async (req, res, next) => {
  try {
    const updated = await purchaseService.updatePurchase(req.params.id, req.body);
    return ApiResponse.success(res, updated, 'Purchase record updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deletePurchase = async (req, res, next) => {
  try {
    const result = await purchaseService.deletePurchase(req.params.id);
    return ApiResponse.success(res, result, 'Purchase record deleted successfully');
  } catch (error) {
    next(error);
  }
};

export default {
  createPurchase,
  getPurchases,
  getPurchaseStats,
  getPurchaseById,
  updatePurchase,
  deletePurchase,
};

