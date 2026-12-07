import { ShippingLineMaster } from '../models/ShippingLineMaster.model.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { safeRegex } from '../utils/regexHelper.js';

export const createShippingLine = async (req, res, next) => {
  try {
    const cleanName = String(req.body.name || '').trim();
    const cleanCode = String(req.body.code || '').trim().toUpperCase();
    const escapedName = cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const dupQuery = [{ name: new RegExp(`^${escapedName}$`, 'i') }];
    if (cleanCode) {
      dupQuery.push({ code: cleanCode });
    }
    const existing = await ShippingLineMaster.findOne({ $or: dupQuery });
    if (existing) {
      throw ApiError.conflict('Shipping Line with this code or name already exists.', ERROR_CODES.DUPLICATE_MASTER_ENTRY);
    }

    const shippingLine = await ShippingLineMaster.create({
      ...req.body,
      name: cleanName,
      code: cleanCode,
    });
    return ApiResponse.created(res, shippingLine, 'Shipping Line created successfully');
  } catch (error) {
    next(error);
  }
};

export const getShippingLines = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(2000, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const query = {};
    if (req.query.isActive !== undefined) {
      query.isActive = req.query.isActive === 'true' || req.query.isActive === true;
    }

    if (req.query.search && req.query.search.trim()) {
      const searchRegex = safeRegex(req.query.search);
      query.$or = [{ name: searchRegex }, { code: searchRegex }];
    }

    const [shippingLines, total] = await Promise.all([
      ShippingLineMaster.find(query).sort({ name: 1 }).skip(skip).limit(limit),
      ShippingLineMaster.countDocuments(query),
    ]);

    return ApiResponse.paginated(res, shippingLines, { page, limit, total, totalPages: Math.ceil(total / limit) });
  } catch (error) {
    next(error);
  }
};

export const getShippingLineById = async (req, res, next) => {
  try {
    const shippingLine = await ShippingLineMaster.findById(req.params.id);
    if (!shippingLine) {
      throw ApiError.notFound('Shipping Line not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    return ApiResponse.success(res, shippingLine, 'Shipping Line fetched successfully');
  } catch (error) {
    next(error);
  }
};

export const updateShippingLine = async (req, res, next) => {
  try {
    const shippingLine = await ShippingLineMaster.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!shippingLine) {
      throw ApiError.notFound('Shipping Line not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    return ApiResponse.success(res, shippingLine, 'Shipping Line updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteShippingLine = async (req, res, next) => {
  try {
    const shippingLine = await ShippingLineMaster.findById(req.params.id);
    if (!shippingLine) {
      throw ApiError.notFound('Shipping Line not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    shippingLine.isActive = !shippingLine.isActive;
    await shippingLine.save();
    return ApiResponse.success(res, shippingLine, `Shipping Line ${shippingLine.isActive ? 'activated' : 'deactivated'} successfully`);
  } catch (error) {
    next(error);
  }
};

export default {
  createShippingLine,
  getShippingLines,
  getShippingLineById,
  updateShippingLine,
  deleteShippingLine,
};
