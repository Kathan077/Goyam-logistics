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
  normalizeDriverBankAccounts,
  normalizeDriverMobiles,
} from '../services/fleetLinkSync.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { safeRegex } from '../utils/regexHelper.js';
import { Company } from '../models/Company.model.js';
import { generateDriverDossierPdf } from '../services/pdfGenerator.service.js';
import {
  getNextDriverId,
  peekNextDriverId,
  isAutoSequenceInput,
  saveWithAutoSequenceRetry,
} from '../services/numberSequence.service.js';

const getHighestExistingDriverSeq = async () => {
  const rows = await DriverMaster.find({ driver_id: /^DRV-\d+$/i })
    .select('driver_id')
    .lean();
  let maxSeq = 0;
  for (const r of rows) {
    const num = parseInt(String(r.driver_id || '').replace(/^DRV-/i, ''), 10);
    if (!isNaN(num) && num > maxSeq) maxSeq = num;
  }
  return maxSeq;
};

const backfillMissingDriverIds = async () => {
  const missingDrivers = await DriverMaster.find({
    $or: [{ driver_id: { $exists: false } }, { driver_id: '' }, { driver_id: null }],
  })
    .sort({ createdAt: 1, _id: 1 })
    .select('_id driver_id');

  if (missingDrivers.length === 0) return;

  let highest = await getHighestExistingDriverSeq();
  for (const drv of missingDrivers) {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const nextId = await getNextDriverId(highest);
        const numeric = parseInt(nextId.replace(/^DRV-/i, ''), 10);
        if (!isNaN(numeric) && numeric > highest) highest = numeric;
        await DriverMaster.updateOne({ _id: drv._id }, { $set: { driver_id: nextId } });
        break;
      } catch (err) {
        if (err?.code === 11000 && attempt < 4) continue;
        throw err;
      }
    }
  }
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const driverDocsDir = path.resolve(__dirname, '../../uploads/driver-docs');

export const getNextDriverIdPreview = async (req, res, next) => {
  try {
    const missingCount = await DriverMaster.countDocuments({
      $or: [{ driver_id: { $exists: false } }, { driver_id: '' }, { driver_id: null }],
    });
    if (missingCount > 0) {
      await backfillMissingDriverIds();
    }
    const highest = await getHighestExistingDriverSeq();
    const nextDriverId = await peekNextDriverId(highest);
    return ApiResponse.success(res, { nextDriverId }, 'Next driver ID preview fetched');
  } catch (error) {
    next(error);
  }
};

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

    const isAutoId = isAutoSequenceInput(req.body.driver_id);
    const manualDriverId = isAutoId ? '' : String(req.body.driver_id).trim().toUpperCase();
    if (!isAutoId) {
      const dupId = await DriverMaster.findOne({ driver_id: manualDriverId }).select('_id').lean();
      if (dupId) {
        throw ApiError.conflict(`Driver ID '${manualDriverId}' already exists.`, ERROR_CODES.DUPLICATE_MASTER_ENTRY);
      }
    }

    const payload = {
      ...req.body,
      joining_date: req.body.joining_date || null,
      leaving_date: req.body.leaving_date || null,
      vehicle_assigned_from: req.body.vehicle_assigned_from || null,
      licence_number: cleanLicence,
      owner_company: companyMeta.owner_company,
      owner_company_name: companyMeta.owner_company_name,
      assigned_vehicle_id:
        req.body.assigned_vehicle_id && mongoose.Types.ObjectId.isValid(String(req.body.assigned_vehicle_id))
          ? req.body.assigned_vehicle_id
          : null,
      documents: docs,
    };
    delete payload.driver_id;
    normalizeDriverBankAccounts(payload);
    normalizeDriverMobiles(payload);
    syncDriverExpiryFromDocs(payload);

    let driver;
    if (isAutoId) {
      const highestSeq = await getHighestExistingDriverSeq();
      driver = await saveWithAutoSequenceRetry({
        uniqueField: 'driver_id',
        generateNextFn: () => getNextDriverId(highestSeq),
        buildDocument: (seqId) => new DriverMaster({ ...payload, driver_id: seqId }),
      });
    } else {
      driver = await DriverMaster.create({ ...payload, driver_id: manualDriverId });
    }

    const synced = await syncFromDriverSave(driver, payload.assigned_vehicle_id, payload.assigned_vehicle, req.body.vehicle_assigned_from);
    return ApiResponse.created(res, synced, 'Driver registered successfully');
  } catch (error) {
    next(error);
  }
};

export const getDrivers = async (req, res, next) => {
  try {
    const missingCount = await DriverMaster.countDocuments({
      $or: [{ driver_id: { $exists: false } }, { driver_id: '' }, { driver_id: null }],
    });
    if (missingCount > 0) {
      await backfillMissingDriverIds();
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(2000, parseInt(req.query.limit, 10) || 50));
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
      const searchRegex = safeRegex(req.query.search);
      query.$or = [
        { driver_id: searchRegex },
        { name: searchRegex },
        { mobile: searchRegex },
        { 'mobile_numbers.number': searchRegex },
        { licence_number: searchRegex },
        { assigned_vehicle: searchRegex },
        { owner_company_name: searchRegex },
      ];
    }

    const [drivers, total] = await Promise.all([
      DriverMaster.find(query)
        .populate('assigned_vehicle_id', 'vehicle_number truck_size type owner_company owner_company_name owner_company_code owner_company_gstin owner_details transporter_name insurance_expiry fitness_expiry permit_expiry puc_expiry documents driver_assigned_from')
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
      .populate('assigned_vehicle_id', 'vehicle_number truck_size type owner_company owner_company_name owner_company_code owner_company_gstin owner_details transporter_name insurance_expiry fitness_expiry permit_expiry puc_expiry documents driver_assigned_from')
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
    if (Object.prototype.hasOwnProperty.call(payload, 'joining_date') && !payload.joining_date) {
      payload.joining_date = null;
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'leaving_date') && !payload.leaving_date) {
      payload.leaving_date = null;
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'vehicle_assigned_from') && !payload.vehicle_assigned_from) {
      payload.vehicle_assigned_from = null;
    }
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

    if (Object.prototype.hasOwnProperty.call(payload, 'driver_id')) {
      if (isAutoSequenceInput(payload.driver_id)) {
        if (!existingDriver.driver_id) {
          const highestSeq = await getHighestExistingDriverSeq();
          payload.driver_id = await getNextDriverId(highestSeq);
        } else {
          delete payload.driver_id;
        }
      } else {
        const cleanId = String(payload.driver_id).trim().toUpperCase();
        const dupId = await DriverMaster.findOne({ _id: { $ne: req.params.id }, driver_id: cleanId }).select('_id').lean();
        if (dupId) {
          throw ApiError.conflict(`Driver ID '${cleanId}' is already assigned to another driver.`, ERROR_CODES.DUPLICATE_MASTER_ENTRY);
        }
        payload.driver_id = cleanId;
      }
    } else if (!existingDriver.driver_id) {
      const highestSeq = await getHighestExistingDriverSeq();
      payload.driver_id = await getNextDriverId(highestSeq);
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
    if (
      Array.isArray(payload.bank_accounts) ||
      Object.prototype.hasOwnProperty.call(payload, 'bank_name') ||
      Object.prototype.hasOwnProperty.call(payload, 'bank_account_no') ||
      Object.prototype.hasOwnProperty.call(payload, 'upi_id')
    ) {
      normalizeDriverBankAccounts(payload);
    }
    if (Array.isArray(payload.mobile_numbers)) {
      normalizeDriverMobiles(payload);
    } else if (Object.prototype.hasOwnProperty.call(payload, 'mobile') && String(payload.mobile || '').trim()) {
      const nextPrimaryNum = String(payload.mobile).trim();
      const prevMobiles = Array.isArray(existingDriver.mobile_numbers)
        ? existingDriver.mobile_numbers.map((m) => ({
            number: m.number,
            label: m.label || 'Alternate',
            is_primary: Boolean(m.is_primary),
          }))
        : [];
      if (prevMobiles.length > 0) {
        const pIdx = prevMobiles.findIndex((m) => m.is_primary);
        if (pIdx >= 0) {
          prevMobiles[pIdx].number = nextPrimaryNum;
        } else {
          prevMobiles[0] = { ...prevMobiles[0], number: nextPrimaryNum, is_primary: true };
        }
        payload.mobile_numbers = prevMobiles;
      } else {
        payload.mobile_numbers = [{ number: nextPrimaryNum, label: 'Primary', is_primary: true }];
      }
      normalizeDriverMobiles(payload);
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
    const synced = await syncFromDriverSave(driver, targetVehId, targetVehPlate, req.body.vehicle_assigned_from);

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

export const downloadDriverDossierPdf = async (req, res, next) => {
  try {
    const driver = await DriverMaster.findById(req.params.id)
      .populate('assigned_vehicle_id', 'vehicle_number truck_size type owner_company owner_company_name owner_company_code owner_company_gstin owner_details transporter_name')
      .populate('owner_company', 'name code type gstin pan state address phone email')
      .lean();
    if (!driver) {
      throw ApiError.notFound('Driver not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    let companyDoc = driver.owner_company || null;
    if (!companyDoc && req.headers['x-company-id'] && mongoose.Types.ObjectId.isValid(req.headers['x-company-id'])) {
      companyDoc = await Company.findById(req.headers['x-company-id']).lean();
    }

    const pdfBuffer = await generateDriverDossierPdf(driver, companyDoc);
    const safeName = String(driver.name || 'DRIVER').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 35);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Driver_Dossier_${safeName}.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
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
  getNextDriverIdPreview,
  createDriver,
  getDrivers,
  getDriverStats,
  getDriverById,
  updateDriver,
  uploadDriverDocument,
  deleteDriverDocument,
  downloadDriverDossierPdf,
  deleteDriver,
};
