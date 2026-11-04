import { LocationMaster } from '../models/LocationMaster.model.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

export const createLocation = async (req, res, next) => {
  try {
    const existing = await LocationMaster.findOne({
      name: req.body.name.trim(),
      city: req.body.city.trim(),
    });
    if (existing) {
      throw ApiError.conflict('Location with this name and city already exists.', ERROR_CODES.DUPLICATE_MASTER_ENTRY);
    }

    const location = await LocationMaster.create(req.body);
    return ApiResponse.created(res, location, 'Location registered successfully');
  } catch (error) {
    next(error);
  }
};

export const getLocations = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const query = {};
    if (req.query.type) query.type = req.query.type;
    if (req.query.city) query.city = new RegExp(req.query.city.trim(), 'i');
    if (req.query.isActive !== undefined) {
      query.isActive = req.query.isActive === 'true' || req.query.isActive === true;
    }

    if (req.query.search && req.query.search.trim()) {
      const searchRegex = new RegExp(req.query.search.trim(), 'i');
      query.$or = [{ name: searchRegex }, { city: searchRegex }, { state: searchRegex }];
    }

    const [locations, total] = await Promise.all([
      LocationMaster.find(query).sort({ name: 1 }).skip(skip).limit(limit),
      LocationMaster.countDocuments(query),
    ]);

    return ApiResponse.paginated(res, locations, { page, limit, total, totalPages: Math.ceil(total / limit) });
  } catch (error) {
    next(error);
  }
};

export const getLocationById = async (req, res, next) => {
  try {
    const location = await LocationMaster.findById(req.params.id);
    if (!location) {
      throw ApiError.notFound('Location not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    return ApiResponse.success(res, location, 'Location fetched successfully');
  } catch (error) {
    next(error);
  }
};

export const updateLocation = async (req, res, next) => {
  try {
    const location = await LocationMaster.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!location) {
      throw ApiError.notFound('Location not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    return ApiResponse.success(res, location, 'Location updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteLocation = async (req, res, next) => {
  try {
    const location = await LocationMaster.findById(req.params.id);
    if (!location) {
      throw ApiError.notFound('Location not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    location.isActive = !location.isActive;
    await location.save();
    return ApiResponse.success(res, location, `Location ${location.isActive ? 'activated' : 'deactivated'} successfully`);
  } catch (error) {
    next(error);
  }
};

export default {
  createLocation,
  getLocations,
  getLocationById,
  updateLocation,
  deleteLocation,
};
