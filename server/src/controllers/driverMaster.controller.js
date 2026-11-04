import { DriverMaster } from '../models/DriverMaster.model.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

export const createDriver = async (req, res, next) => {
  try {
    const rawLicence = req.body.licence_number;
    if (!rawLicence || typeof rawLicence !== 'string' || !rawLicence.trim()) {
      throw ApiError.badRequest('Driver licence number is required.');
    }
    const cleanLicence = rawLicence.trim().toUpperCase();
    const existing = await DriverMaster.findOne({ licence_number: cleanLicence });
    if (existing) {
      throw ApiError.conflict(`Driver with licence ${cleanLicence} already exists.`, ERROR_CODES.DUPLICATE_MASTER_ENTRY);
    }

    const driver = await DriverMaster.create({
      ...req.body,
      licence_number: cleanLicence,
    });
    return ApiResponse.created(res, driver, 'Driver registered successfully');
  } catch (error) {
    next(error);
  }
};

export const getDrivers = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const query = {};
    if (req.query.isActive !== undefined && req.query.isActive !== 'ALL') {
      query.isActive = req.query.isActive === 'true' || req.query.isActive === true;
    }

    if (req.query.status && req.query.status !== 'ALL') {
      if (req.query.status === 'EXPIRING') {
        const now = new Date();
        const thirtyDaysLater = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        query.licence_expiry = { $gte: now, $lte: thirtyDaysLater };
      } else if (req.query.status === 'EXPIRED') {
        query.licence_expiry = { $lt: new Date() };
      } else {
        query.status = req.query.status;
      }
    }

    if (req.query.carrier_type && req.query.carrier_type !== 'ALL') {
      query.carrier_type = req.query.carrier_type;
    }

    if (req.query.search && req.query.search.trim()) {
      const searchRegex = new RegExp(req.query.search.trim(), 'i');
      query.$or = [
        { name: searchRegex },
        { mobile: searchRegex },
        { licence_number: searchRegex },
        { assigned_vehicle: searchRegex },
      ];
    }

    const [drivers, total] = await Promise.all([
      DriverMaster.find(query).sort({ name: 1 }).skip(skip).limit(limit),
      DriverMaster.countDocuments(query),
    ]);

    return ApiResponse.paginated(res, drivers, { page, limit, total, totalPages: Math.ceil(total / limit) || 1 });
  } catch (error) {
    next(error);
  }
};

export const getDriverStats = async (req, res, next) => {
  try {
    const now = new Date();
    const thirtyDaysLater = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const [total, active, onTrip, expiringSoon, expired] = await Promise.all([
      DriverMaster.countDocuments({}),
      DriverMaster.countDocuments({ isActive: true }),
      DriverMaster.countDocuments({ status: 'ON_TRIP', isActive: true }),
      DriverMaster.countDocuments({
        isActive: true,
        licence_expiry: { $gte: now, $lte: thirtyDaysLater },
      }),
      DriverMaster.countDocuments({
        isActive: true,
        licence_expiry: { $lt: now },
      }),
    ]);

    return ApiResponse.success(
      res,
      {
        total,
        active,
        onTrip,
        available: Math.max(0, active - onTrip),
        expiringSoon,
        expired,
        complianceAlerts: expiringSoon + expired,
      },
      'Driver statistics fetched successfully'
    );
  } catch (error) {
    next(error);
  }
};

export const getDriverById = async (req, res, next) => {
  try {
    const driver = await DriverMaster.findById(req.params.id);
    if (!driver) {
      throw ApiError.notFound('Driver not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    return ApiResponse.success(res, driver, 'Driver fetched successfully');
  } catch (error) {
    next(error);
  }
};

export const updateDriver = async (req, res, next) => {
  try {
    if (req.body.licence_number) {
      const cleanLicence = req.body.licence_number.trim().toUpperCase();
      const existing = await DriverMaster.findOne({
        _id: { $ne: req.params.id },
        licence_number: cleanLicence,
      });
      if (existing) {
        throw ApiError.conflict(
          `Another driver with licence ${cleanLicence} already exists.`,
          ERROR_CODES.DUPLICATE_MASTER_ENTRY
        );
      }
      req.body.licence_number = cleanLicence;
    }

    const driver = await DriverMaster.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!driver) {
      throw ApiError.notFound('Driver not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    return ApiResponse.success(res, driver, 'Driver updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteDriver = async (req, res, next) => {
  try {
    const driver = await DriverMaster.findById(req.params.id);
    if (!driver) {
      throw ApiError.notFound('Driver not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    driver.isActive = !driver.isActive;
    await driver.save();
    return ApiResponse.success(res, driver, `Driver ${driver.isActive ? 'activated' : 'deactivated'} successfully`);
  } catch (error) {
    next(error);
  }
};

export default {
  createDriver,
  getDrivers,
  getDriverStats,
  getDriverById,
  updateDriver,
  deleteDriver,
};
