import { LocationMaster } from '../models/LocationMaster.model.js';
import { YardPDTransaction } from '../models/YardPDTransaction.model.js';
import { recordYardPDTopUp, recomputeYardPDBalance } from '../services/ledgerSync.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { safeRegex } from '../utils/regexHelper.js';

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
    const limit = Math.max(1, Math.min(2000, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const query = {};
    if (req.query.type) query.type = req.query.type;
    if (req.query.city) query.city = safeRegex(req.query.city);
    if (req.query.isActive !== undefined) {
      query.isActive = req.query.isActive === 'true' || req.query.isActive === true;
    }

    if (req.query.search && req.query.search.trim()) {
      const searchRegex = safeRegex(req.query.search);
      query.$or = [
        { name: searchRegex },
        { city: searchRegex },
        { state: searchRegex },
        { pincode: searchRegex },
        { 'yards.yard_name': searchRegex },
      ];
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
    if (req.body.pd_opening_balance !== undefined) {
      await recomputeYardPDBalance(location._id);
    }
    return ApiResponse.success(res, location, 'Location updated successfully');
  } catch (error) {
    next(error);
  }
};

export const topUpLocationPD = async (req, res, next) => {
  try {
    const { amount, txn_date, payment_ref, remarks } = req.body;
    const result = await recordYardPDTopUp({
      locationId: req.params.id,
      amount,
      txnDate: txn_date,
      paymentRef: payment_ref,
      remarks,
      user: req.user,
    });
    return ApiResponse.created(res, result, 'Yard PD deposit recorded successfully');
  } catch (error) {
    next(error);
  }
};

export const getLocationPDLedger = async (req, res, next) => {
  try {
    const loc = await LocationMaster.findById(req.params.id).lean();
    if (!loc) {
      throw ApiError.notFound('Location not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    const txns = await YardPDTransaction.find({ location: loc._id })
      .sort({ txn_date: -1, createdAt: -1 })
      .limit(200)
      .lean();
    return ApiResponse.success(res, { yard: loc, transactions: txns }, 'Yard PD ledger fetched successfully');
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

const STANDARD_HUBS_CATALOG = [
  // Major Indian Ports, ICDs & CFS
  { name: 'Mundra Port', city: 'Mundra', state: 'Gujarat', type: 'port', pincode: '370421' },
  { name: 'Nhava Sheva (JNPT)', city: 'Navi Mumbai', state: 'Maharashtra', type: 'port', pincode: '400707' },
  { name: 'Hazira Port', city: 'Surat', state: 'Gujarat', type: 'port', pincode: '394270' },
  { name: 'Pipavav Port', city: 'Rajula', state: 'Gujarat', type: 'port', pincode: '365560' },
  { name: 'Kandla Port', city: 'Gandhidham', state: 'Gujarat', type: 'port', pincode: '370210' },
  { name: 'Khodiyar ICD / CFS', city: 'Ahmedabad', state: 'Gujarat', type: 'ICD', pincode: '382421' },
  { name: 'Sanand GIDC Hub', city: 'Sanand', state: 'Gujarat', type: 'ICD', pincode: '382110' },
  { name: 'Thar Dry Port', city: 'Ahmedabad', state: 'Gujarat', type: 'ICD', pincode: '382110' },
  { name: 'ICD Tughlakabad', city: 'New Delhi', state: 'Delhi', type: 'ICD', pincode: '110020' },
  { name: 'ICD Dadri', city: 'Greater Noida', state: 'Uttar Pradesh', type: 'ICD', pincode: '203207' },
  { name: 'Chennai Port', city: 'Chennai', state: 'Tamil Nadu', type: 'port', pincode: '600001' },
  { name: 'Kolkata Port', city: 'Kolkata', state: 'West Bengal', type: 'port', pincode: '700001' },
  { name: 'Cochin Port', city: 'Kochi', state: 'Kerala', type: 'port', pincode: '682009' },
  { name: 'Tuticorin Port', city: 'Thoothukudi', state: 'Tamil Nadu', type: 'port', pincode: '628004' },
  // Gujarat & Maharashtra Industrial Areas
  { name: 'Changodar GIDC', city: 'Ahmedabad', state: 'Gujarat', type: 'factory', pincode: '382213' },
  { name: 'Bavla GIDC', city: 'Bavla', state: 'Gujarat', type: 'factory', pincode: '382220' },
  { name: 'Vapi GIDC', city: 'Vapi', state: 'Gujarat', type: 'factory', pincode: '396195' },
  { name: 'Ankleshwar GIDC', city: 'Ankleshwar', state: 'Gujarat', type: 'factory', pincode: '393002' },
  { name: 'Bharuch', city: 'Bharuch', state: 'Gujarat', type: 'factory', pincode: '392001' },
  { name: 'Dahej SEZ', city: 'Dahej', state: 'Gujarat', type: 'factory', pincode: '392130' },
  { name: 'Chhatral', city: 'Gandhinagar', state: 'Gujarat', type: 'factory', pincode: '382729' },
  { name: 'Kadi', city: 'Kadi', state: 'Gujarat', type: 'factory', pincode: '382715' },
  { name: 'Kalol', city: 'Kalol', state: 'Gujarat', type: 'factory', pincode: '382721' },
  { name: 'Makarba', city: 'Ahmedabad', state: 'Gujarat', type: 'factory', pincode: '380051' },
  { name: 'Vatva', city: 'Ahmedabad', state: 'Gujarat', type: 'factory', pincode: '382445' },
  { name: 'Naroda', city: 'Ahmedabad', state: 'Gujarat', type: 'factory', pincode: '382330' },
  // Major World POD Ports
  { name: 'Jebel Ali', city: 'Dubai', state: 'UAE', type: 'port' },
  { name: 'Singapore', city: 'Singapore', state: 'Singapore', type: 'port' },
  { name: 'Port Klang', city: 'Klang', state: 'Malaysia', type: 'port' },
  { name: 'Colombo', city: 'Colombo', state: 'Sri Lanka', type: 'port' },
  { name: 'Rotterdam', city: 'Rotterdam', state: 'Netherlands', type: 'port' },
  { name: 'Hamburg', city: 'Hamburg', state: 'Germany', type: 'port' },
  { name: 'Antwerp', city: 'Antwerp', state: 'Belgium', type: 'port' },
  { name: 'Felixstowe', city: 'Felixstowe', state: 'United Kingdom', type: 'port' },
  { name: 'Los Angeles', city: 'Los Angeles', state: 'USA', type: 'port' },
  { name: 'Shanghai', city: 'Shanghai', state: 'China', type: 'port' },
  { name: 'Ningbo', city: 'Ningbo', state: 'China', type: 'port' },
  { name: 'Dammam', city: 'Dammam', state: 'Saudi Arabia', type: 'port' },
  { name: 'Jeddah', city: 'Jeddah', state: 'Saudi Arabia', type: 'port' },
  { name: 'Durban', city: 'Durban', state: 'South Africa', type: 'port' },
  { name: 'Mombasa', city: 'Mombasa', state: 'Kenya', type: 'port' },
  { name: 'Dar es Salaam', city: 'Dar es Salaam', state: 'Tanzania', type: 'port' },
];

export const seedStandardHubs = async (req, res, next) => {
  try {
    const existingLocs = await LocationMaster.find({}, 'name city').lean();
    const existingNames = new Set(existingLocs.map((l) => String(l.name || '').trim().toLowerCase()));
    const existingPairs = new Set(
      existingLocs.map((l) => `${String(l.name || '').trim().toLowerCase()}::${String(l.city || '').trim().toLowerCase()}`)
    );

    const toInsert = STANDARD_HUBS_CATALOG.filter((hub) => {
      const nameKey = hub.name.trim().toLowerCase();
      const pairKey = `${nameKey}::${hub.city.trim().toLowerCase()}`;
      return !existingNames.has(nameKey) && !existingPairs.has(pairKey);
    }).map((hub) => ({
      ...hub,
      address: hub.address || `${hub.name}, ${hub.city}, ${hub.state}`,
      isActive: true,
    }));

    let insertedCount = 0;
    if (toInsert.length > 0) {
      const insertedDocs = await LocationMaster.insertMany(toInsert, { ordered: false });
      insertedCount = insertedDocs.length;
    }

    const totalStandard = STANDARD_HUBS_CATALOG.length;
    const skippedCount = totalStandard - insertedCount;

    return ApiResponse.created(
      res,
      { insertedCount, skippedCount, totalStandard },
      `Standard ports & India hubs synced: ${insertedCount} added, ${skippedCount} already existed.`
    );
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
  topUpLocationPD,
  getLocationPDLedger,
  seedStandardHubs,
};
