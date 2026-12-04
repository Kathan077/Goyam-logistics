import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { DriverMaster } from '../models/DriverMaster.model.js';
import { normalizeYearDocsArray } from '../models/sharedDocSchema.js';
import {
  resolveOwnerCompanyFields,
  syncFromDriverSave,
  syncDriverExpiryFromDocs,
  upsertMasterYearDocument,
  deleteMasterYearDocument,
  removeDiskDocFile,
} from '../services/fleetLinkSync.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const driverDocsDir = path.resolve(__dirname, '../../uploads/driver-docs');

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

    const companyMeta = await resolveOwnerCompanyFields(req.body.owner_company);
    const docs = normalizeYearDocsArray(req.body.documents);

    const payload = {
      ...req.body,
      licence_number: cleanLicence,
      owner_company: companyMeta.owner_company,
      owner_company_name: companyMeta.owner_company_name,
      assigned_vehicle_id:
        req.body.assigned_vehicle_id && mongoose.Types.ObjectId.isValid(String(req.body.assigned_vehicle_id))
          ? req.body.assigned_vehicle_id
          : null,
      documents: docs,
    };
    syncDriverExpiryFromDocs(payload);

    const driver = await DriverMaster.create(payload);
    const synced = await syncFromDriverSave(driver, payload.assigned_vehicle_id, payload.assigned_vehicle);
    return ApiResponse.created(res, synced, 'Driver registered successfully');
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
        { owner_company_name: searchRegex },
      ];
    }

    const [drivers, total] = await Promise.all([
      DriverMaster.find(query)
        .populate('assigned_vehicle_id', 'vehicle_number truck_size type owner_company owner_company_name owner_company_code')
        .populate('owner_company', 'name code type gstin state phone address')
        .sort({ name: 1 })
        .skip(skip)
        .limit(limit),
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
    const driver = await DriverMaster.findById(req.params.id)
      .populate('assigned_vehicle_id', 'vehicle_number truck_size type owner_company owner_company_name owner_company_code')
      .populate('owner_company', 'name code type gstin state phone address');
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
    const existingDriver = await DriverMaster.findById(req.params.id);
    if (!existingDriver) {
      throw ApiError.notFound('Driver not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    const payload = { ...req.body };
    if (payload.licence_number) {
      const cleanLicence = payload.licence_number.trim().toUpperCase();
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
      payload.licence_number = cleanLicence;
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'owner_company')) {
      const meta = await resolveOwnerCompanyFields(payload.owner_company);
      payload.owner_company = meta.owner_company;
      payload.owner_company_name = meta.owner_company_name;
    }
    if (Array.isArray(payload.documents)) {
      payload.documents = normalizeYearDocsArray(payload.documents);
      syncDriverExpiryFromDocs(payload);
    }

    const hasVehIdProp = Object.prototype.hasOwnProperty.call(payload, 'assigned_vehicle_id');
    const hasVehPlateProp = Object.prototype.hasOwnProperty.call(payload, 'assigned_vehicle');
    if (hasVehIdProp && (!payload.assigned_vehicle_id || !mongoose.Types.ObjectId.isValid(String(payload.assigned_vehicle_id)))) {
      payload.assigned_vehicle_id = null;
    }

    const driver = await DriverMaster.findByIdAndUpdate(req.params.id, payload, {
      new: true,
      runValidators: true,
    });

    const targetVehId = hasVehIdProp ? payload.assigned_vehicle_id : driver.assigned_vehicle_id;
    const targetVehPlate = hasVehPlateProp ? payload.assigned_vehicle : driver.assigned_vehicle;
    const synced = await syncFromDriverSave(driver, targetVehId, targetVehPlate);

    return ApiResponse.success(res, synced, 'Driver updated successfully');
  } catch (error) {
    next(error);
  }
};

export const uploadDriverDocument = async (req, res, next) => {
  try {
    const driver = await DriverMaster.findById(req.params.id);
    if (!driver) {
      if (req.file?.path) removeDiskDocFile(driverDocsDir, req.file.path);
      throw ApiError.notFound('Driver not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    if (!req.file && !req.body.file_url && !req.body.doc_id) {
      throw ApiError.badRequest('Please upload a document file or select an existing document.', ERROR_CODES.VALIDATION_ERROR);
    }

    await upsertMasterYearDocument({
      docRecord: driver,
      body: req.body,
      file: req.file,
      docsDir: driverDocsDir,
      urlPrefix: '/uploads/driver-docs',
      onSyncExpiries: syncDriverExpiryFromDocs,
    });

    const populated = await DriverMaster.findById(driver._id)
      .populate('assigned_vehicle_id', 'vehicle_number truck_size type owner_company owner_company_name owner_company_code')
      .populate('owner_company', 'name code type gstin state phone address');
    return ApiResponse.success(res, populated, 'Driver document saved successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteDriverDocument = async (req, res, next) => {
  try {
    const driver = await DriverMaster.findById(req.params.id);
    if (!driver) {
      throw ApiError.notFound('Driver not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    await deleteMasterYearDocument({
      docRecord: driver,
      docKey: req.params.docId,
      docsDir: driverDocsDir,
      onSyncExpiries: syncDriverExpiryFromDocs,
    });

    const populated = await DriverMaster.findById(driver._id)
      .populate('assigned_vehicle_id', 'vehicle_number truck_size type owner_company owner_company_name owner_company_code')
      .populate('owner_company', 'name code type gstin state phone address');
    return ApiResponse.success(res, populated, 'Driver document removed successfully');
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
  uploadDriverDocument,
  deleteDriverDocument,
  deleteDriver,
};
