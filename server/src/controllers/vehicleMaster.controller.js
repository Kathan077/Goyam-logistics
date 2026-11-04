import { VehicleMaster } from '../models/VehicleMaster.model.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

export const createVehicle = async (req, res, next) => {
  try {
    const cleanNumber = req.body.vehicle_number ? req.body.vehicle_number.trim().toUpperCase() : '';
    const existing = await VehicleMaster.findOne({ vehicle_number: cleanNumber });
    if (existing) {
      throw ApiError.conflict(`Vehicle ${cleanNumber} already exists.`, ERROR_CODES.DUPLICATE_MASTER_ENTRY);
    }

    const payload = {
      ...req.body,
      vehicle_number: cleanNumber,
      type: req.body.type || req.body.ownership_type || 'Own',
    };

    const vehicle = await VehicleMaster.create(payload);
    return ApiResponse.created(res, vehicle, 'Vehicle registered successfully');
  } catch (error) {
    next(error);
  }
};

export const getVehicles = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const query = {};
    if (req.query.type && req.query.type !== 'ALL') {
      query.type = req.query.type;
    } else if (req.query.ownership_type && req.query.ownership_type !== 'ALL') {
      query.type = req.query.ownership_type;
    }

    if (req.query.truck_size && req.query.truck_size !== 'ALL') {
      query.truck_size = req.query.truck_size;
    }

    if (req.query.isActive !== undefined && req.query.isActive !== 'ALL') {
      query.isActive = req.query.isActive === 'true' || req.query.isActive === true;
    }

    if (req.query.search && req.query.search.trim()) {
      const searchRegex = new RegExp(req.query.search.trim(), 'i');
      query.$or = [{ vehicle_number: searchRegex }, { transporter_name: searchRegex }];
    }

    // Document compliance filtering
    if (req.query.compliance === 'expiring_soon') {
      const now = new Date();
      const thirtyDaysLater = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      query.$or = [
        { insurance_expiry: { $gte: now, $lte: thirtyDaysLater } },
        { fitness_expiry: { $gte: now, $lte: thirtyDaysLater } },
        { permit_expiry: { $gte: now, $lte: thirtyDaysLater } },
        { puc_expiry: { $gte: now, $lte: thirtyDaysLater } },
      ];
    } else if (req.query.compliance === 'expired') {
      const now = new Date();
      query.$or = [
        { insurance_expiry: { $lt: now } },
        { fitness_expiry: { $lt: now } },
        { permit_expiry: { $lt: now } },
        { puc_expiry: { $lt: now } },
      ];
    }

    const [vehicles, total] = await Promise.all([
      VehicleMaster.find(query).sort({ vehicle_number: 1 }).skip(skip).limit(limit),
      VehicleMaster.countDocuments(query),
    ]);

    return ApiResponse.paginated(res, vehicles, { page, limit, total, totalPages: Math.ceil(total / limit) });
  } catch (error) {
    next(error);
  }
};

export const getVehicleStats = async (req, res, next) => {
  try {
    const now = new Date();
    const thirtyDaysLater = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const [total, own, market, active, size20, size40, expiringSoon, expired] = await Promise.all([
      VehicleMaster.countDocuments({}),
      VehicleMaster.countDocuments({ type: 'Own' }),
      VehicleMaster.countDocuments({ type: 'Market' }),
      VehicleMaster.countDocuments({ isActive: true }),
      VehicleMaster.countDocuments({ truck_size: '20 ft' }),
      VehicleMaster.countDocuments({ truck_size: '40 ft' }),
      // Expiring soon: within 30 days and not expired
      VehicleMaster.countDocuments({
        isActive: true,
        $or: [
          { insurance_expiry: { $gte: now, $lte: thirtyDaysLater } },
          { fitness_expiry: { $gte: now, $lte: thirtyDaysLater } },
          { permit_expiry: { $gte: now, $lte: thirtyDaysLater } },
          { puc_expiry: { $gte: now, $lte: thirtyDaysLater } },
        ],
      }),
      // Expired: past current date
      VehicleMaster.countDocuments({
        isActive: true,
        $or: [
          { insurance_expiry: { $lt: now } },
          { fitness_expiry: { $lt: now } },
          { permit_expiry: { $lt: now } },
          { puc_expiry: { $lt: now } },
        ],
      }),
    ]);

    return ApiResponse.success(
      res,
      {
        total,
        own,
        market,
        active,
        size20,
        size40,
        expiringSoon,
        expired,
      },
      'Vehicle statistics fetched successfully'
    );
  } catch (error) {
    next(error);
  }
};

export const getVehicleById = async (req, res, next) => {
  try {
    const vehicle = await VehicleMaster.findById(req.params.id);
    if (!vehicle) {
      throw ApiError.notFound('Vehicle not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    return ApiResponse.success(res, vehicle, 'Vehicle fetched successfully');
  } catch (error) {
    next(error);
  }
};

export const updateVehicle = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    if (payload.vehicle_number) {
      payload.vehicle_number = payload.vehicle_number.trim().toUpperCase();
    }
    if (payload.ownership_type && !payload.type) {
      payload.type = payload.ownership_type;
    }

    const vehicle = await VehicleMaster.findByIdAndUpdate(req.params.id, payload, {
      new: true,
      runValidators: true,
    });
    if (!vehicle) {
      throw ApiError.notFound('Vehicle not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    return ApiResponse.success(res, vehicle, 'Vehicle updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteVehicle = async (req, res, next) => {
  try {
    const vehicle = await VehicleMaster.findById(req.params.id);
    if (!vehicle) {
      throw ApiError.notFound('Vehicle not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    vehicle.isActive = !vehicle.isActive;
    await vehicle.save();
    return ApiResponse.success(res, vehicle, `Vehicle ${vehicle.isActive ? 'activated' : 'deactivated'} successfully`);
  } catch (error) {
    next(error);
  }
};

export default {
  createVehicle,
  getVehicles,
  getVehicleStats,
  getVehicleById,
  updateVehicle,
  deleteVehicle,
};
