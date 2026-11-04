import { DistanceMaster } from '../models/DistanceMaster.model.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

export const createDistance = async (req, res, next) => {
  try {
    const existing = await DistanceMaster.findOne({
      from_location: req.body.from_location.trim(),
      to_location: req.body.to_location.trim(),
    });
    if (existing) {
      throw ApiError.conflict('Distance entry for this route already exists.', ERROR_CODES.DUPLICATE_MASTER_ENTRY);
    }

    const distance = await DistanceMaster.create(req.body);
    return ApiResponse.created(res, distance, 'Distance entry created successfully');
  } catch (error) {
    next(error);
  }
};

export const getDistances = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const query = {};
    if (req.query.isActive !== undefined) {
      query.isActive = req.query.isActive === 'true' || req.query.isActive === true;
    }

    if (req.query.search && req.query.search.trim()) {
      const searchRegex = new RegExp(req.query.search.trim(), 'i');
      query.$or = [{ from_location: searchRegex }, { to_location: searchRegex }];
    }

    const [distances, total] = await Promise.all([
      DistanceMaster.find(query).sort({ from_location: 1 }).skip(skip).limit(limit),
      DistanceMaster.countDocuments(query),
    ]);

    return ApiResponse.paginated(res, distances, { page, limit, total, totalPages: Math.ceil(total / limit) });
  } catch (error) {
    next(error);
  }
};

export const getDistanceById = async (req, res, next) => {
  try {
    const distance = await DistanceMaster.findById(req.params.id);
    if (!distance) {
      throw ApiError.notFound('Distance record not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    return ApiResponse.success(res, distance, 'Distance record fetched successfully');
  } catch (error) {
    next(error);
  }
};

export const updateDistance = async (req, res, next) => {
  try {
    const distance = await DistanceMaster.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!distance) {
      throw ApiError.notFound('Distance record not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    return ApiResponse.success(res, distance, 'Distance record updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteDistance = async (req, res, next) => {
  try {
    const distance = await DistanceMaster.findById(req.params.id);
    if (!distance) {
      throw ApiError.notFound('Distance record not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    distance.isActive = !distance.isActive;
    await distance.save();
    return ApiResponse.success(res, distance, `Distance record ${distance.isActive ? 'activated' : 'deactivated'} successfully`);
  } catch (error) {
    next(error);
  }
};

/**
 * Bidirectional route lookup endpoint for auto-populating distance in LR form
 */
export const lookupDistance = async (req, res, next) => {
  try {
    const { from, to } = req.query;
    if (!from || !to) {
      throw ApiError.badRequest('Both origin (from) and destination (to) query parameters are required.');
    }

    const record = await DistanceMaster.findDistanceBetween(from, to);
    return ApiResponse.success(
      res,
      record,
      record ? 'Standard distance found' : 'No predefined standard distance found for this route'
    );
  } catch (error) {
    next(error);
  }
};

export default {
  createDistance,
  getDistances,
  getDistanceById,
  updateDistance,
  deleteDistance,
  lookupDistance,
};
