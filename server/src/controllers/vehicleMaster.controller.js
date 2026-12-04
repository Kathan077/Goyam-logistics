import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { VehicleMaster } from '../models/VehicleMaster.model.js';
import { normalizeYearDocsArray } from '../models/sharedDocSchema.js';
import {
  resolveOwnerCompanyFields,
  syncFromVehicleSave,
  syncVehicleExpiryDatesFromDocs,
  upsertMasterYearDocument,
  deleteMasterYearDocument,
  removeDiskDocFile,
} from '../services/fleetLinkSync.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const vehicleDocsDir = path.resolve(__dirname, '../../uploads/vehicle-docs');

export const createVehicle = async (req, res, next) => {
  try {
    const cleanNumber = req.body.vehicle_number ? req.body.vehicle_number.trim().toUpperCase() : '';
    const existing = await VehicleMaster.findOne({ vehicle_number: cleanNumber });
    if (existing) {
      throw ApiError.conflict(`Vehicle ${cleanNumber} already exists.`, ERROR_CODES.DUPLICATE_MASTER_ENTRY);
    }

    const companyMeta = await resolveOwnerCompanyFields(req.body.owner_company);
    const docs = normalizeYearDocsArray(req.body.documents);

    const payload = {
      ...req.body,
      vehicle_number: cleanNumber,
      type: req.body.type || req.body.ownership_type || 'Own',
      ...companyMeta,
      assigned_driver:
        req.body.assigned_driver && mongoose.Types.ObjectId.isValid(String(req.body.assigned_driver))
          ? req.body.assigned_driver
          : null,
      documents: docs,
    };
    syncVehicleExpiryDatesFromDocs(payload);

    const vehicle = await VehicleMaster.create(payload);
    const synced = await syncFromVehicleSave(vehicle, payload.assigned_driver);
    return ApiResponse.created(res, synced, 'Vehicle registered successfully');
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

    if (req.query.owner_company && req.query.owner_company !== 'ALL' && mongoose.Types.ObjectId.isValid(req.query.owner_company)) {
      query.owner_company = req.query.owner_company;
    }

    if (req.query.isActive !== undefined && req.query.isActive !== 'ALL') {
      query.isActive = req.query.isActive === 'true' || req.query.isActive === true;
    }

    if (req.query.search && req.query.search.trim()) {
      const searchRegex = new RegExp(req.query.search.trim(), 'i');
      query.$or = [
        { vehicle_number: searchRegex },
        { transporter_name: searchRegex },
        { assigned_driver_name: searchRegex },
        { owner_company_name: searchRegex },
        { owner_company_code: searchRegex },
      ];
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
      VehicleMaster.find(query)
        .populate('assigned_driver', 'name mobile licence_number licence_expiry status')
        .populate('owner_company', 'name code type gstin state phone address')
        .sort({ vehicle_number: 1 })
        .skip(skip)
        .limit(limit),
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
    const vehicle = await VehicleMaster.findById(req.params.id)
      .populate('assigned_driver', 'name mobile licence_number licence_expiry status')
      .populate('owner_company', 'name code type gstin state phone address');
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
    const existingVehicle = await VehicleMaster.findById(req.params.id);
    if (!existingVehicle) {
      throw ApiError.notFound('Vehicle not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    const payload = { ...req.body };
    if (payload.vehicle_number) {
      const cleanNumber = payload.vehicle_number.trim().toUpperCase();
      const dup = await VehicleMaster.findOne({ _id: { $ne: req.params.id }, vehicle_number: cleanNumber });
      if (dup) {
        throw ApiError.conflict(`Vehicle ${cleanNumber} already exists.`, ERROR_CODES.DUPLICATE_MASTER_ENTRY);
      }
      payload.vehicle_number = cleanNumber;
    }
    if (payload.ownership_type && !payload.type) {
      payload.type = payload.ownership_type;
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'owner_company')) {
      Object.assign(payload, await resolveOwnerCompanyFields(payload.owner_company));
    }
    if (Array.isArray(payload.documents)) {
      payload.documents = normalizeYearDocsArray(payload.documents);
      syncVehicleExpiryDatesFromDocs(payload);
    }

    const hasDriverUpdate = Object.prototype.hasOwnProperty.call(payload, 'assigned_driver');
    const requestedDriverId = hasDriverUpdate ? payload.assigned_driver : existingVehicle.assigned_driver;
    if (hasDriverUpdate && (!payload.assigned_driver || !mongoose.Types.ObjectId.isValid(String(payload.assigned_driver)))) {
      payload.assigned_driver = null;
      payload.assigned_driver_name = '';
      payload.assigned_driver_mobile = '';
    }

    const vehicle = await VehicleMaster.findByIdAndUpdate(req.params.id, payload, {
      new: true,
      runValidators: true,
    });

    const synced = await syncFromVehicleSave(vehicle, requestedDriverId);
    return ApiResponse.success(res, synced, 'Vehicle updated successfully');
  } catch (error) {
    next(error);
  }
};

export const uploadVehicleDocument = async (req, res, next) => {
  try {
    const vehicle = await VehicleMaster.findById(req.params.id);
    if (!vehicle) {
      if (req.file?.path) removeDiskDocFile(vehicleDocsDir, req.file.path);
      throw ApiError.notFound('Vehicle not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    if (!req.file && !req.body.file_url && !req.body.doc_id) {
      throw ApiError.badRequest('Please upload a document file or select an existing document.', ERROR_CODES.VALIDATION_ERROR);
    }

    await upsertMasterYearDocument({
      docRecord: vehicle,
      body: req.body,
      file: req.file,
      docsDir: vehicleDocsDir,
      urlPrefix: '/uploads/vehicle-docs',
      onSyncExpiries: syncVehicleExpiryDatesFromDocs,
    });

    const populated = await VehicleMaster.findById(vehicle._id)
      .populate('assigned_driver', 'name mobile licence_number licence_expiry status')
      .populate('owner_company', 'name code type gstin state phone address');
    return ApiResponse.success(res, populated, 'Vehicle document saved successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteVehicleDocument = async (req, res, next) => {
  try {
    const vehicle = await VehicleMaster.findById(req.params.id);
    if (!vehicle) {
      throw ApiError.notFound('Vehicle not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    await deleteMasterYearDocument({
      docRecord: vehicle,
      docKey: req.params.docId,
      docsDir: vehicleDocsDir,
      onSyncExpiries: syncVehicleExpiryDatesFromDocs,
    });

    const populated = await VehicleMaster.findById(vehicle._id)
      .populate('assigned_driver', 'name mobile licence_number licence_expiry status')
      .populate('owner_company', 'name code type gstin state phone address');
    return ApiResponse.success(res, populated, 'Vehicle document removed successfully');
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
  uploadVehicleDocument,
  deleteVehicleDocument,
  deleteVehicle,
};
