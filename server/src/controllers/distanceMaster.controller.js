import mongoose from 'mongoose';
import { DistanceMaster } from '../models/DistanceMaster.model.js';
import { CustomerMaster } from '../models/CustomerMaster.model.js';
import { normalizeMovementFields } from '../utils/routeMovementSync.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { safeRegex } from '../utils/regexHelper.js';

const buildRoutePayload = async (body = {}) => {
  const movement = normalizeMovementFields(body);
  const opType = ['Export', 'Import', 'Domestic', 'All'].includes(body.operation_type)
    ? body.operation_type
    : 'Export';

  const isImport = opType === 'Import';
  const stageLabels = isImport
    ? [
        movement.loaded_pickup_location,
        movement.loaded_container_drop_location,
        movement.empty_start_location,
        movement.empty_container_pickup_location,
      ]
    : [
        movement.empty_start_location,
        movement.empty_container_pickup_location,
        movement.loaded_pickup_location,
        movement.loaded_container_drop_location,
      ];
  const autoRouteName = Array.from(
    new Set(stageLabels.map((s) => String(s || '').trim()).filter(Boolean))
  ).join(' -> ');

  let customerId = null;
  let customerName = String(body.customer_name || '').trim();
  if (body.customer && mongoose.Types.ObjectId.isValid(String(body.customer))) {
    const cust = await CustomerMaster.findById(body.customer).select('_id name').lean();
    if (cust) {
      customerId = cust._id;
      customerName = cust.name || customerName;
    }
  }

  const fromLoc = String(body.from_location || '').trim() || movement.from_location;
  const toLoc = String(body.to_location || '').trim() || movement.to_location;

  return {
    ...body,
    route_name: String(body.route_name || '').trim() || autoRouteName || `${fromLoc} -> ${toLoc}`,
    route_code: String(body.route_code || '').trim().toUpperCase(),
    operation_type: opType,
    customer: customerId,
    customer_name: customerId ? customerName : '',
    empty_start_location: movement.empty_start_location,
    empty_container_pickup_location: movement.empty_container_pickup_location,
    loaded_pickup_location: movement.loaded_pickup_location,
    loaded_container_drop_location: movement.loaded_container_drop_location,
    pickup_locations: movement.pickup_locations,
    drop_locations: movement.drop_locations,
    from_location: fromLoc,
    to_location: toLoc,
    distance_km: Number.isFinite(Number(body.distance_km)) ? Number(body.distance_km) : 0,
    toll_charges: Number.isFinite(Number(body.toll_charges)) ? Number(body.toll_charges) : 0,
    estimated_duration_hours:
      body.estimated_duration_hours === '' || body.estimated_duration_hours == null
        ? null
        : Number(body.estimated_duration_hours),
  };
};

const ensureNonUniqueFromToIndex = async () => {
  try {
    const indexes = await DistanceMaster.collection.indexes();
    const legacyUnique = indexes.find(
      (idx) =>
        idx.unique &&
        idx.key &&
        idx.key.from_location === 1 &&
        idx.key.to_location === 1
    );
    if (legacyUnique?.name) {
      await DistanceMaster.collection.dropIndex(legacyUnique.name);
      await DistanceMaster.collection.createIndex({ from_location: 1, to_location: 1 });
    }
  } catch (err) {
    // Non-fatal index migration check
  }
};

export const createDistance = async (req, res, next) => {
  try {
    await ensureNonUniqueFromToIndex();
    const payload = await buildRoutePayload(req.body);

    const existing = await DistanceMaster.findOne({
      operation_type: payload.operation_type,
      from_location: payload.from_location,
      to_location: payload.to_location,
      empty_start_location: payload.empty_start_location,
      empty_container_pickup_location: payload.empty_container_pickup_location,
      loaded_pickup_location: payload.loaded_pickup_location,
      loaded_container_drop_location: payload.loaded_container_drop_location,
      customer: payload.customer || null,
    });
    if (existing) {
      throw ApiError.conflict(
        'This 4-stage corridor route already exists in Master.',
        ERROR_CODES.DUPLICATE_MASTER_ENTRY
      );
    }

    const distance = await DistanceMaster.create(payload);
    const populated = await DistanceMaster.findById(distance._id).populate('customer', 'name code city');
    return ApiResponse.created(res, populated || distance, 'Route corridor created successfully');
  } catch (error) {
    next(error);
  }
};

export const getDistances = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(500, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const query = {};
    if (req.query.isActive !== undefined && req.query.isActive !== 'ALL') {
      query.isActive = req.query.isActive === 'true' || req.query.isActive === true;
    }

    if (req.query.operation_type && req.query.operation_type !== 'ALL') {
      query.operation_type = req.query.operation_type;
    }

    if (req.query.customer && mongoose.Types.ObjectId.isValid(String(req.query.customer))) {
      query.customer = req.query.customer;
    }

    if (req.query.search && req.query.search.trim()) {
      const searchRegex = safeRegex(req.query.search);
      query.$or = [
        { route_name: searchRegex },
        { route_code: searchRegex },
        { customer_name: searchRegex },
        { from_location: searchRegex },
        { to_location: searchRegex },
        { empty_start_location: searchRegex },
        { empty_container_pickup_location: searchRegex },
        { loaded_pickup_location: searchRegex },
        { loaded_container_drop_location: searchRegex },
      ];
    }

    const [distances, total] = await Promise.all([
      DistanceMaster.find(query)
        .populate('customer', 'name code city')
        .sort({ route_name: 1, from_location: 1 })
        .skip(skip)
        .limit(limit),
      DistanceMaster.countDocuments(query),
    ]);

    return ApiResponse.paginated(res, distances, { page, limit, total, totalPages: Math.ceil(total / limit) || 1 });
  } catch (error) {
    next(error);
  }
};

export const getDistanceById = async (req, res, next) => {
  try {
    const distance = await DistanceMaster.findById(req.params.id).populate('customer', 'name code city');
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
    await ensureNonUniqueFromToIndex();
    const existing = await DistanceMaster.findById(req.params.id);
    if (!existing) {
      throw ApiError.notFound('Distance record not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    const mergedInput = {
      ...existing.toObject(),
      ...req.body,
    };
    const payload = await buildRoutePayload(mergedInput);

    const distance = await DistanceMaster.findByIdAndUpdate(req.params.id, payload, {
      new: true,
      runValidators: true,
    }).populate('customer', 'name code city');
    return ApiResponse.success(res, distance, 'Route corridor updated successfully');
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
