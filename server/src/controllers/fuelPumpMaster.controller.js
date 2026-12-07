import mongoose from 'mongoose';
import { FuelPumpMaster } from '../models/FuelPumpMaster.model.js';
import { OfficeMaster } from '../models/OfficeMaster.model.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { safeRegex } from '../utils/regexHelper.js';

const resolveOfficeMeta = async (officeId, fallbackName = '') => {
  if (officeId && mongoose.Types.ObjectId.isValid(String(officeId))) {
    const off = await OfficeMaster.findById(officeId).select('name').lean();
    if (off) return { office: off._id, office_name: off.name };
  }
  return { office: null, office_name: String(fallbackName || '').trim() };
};

export const getFuelPumps = async (req, res, next) => {
  try {
    const query = {};
    if (req.query.isActive !== undefined && req.query.isActive !== 'ALL') {
      query.isActive = req.query.isActive === 'true' || req.query.isActive === true;
    }
    if (req.query.office && req.query.office !== 'ALL' && mongoose.Types.ObjectId.isValid(String(req.query.office))) {
      query.office = req.query.office;
    }
    if (req.query.search && req.query.search.trim()) {
      const rx = safeRegex(req.query.search);
      query.$or = [{ name: rx }, { code: rx }, { city: rx }, { office_name: rx }];
    }
    const pumps = await FuelPumpMaster.find(query)
      .populate('office', 'name code city')
      .sort({ name: 1 })
      .lean();
    return ApiResponse.success(res, pumps, 'Fuel pumps fetched successfully');
  } catch (error) {
    next(error);
  }
};

export const getFuelPumpById = async (req, res, next) => {
  try {
    const pump = await FuelPumpMaster.findById(req.params.id).populate('office', 'name code city');
    if (!pump) {
      throw ApiError.notFound('Fuel pump not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    return ApiResponse.success(res, pump, 'Fuel pump fetched successfully');
  } catch (error) {
    next(error);
  }
};

export const createFuelPump = async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const rawCode = String(req.body.code || '').trim().toUpperCase();
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const dupQuery = [{ name: new RegExp(`^${esc}$`, 'i') }];
    if (rawCode) dupQuery.push({ code: rawCode });

    const existing = await FuelPumpMaster.findOne({ $or: dupQuery });
    if (existing) {
      throw ApiError.conflict('Fuel pump with this name or code already exists.', ERROR_CODES.DUPLICATE_MASTER_ENTRY);
    }

    const offMeta = await resolveOfficeMeta(req.body.office, req.body.office_name);
    const payload = {
      ...req.body,
      name,
      ...offMeta,
      entry_mode: req.body.entry_mode || 'DETAILED_LTR_RATE',
      allows_cash_bundling:
        req.body.allows_cash_bundling ?? (req.body.entry_mode === 'COMBINED_AMOUNT_ONLY'),
      default_diesel_rate: Number(req.body.default_diesel_rate) || 0,
      isActive: req.body.isActive !== false,
    };
    if (rawCode) payload.code = rawCode;
    else delete payload.code;

    const created = await FuelPumpMaster.create(payload);
    return ApiResponse.created(res, created, 'Fuel pump registered successfully');
  } catch (error) {
    next(error);
  }
};

export const updateFuelPump = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      throw ApiError.badRequest('Invalid fuel pump ID.');
    }
    const existing = await FuelPumpMaster.findById(req.params.id);
    if (!existing) {
      throw ApiError.notFound('Fuel pump not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    const payload = { ...req.body };
    if (payload.name) payload.name = String(payload.name).trim();
    if (payload.code !== undefined) {
      const c = String(payload.code || '').trim().toUpperCase();
      if (c) payload.code = c;
      else delete payload.code;
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'office')) {
      Object.assign(payload, await resolveOfficeMeta(payload.office, payload.office_name));
    }

    const updated = await FuelPumpMaster.findByIdAndUpdate(req.params.id, payload, {
      new: true,
      runValidators: true,
    }).populate('office', 'name code city');
    return ApiResponse.success(res, updated, 'Fuel pump updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteFuelPump = async (req, res, next) => {
  try {
    const pump = await FuelPumpMaster.findById(req.params.id);
    if (!pump) {
      throw ApiError.notFound('Fuel pump not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    pump.isActive = !pump.isActive;
    await pump.save();
    return ApiResponse.success(res, pump, `Fuel pump ${pump.isActive ? 'activated' : 'deactivated'} successfully`);
  } catch (error) {
    next(error);
  }
};

export default {
  getFuelPumps,
  getFuelPumpById,
  createFuelPump,
  updateFuelPump,
  deleteFuelPump,
};

