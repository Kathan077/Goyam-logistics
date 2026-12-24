import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { CustomerMaster, normalizeCustomerContactsAndReferral } from '../models/CustomerMaster.model.js';
import { Company } from '../models/Company.model.js';
import { syncFromCustomerOwnerSave } from '../services/fleetLinkSync.service.js';
import { generateCustomerKycPdf } from '../services/pdfGenerator.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { normalizeObjectIdFields } from '../utils/objectIdHelper.js';
import { safeRegex } from '../utils/regexHelper.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const customerDocsDir = path.resolve(__dirname, '../../uploads/customer-docs');

const removeLocalCustomerDocFile = (fileUrl) => {
  if (!fileUrl) return;
  try {
    const safeName = path.basename(String(fileUrl));
    const fullPath = path.join(customerDocsDir, safeName);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch (err) {
    // non-fatal cleanup error
  }
};

const DOC_TYPE_LABELS = {
  GST: 'GST Registration Certificate',
  PAN: 'Company PAN Card',
  TDS: 'TDS Certificate / Declaration',
  KYC: 'Signed KYC Form',
};

const BILLING_POPULATE_FIELDS =
  'name common_name code city state state_code pincode address gstin pan_no contact_person phone contact_no email tds customer_category party_roles lr_only';

const PARTY_LINK_POPULATE = [
  { path: 'referred_by', select: BILLING_POPULATE_FIELDS },
  { path: 'billing_party', select: BILLING_POPULATE_FIELDS },
  { path: 'party_link_rules.consignor_id', select: BILLING_POPULATE_FIELDS },
  { path: 'party_link_rules.consignee_id', select: BILLING_POPULATE_FIELDS },
  { path: 'party_link_rules.billing_party_id', select: BILLING_POPULATE_FIELDS },
  { path: 'linked_customers', select: 'name common_name code city state gstin' },
];

const syncPartyLinkRuleRoles = async (ownerDoc) => {
  const rules = Array.isArray(ownerDoc?.party_link_rules) ? ownerDoc.party_link_rules : [];
  if (!ownerDoc?._id || rules.length === 0) return;

  const updates = [];
  for (const r of rules) {
    if (r.consignor_id && r.consignor_id.toString() !== ownerDoc._id.toString()) {
      updates.push(
        CustomerMaster.updateOne(
          { _id: r.consignor_id },
          {
            $set: { 'party_roles.is_consignor': true },
            $addToSet: { linked_customers: ownerDoc._id },
          }
        )
      );
    }
    if (r.consignee_id && r.consignee_id.toString() !== ownerDoc._id.toString()) {
      updates.push(
        CustomerMaster.updateOne(
          { _id: r.consignee_id },
          {
            $set: { 'party_roles.is_consignee': true },
            $addToSet: { linked_customers: ownerDoc._id },
          }
        )
      );
    }
    if (r.billing_party_id && r.billing_party_id.toString() !== ownerDoc._id.toString()) {
      updates.push(
        CustomerMaster.updateOne(
          { _id: r.billing_party_id },
          {
            $set: { 'party_roles.is_billing_party': true },
            $addToSet: { linked_customers: ownerDoc._id },
          }
        )
      );
    }
  }
  if (updates.length > 0) {
    await Promise.all(updates).catch(() => {});
  }
};

const escapeRegex = (str = '') => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Resolve & validate customer referral link within active company, or auto-register CHA / Forwarder
 */
const resolveReferredBy = async (
  referredById,
  companyId,
  excludeCustomerId = null,
  { manualRefCompany = '', refType = '', refPersonName = '', autoRegisterCha = true } = {}
) => {
  if (referredById && String(referredById).trim() !== '' && referredById !== 'NONE') {
    const cleanId = String(referredById).trim();
    if (!mongoose.Types.ObjectId.isValid(cleanId)) {
      throw ApiError.badRequest('Invalid Referred By customer ID.', ERROR_CODES.VALIDATION_ERROR);
    }

    if (excludeCustomerId && String(cleanId) === String(excludeCustomerId)) {
      throw ApiError.badRequest('A customer cannot refer themselves.', ERROR_CODES.VALIDATION_ERROR);
    }

    const refCustomer = await CustomerMaster.findById(cleanId).select(BILLING_POPULATE_FIELDS + ' company').lean();
    if (!refCustomer) {
      throw ApiError.badRequest('Referred By customer record not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    if (companyId && refCustomer.company.toString() !== companyId.toString()) {
      throw ApiError.badRequest('Referred By customer must belong to the same operating company.', ERROR_CODES.VALIDATION_ERROR);
    }

    return {
      referred_by: refCustomer._id,
      referred_by_name: refCustomer.name,
      referred_doc: refCustomer,
    };
  }

  const cleanManualName = String(manualRefCompany || '').trim();
  if (cleanManualName.length >= 2 && autoRegisterCha !== false && companyId) {
    let refDoc = await CustomerMaster.findOne({
      company: companyId,
      name: new RegExp(`^${escapeRegex(cleanManualName)}$`, 'i'),
    })
      .select(BILLING_POPULATE_FIELDS + ' company')
      .lean();

    if (!refDoc) {
      const createdCha = await CustomerMaster.create({
        company: companyId,
        name: cleanManualName,
        common_name: cleanManualName,
        customer_category: 'CHA_FORWARDER',
        party_category: 'CUSTOMER',
        contact_person: String(refPersonName || cleanManualName).trim(),
        remarks: `Auto-registered ${refType || 'CHA / Forwarder'} from Customer Reference`,
      });
      refDoc = createdCha.toObject();
    }

    if (!excludeCustomerId || String(refDoc._id) !== String(excludeCustomerId)) {
      return {
        referred_by: refDoc._id,
        referred_by_name: refDoc.name,
        referred_doc: refDoc,
      };
    }
  }

  return { referred_by: null, referred_by_name: cleanManualName, referred_doc: null };
};

/**
 * Resolve Direct / Referred / Custom Billing Party credentials cleanly
 */
const resolveBillingPartyFields = async ({
  input = {},
  selfData = {},
  referredDoc = null,
  companyId = null,
}) => {
  const mode = ['DIRECT', 'REFERRED_PARTY', 'CUSTOM_BILLING_PARTY'].includes(input.billing_mode)
    ? input.billing_mode
    : 'DIRECT';

  if (mode === 'REFERRED_PARTY') {
    if (referredDoc) {
      return {
        billing_mode: 'REFERRED_PARTY',
        billing_party: referredDoc._id || null,
        billing_party_name: input.billing_party_name || referredDoc.name || '',
        billing_party_gstin: input.billing_party_gstin || referredDoc.gstin || '',
        billing_party_pan: input.billing_party_pan || referredDoc.pan_no || '',
        billing_party_address: input.billing_party_address || referredDoc.address || '',
        billing_party_city: input.billing_party_city || referredDoc.city || '',
        billing_party_state: input.billing_party_state || referredDoc.state || '',
        billing_party_state_code: input.billing_party_state_code || referredDoc.state_code || '',
        billing_party_contact_person:
          input.billing_party_contact_person || referredDoc.contact_person || '',
        billing_party_phone:
          input.billing_party_phone || referredDoc.phone || referredDoc.contact_no || '',
        billing_party_email: input.billing_party_email || referredDoc.email || '',
        billing_party_tds: input.billing_party_tds || referredDoc.tds || '',
      };
    }
    return {
      billing_mode: 'REFERRED_PARTY',
      billing_party: null,
      billing_party_name: String(input.billing_party_name || input.ref_company_name || '').trim(),
      billing_party_gstin: String(input.billing_party_gstin || '').trim().toUpperCase(),
      billing_party_pan: String(input.billing_party_pan || '').trim().toUpperCase(),
      billing_party_address: String(input.billing_party_address || '').trim(),
      billing_party_city: String(input.billing_party_city || '').trim(),
      billing_party_state: String(input.billing_party_state || '').trim(),
      billing_party_state_code: String(input.billing_party_state_code || '').trim(),
      billing_party_contact_person: String(input.billing_party_contact_person || '').trim(),
      billing_party_phone: String(input.billing_party_phone || '').trim(),
      billing_party_email: String(input.billing_party_email || '').trim().toLowerCase(),
      billing_party_tds: String(input.billing_party_tds || '').trim(),
    };
  }

  if (mode === 'CUSTOM_BILLING_PARTY') {
    let bpDoc = null;
    if (input.billing_party && mongoose.Types.ObjectId.isValid(String(input.billing_party))) {
      bpDoc = await CustomerMaster.findById(input.billing_party).select(BILLING_POPULATE_FIELDS).lean();
    } else if (
      String(input.billing_party_name || '').trim().length >= 2 &&
      input.auto_register_billing_party === true &&
      companyId
    ) {
      const bpName = String(input.billing_party_name).trim();
      bpDoc = await CustomerMaster.findOne({
        company: companyId,
        name: new RegExp(`^${escapeRegex(bpName)}$`, 'i'),
      })
        .select(BILLING_POPULATE_FIELDS)
        .lean();
      if (!bpDoc) {
        bpDoc = (
          await CustomerMaster.create({
            company: companyId,
            name: bpName,
            common_name: bpName,
            gstin: String(input.billing_party_gstin || '').trim().toUpperCase(),
            pan_no: String(input.billing_party_pan || '').trim().toUpperCase(),
            address: String(input.billing_party_address || '').trim(),
            city: String(input.billing_party_city || '').trim(),
            state: String(input.billing_party_state || '').trim(),
            state_code: String(input.billing_party_state_code || '').trim(),
            contact_person: String(input.billing_party_contact_person || '').trim(),
            phone: String(input.billing_party_phone || '').trim(),
            contact_no: String(input.billing_party_phone || '').trim(),
            email: String(input.billing_party_email || '').trim().toLowerCase(),
            tds: String(input.billing_party_tds || '').trim(),
            customer_category: 'OTHER',
            party_category: 'CUSTOMER',
            remarks: 'Registered as Dedicated Billing Party',
          })
        ).toObject();
      }
    }

    return {
      billing_mode: 'CUSTOM_BILLING_PARTY',
      billing_party: bpDoc?._id || null,
      billing_party_name: String(input.billing_party_name || bpDoc?.name || '').trim(),
      billing_party_gstin: String(input.billing_party_gstin || bpDoc?.gstin || '').trim().toUpperCase(),
      billing_party_pan: String(input.billing_party_pan || bpDoc?.pan_no || '').trim().toUpperCase(),
      billing_party_address: String(input.billing_party_address || bpDoc?.address || '').trim(),
      billing_party_city: String(input.billing_party_city || bpDoc?.city || '').trim(),
      billing_party_state: String(input.billing_party_state || bpDoc?.state || '').trim(),
      billing_party_state_code: String(input.billing_party_state_code || bpDoc?.state_code || '').trim(),
      billing_party_contact_person: String(
        input.billing_party_contact_person || bpDoc?.contact_person || ''
      ).trim(),
      billing_party_phone: String(
        input.billing_party_phone || bpDoc?.phone || bpDoc?.contact_no || ''
      ).trim(),
      billing_party_email: String(input.billing_party_email || bpDoc?.email || '').trim().toLowerCase(),
      billing_party_tds: String(input.billing_party_tds || bpDoc?.tds || '').trim(),
    };
  }

  return {
    billing_mode: 'DIRECT',
    billing_party: null,
    billing_party_name: selfData.name || '',
    billing_party_gstin: selfData.gstin || '',
    billing_party_pan: selfData.pan_no || '',
    billing_party_address: selfData.address || '',
    billing_party_city: selfData.city || '',
    billing_party_state: selfData.state || '',
    billing_party_state_code: selfData.state_code || '',
    billing_party_contact_person: selfData.contact_person || '',
    billing_party_phone: selfData.phone || selfData.contact_no || '',
    billing_party_email: selfData.email || '',
    billing_party_tds: selfData.tds || '',
  };
};

const generateNextCustomerCode = async (companyId) => {
  const filter = companyId ? { company: companyId, code: /^CUST\d+$/i } : { code: /^CUST\d+$/i };
  const existingDocs = await CustomerMaster.find(filter).select('code').lean();
  let maxNum = 0;
  for (const doc of existingDocs) {
    const m = String(doc.code || '').match(/^CUST(\d+)$/i);
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `CUST${String(maxNum + 1).padStart(3, '0')}`;
};

export const getNextCustomerCode = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    const companyId =
      rawCompanyId && mongoose.Types.ObjectId.isValid(rawCompanyId)
        ? new mongoose.Types.ObjectId(rawCompanyId)
        : null;
    const nextCode = await generateNextCustomerCode(companyId);
    return ApiResponse.success(res, { next_code: nextCode }, 'Next customer code generated');
  } catch (error) {
    next(error);
  }
};

export const createCustomer = async (req, res, next) => {
  try {
    normalizeObjectIdFields(req.body, ['referred_by', 'billing_party']);
    const rawCompanyId = req.headers['x-company-id'] || req.body.company;
    if (!rawCompanyId || !mongoose.Types.ObjectId.isValid(rawCompanyId)) {
      throw ApiError.badRequest('Operating transport company context is required to create a customer.');
    }
    const companyId = new mongoose.Types.ObjectId(rawCompanyId);

    const name = (req.body.name || '').trim();
    const code = (req.body.code || '').trim().toUpperCase() || (await generateNextCustomerCode(companyId));

    const orConditions = [{ company: companyId, name: new RegExp(`^${escapeRegex(name)}$`, 'i') }];
    if (code) {
      orConditions.push({ company: companyId, code: new RegExp(`^${escapeRegex(code)}$`, 'i') });
    }

    const existing = await CustomerMaster.findOne({ $or: orConditions });
    if (existing) {
      throw ApiError.conflict(
        'Customer with this name or code already exists in this transport company.',
        ERROR_CODES.DUPLICATE_MASTER_ENTRY
      );
    }

    const manualRefCompany = (req.body.ref_company_name || req.body.referred_by_name || '').trim();
    const referralData = await resolveReferredBy(req.body.referred_by, companyId, null, {
      manualRefCompany,
      refType: req.body.ref_type || '',
      refPersonName: req.body.ref_person_name || '',
      autoRegisterCha: req.body.auto_register_cha !== false,
    });
    const effectiveRefCompany = referralData.referred_by_name || manualRefCompany;
    const billingData = await resolveBillingPartyFields({
      input: req.body,
      selfData: req.body,
      referredDoc: referralData.referred_doc,
      companyId,
    });

    const createPayload = normalizeCustomerContactsAndReferral({
      ...req.body,
      ...billingData,
      name,
      code,
      company: companyId,
      ...(req.body.courier_same_as_gst
        ? {
            courier_address: String(req.body.address || '').trim(),
            courier_city: String(req.body.city || '').trim(),
            courier_state: String(req.body.state || '').trim(),
            courier_pincode: String(req.body.pincode || '').trim(),
          }
        : {}),
      referred_by: referralData.referred_by,
      referred_by_name: referralData.referred_by_name || effectiveRefCompany,
      ref_company_name: (req.body.ref_company_name || '').trim() || effectiveRefCompany,
    });
    delete createPayload.auto_register_cha;
    delete createPayload.auto_register_billing_party;

    const ownedVehicleIds = Array.isArray(req.body.owned_vehicle_ids)
      ? req.body.owned_vehicle_ids
      : null;
    delete createPayload.owned_vehicle_ids;

    const customer = await CustomerMaster.create(createPayload);
    if (ownedVehicleIds) {
      await syncFromCustomerOwnerSave(customer, ownedVehicleIds);
    }
    await syncPartyLinkRuleRoles(customer);

    const populated = await CustomerMaster.findById(customer._id)
      .populate(PARTY_LINK_POPULATE)
      .populate('owned_vehicles.vehicle', 'vehicle_number truck_size type assigned_driver_name assigned_driver_mobile insurance_expiry fitness_expiry permit_expiry puc_expiry');
    return ApiResponse.created(res, populated, 'Customer created successfully');
  } catch (error) {
    next(error);
  }
};

export const getCustomerStats = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    const matchFilter = {};
    if (rawCompanyId && mongoose.Types.ObjectId.isValid(rawCompanyId)) {
      matchFilter.company = new mongoose.Types.ObjectId(rawCompanyId);
    }

    const bookingMatch = matchFilter.company ? { company: matchFilter.company } : {};

    const [total, active, gstVerified, vehicleOwners, cityAgg, bookingCount] = await Promise.all([
      CustomerMaster.countDocuments(matchFilter),
      CustomerMaster.countDocuments({ ...matchFilter, isActive: true }),
      CustomerMaster.countDocuments({ ...matchFilter, gstin: { $exists: true, $ne: '' } }),
      CustomerMaster.countDocuments({
        ...matchFilter,
        party_category: { $in: ['VEHICLE_OWNER', 'TRANSPORTER', 'BOTH'] },
      }),
      CustomerMaster.aggregate([
        { $match: { ...matchFilter, city: { $exists: true, $ne: '' } } },
        { $group: { _id: '$city', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 3 },
      ]),
      mongoose.model('Booking').countDocuments(bookingMatch),
    ]);

    return ApiResponse.success(
      res,
      {
        total,
        active,
        inactive: total - active,
        gstVerified,
        vehicleOwners,
        totalBookings: bookingCount,
        topCities: cityAgg.map((c) => ({ city: c._id, count: c.count })),
      },
      'Customer stats fetched successfully'
    );
  } catch (error) {
    next(error);
  }
};

export const getCustomers = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(2000, parseInt(req.query.limit, 10) || 12));
    const skip = (page - 1) * limit;

    const match = {};

    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    if (rawCompanyId && mongoose.Types.ObjectId.isValid(rawCompanyId)) {
      match.company = new mongoose.Types.ObjectId(rawCompanyId);
    }

    if (req.query.isActive !== undefined && req.query.isActive !== 'ALL' && req.query.isActive !== '') {
      match.isActive = req.query.isActive === 'true' || req.query.isActive === true;
    }

    if (req.query.hasGst !== undefined && req.query.hasGst !== 'ALL' && req.query.hasGst !== '') {
      if (req.query.hasGst === 'true' || req.query.hasGst === true) {
        match.gstin = { $exists: true, $ne: '' };
      } else {
        const gstCond = [{ gstin: { $exists: false } }, { gstin: '' }];
        if (match.$or) {
          match.$and = [{ $or: match.$or }, { $or: gstCond }];
          delete match.$or;
        } else {
          match.$or = gstCond;
        }
      }
    }

    if (req.query.city && req.query.city !== 'ALL' && req.query.city !== '') {
      match.city = safeRegex(req.query.city, 'i', { exact: true });
    }

    if (req.query.party_category && req.query.party_category !== 'ALL' && req.query.party_category !== '') {
      const cat = String(req.query.party_category).trim().toUpperCase();
      if (cat === 'VEHICLE_OWNER' || cat === 'OWNERS') {
        match.party_category = { $in: ['VEHICLE_OWNER', 'TRANSPORTER', 'BOTH'] };
      } else if (cat === 'CUSTOMER') {
        const custCond = [
          { party_category: { $in: ['CUSTOMER', 'BOTH'] } },
          { party_category: { $exists: false } },
        ];
        if (match.$and) {
          match.$and.push({ $or: custCond });
        } else if (match.$or) {
          match.$and = [{ $or: match.$or }, { $or: custCond }];
          delete match.$or;
        } else {
          match.$or = custCond;
        }
      } else {
        match.party_category = cat;
      }
    }

    if (req.query.customer_category && req.query.customer_category !== 'ALL' && req.query.customer_category !== '') {
      const tCat = String(req.query.customer_category).trim().toUpperCase();
      if (tCat === 'EXPORTER' || tCat === 'IMPORTER') {
        match.customer_category = { $in: [tCat, 'BOTH'] };
      } else {
        match.customer_category = tCat;
      }
    }

    if (req.query.role && req.query.role !== 'ALL' && req.query.role !== '') {
      const rKey = String(req.query.role).trim().toLowerCase();
      let roleCond = null;
      if (rKey === 'customer') {
        roleCond = [{ 'party_roles.is_customer': true }, { 'party_roles.is_customer': { $exists: false } }];
      } else if (rKey === 'consignor') {
        roleCond = [{ 'party_roles.is_consignor': true }];
      } else if (rKey === 'consignee') {
        roleCond = [{ 'party_roles.is_consignee': true }];
      } else if (rKey === 'billing') {
        roleCond = [{ 'party_roles.is_billing_party': true }];
      } else if (rKey === 'cha') {
        roleCond = [{ 'party_roles.is_cha_forwarder': true }, { customer_category: 'CHA_FORWARDER' }];
      }
      if (roleCond) {
        if (match.$and) {
          match.$and.push({ $or: roleCond });
        } else if (match.$or) {
          match.$and = [{ $or: match.$or }, { $or: roleCond }];
          delete match.$or;
        } else {
          match.$or = roleCond;
        }
      }
    }

    if (req.query.search && req.query.search.trim()) {
      const searchRegex = safeRegex(req.query.search);
      const searchCond = [
        { name: searchRegex },
        { common_name: searchRegex },
        { 'factory_addresses.short_name': searchRegex },
        { code: searchRegex },
        { city: searchRegex },
        { state: searchRegex },
        { area_name: searchRegex },
        { area_code: searchRegex },
        { gstin: searchRegex },
        { pan_no: searchRegex },
        { billing_party_name: searchRegex },
        { billing_party_gstin: searchRegex },
        { contact_person: searchRegex },
        { phone: searchRegex },
        { contact_no: searchRegex },
        { 'contact_persons.name': searchRegex },
        { 'contact_persons.mobile': searchRegex },
        { 'contact_persons.designation': searchRegex },
        { ref_company_name: searchRegex },
        { ref_person_name: searchRegex },
        { ref_type: searchRegex },
        { 'owned_vehicles.vehicle_number': searchRegex },
        { 'factory_addresses.unit_number': searchRegex },
        { 'factory_addresses.unit_name': searchRegex },
        { 'factory_addresses.area_name': searchRegex },
        { 'factory_addresses.area_code': searchRegex },
        { 'factory_addresses.address': searchRegex },
        { 'factory_addresses.city': searchRegex },
      ];
      if (match.$and) {
        match.$and.push({ $or: searchCond });
      } else if (match.$or) {
        match.$and = [{ $or: match.$or }, { $or: searchCond }];
        delete match.$or;
      } else {
        match.$or = searchCond;
      }
    }

    const companyObjectId = match.company || null;

    const [results, totalCount] = await Promise.all([
      CustomerMaster.aggregate([
        { $match: match },
        { $sort: { createdAt: -1, name: 1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: 'bookings',
            let: { custId: '$_id' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ['$customer', '$$custId'] },
                      ...(companyObjectId ? [{ $eq: ['$company', companyObjectId] }] : []),
                    ],
                  },
                },
              },
            ],
            as: 'bookings',
          },
        },
        {
          $lookup: {
            from: 'customermasters',
            localField: 'referred_by',
            foreignField: '_id',
            pipeline: [{ $project: { _id: 1, name: 1, code: 1, city: 1 } }],
            as: 'referred_by_doc',
          },
        },
        {
          $addFields: {
            bookingCount: { $size: '$bookings' },
            referred_by_obj: { $arrayElemAt: ['$referred_by_doc', 0] },
          },
        },
        {
          $addFields: {
            referred_by_name: {
              $ifNull: ['$referred_by_obj.name', { $ifNull: ['$referred_by_name', ''] }],
            },
          },
        },
        {
          $project: {
            bookings: 0,
            referred_by_doc: 0,
            __v: 0,
          },
        },
      ]),
      CustomerMaster.countDocuments(match),
    ]);

    return ApiResponse.paginated(res, results, {
      page,
      limit,
      total: totalCount,
      totalPages: Math.ceil(totalCount / limit) || 1,
    });
  } catch (error) {
    next(error);
  }
};

export const getCustomerById = async (req, res, next) => {
  try {
    const customer = await CustomerMaster.findById(req.params.id)
      .populate(PARTY_LINK_POPULATE)
      .populate(
        'owned_vehicles.vehicle',
        'vehicle_number truck_size type transporter_name assigned_driver assigned_driver_name assigned_driver_mobile insurance_expiry fitness_expiry permit_expiry puc_expiry tax_expiry'
      );
    if (!customer) {
      throw ApiError.notFound('Customer not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    const rawCompanyId = req.headers['x-company-id'];
    if (rawCompanyId && mongoose.Types.ObjectId.isValid(rawCompanyId) && customer.company.toString() !== rawCompanyId) {
      throw ApiError.forbidden('Access denied. Customer belongs to a different operating transport company.');
    }

    // Retrieve up to 10 recent bookings associated with this customer
    const bookings = await mongoose
      .model('Booking')
      .find({ customer: customer._id, company: customer.company })
      .select('booking_no status estimated_weight_per_container createdAt company')
      .populate('company', 'name code')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    const [legacyCC, unifiedLinked, reverseReferencing] = await Promise.all([
      mongoose.model('ConsignorConsigneeMaster').find({ linked_customers: customer._id, isActive: true }).sort({ name: 1 }).lean(),
      CustomerMaster.find({
        linked_customers: customer._id,
        isActive: true,
        $or: [{ 'party_roles.is_consignor': true }, { 'party_roles.is_consignee': true }],
      })
        .select(BILLING_POPULATE_FIELDS)
        .sort({ name: 1 })
        .lean(),
      CustomerMaster.find({
        _id: { $ne: customer._id },
        isActive: true,
        $or: [
          { billing_party: customer._id },
          { referred_by: customer._id },
          { 'party_link_rules.billing_party_id': customer._id },
          { 'party_link_rules.consignor_id': customer._id },
          { 'party_link_rules.consignee_id': customer._id },
        ],
      })
        .select('name common_name code city state gstin customer_category billing_mode')
        .sort({ name: 1 })
        .lean(),
    ]);

    const seenCc = new Set();
    const consignorConsignees = [];
    for (const u of unifiedLinked) {
      seenCc.add(u._id.toString());
      consignorConsignees.push({
        ...u,
        party_role: u.party_roles?.is_consignor && u.party_roles?.is_consignee
          ? 'Both'
          : u.party_roles?.is_consignor
            ? 'Consignor'
            : 'Consignee',
      });
    }
    for (const l of legacyCC) {
      if (!seenCc.has(l._id.toString())) {
        consignorConsignees.push(l);
      }
    }

    const seenReverse = new Set();
    const linkedGroupCompanies = [];
    for (const lc of [...(customer.linked_customers || []), ...(reverseReferencing || [])]) {
      const idStr = (lc?._id || lc)?.toString();
      if (!idStr || idStr === customer._id.toString() || seenReverse.has(idStr)) continue;
      if (typeof lc === 'object' && lc.name) {
        seenReverse.add(idStr);
        linkedGroupCompanies.push(lc);
      }
    }

    return ApiResponse.success(
      res,
      {
        ...customer.toObject(),
        consignor_consignees: consignorConsignees,
        linked_group_companies: linkedGroupCompanies,
        bookingCount: bookings.length,
        recentBookings: bookings,
      },
      'Customer fetched successfully'
    );
  } catch (error) {
    next(error);
  }
};

export const updateCustomer = async (req, res, next) => {
  try {
    normalizeObjectIdFields(req.body, ['referred_by', 'billing_party']);
    const customer = await CustomerMaster.findById(req.params.id);
    if (!customer) {
      throw ApiError.notFound('Customer not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    const rawCompanyId = req.headers['x-company-id'];
    if (rawCompanyId && mongoose.Types.ObjectId.isValid(rawCompanyId) && customer.company.toString() !== rawCompanyId) {
      throw ApiError.forbidden('Access denied. Cannot update customer belonging to a different transport company.');
    }

    // Prevent tampering with company assignment
    delete req.body.company;

    let resolvedRefDoc = null;
    if (
      Object.prototype.hasOwnProperty.call(req.body, 'referred_by') ||
      Object.prototype.hasOwnProperty.call(req.body, 'ref_company_name')
    ) {
      const manualRef = (req.body.ref_company_name || req.body.referred_by_name || '').trim();
      const referralData = await resolveReferredBy(req.body.referred_by, customer.company, req.params.id, {
        manualRefCompany: manualRef,
        refType: req.body.ref_type || customer.ref_type || '',
        refPersonName: req.body.ref_person_name || customer.ref_person_name || '',
        autoRegisterCha: req.body.auto_register_cha !== false,
      });
      resolvedRefDoc = referralData.referred_doc;
      req.body.referred_by = referralData.referred_by;
      if (referralData.referred_by_name) {
        req.body.referred_by_name = referralData.referred_by_name;
        if (!req.body.ref_company_name) {
          req.body.ref_company_name = referralData.referred_by_name;
        }
      } else {
        req.body.referred_by_name = manualRef;
        req.body.ref_company_name = manualRef;
      }
    } else if (customer.referred_by) {
      resolvedRefDoc = await CustomerMaster.findById(customer.referred_by).select(BILLING_POPULATE_FIELDS).lean();
    }

    if (
      Object.prototype.hasOwnProperty.call(req.body, 'billing_mode') ||
      Object.prototype.hasOwnProperty.call(req.body, 'billing_party') ||
      Object.prototype.hasOwnProperty.call(req.body, 'billing_party_name')
    ) {
      const mergedSelf = {
        ...customer.toObject(),
        ...req.body,
      };
      const billingData = await resolveBillingPartyFields({
        input: req.body,
        selfData: mergedSelf,
        referredDoc: resolvedRefDoc,
        companyId: customer.company,
      });
      Object.assign(req.body, billingData);
    }
    delete req.body.auto_register_cha;
    delete req.body.auto_register_billing_party;

    normalizeCustomerContactsAndReferral(req.body);
    if (req.body.courier_same_as_gst) {
      req.body.courier_address = String(req.body.address !== undefined ? req.body.address : customer.address || '').trim();
      req.body.courier_city = String(req.body.city !== undefined ? req.body.city : customer.city || '').trim();
      req.body.courier_state = String(req.body.state !== undefined ? req.body.state : customer.state || '').trim();
      req.body.courier_pincode = String(req.body.pincode !== undefined ? req.body.pincode : customer.pincode || '').trim();
    }

    if (req.body.name || req.body.code) {
      const companyId = customer.company;
      const orConditions = [];
      if (req.body.name) {
        orConditions.push({ company: companyId, name: safeRegex(req.body.name, 'i', { exact: true }) });
      }
      if (req.body.code && req.body.code.trim()) {
        orConditions.push({ company: companyId, code: safeRegex(req.body.code, 'i', { exact: true }) });
      }

      if (orConditions.length > 0) {
        const existing = await CustomerMaster.findOne({
          _id: { $ne: req.params.id },
          $or: orConditions,
        });
        if (existing) {
          throw ApiError.conflict(
            'Another customer with this code or name already exists in this transport company.',
            ERROR_CODES.DUPLICATE_MASTER_ENTRY
          );
        }
      }
    }

    const ownedVehicleIds = Array.isArray(req.body.owned_vehicle_ids)
      ? req.body.owned_vehicle_ids
      : null;
    delete req.body.owned_vehicle_ids;

    const updatedCustomer = await CustomerMaster.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (updatedCustomer) {
      await syncFromCustomerOwnerSave(updatedCustomer, ownedVehicleIds);
      await syncPartyLinkRuleRoles(updatedCustomer);
    }

    const populated = await CustomerMaster.findById(req.params.id)
      .populate(PARTY_LINK_POPULATE)
      .populate(
        'owned_vehicles.vehicle',
        'vehicle_number truck_size type transporter_name assigned_driver assigned_driver_name assigned_driver_mobile insurance_expiry fitness_expiry permit_expiry puc_expiry tax_expiry'
      );
    return ApiResponse.success(res, populated, 'Customer updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteCustomer = async (req, res, next) => {
  try {
    const customer = await CustomerMaster.findById(req.params.id);
    if (!customer) {
      throw ApiError.notFound('Customer not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    customer.isActive = !customer.isActive;
    await customer.save();
    return ApiResponse.success(res, customer, `Customer ${customer.isActive ? 'activated' : 'deactivated'} successfully`);
  } catch (error) {
    next(error);
  }
};

/**
 * Upload / attach or update dates on a Customer KYC/Statutory Document (GST, PAN, TDS, KYC)
 */
export const uploadCustomerDocument = async (req, res, next) => {
  try {
    const customer = await CustomerMaster.findById(req.params.id);
    if (!customer) {
      if (req.file?.path) removeLocalCustomerDocFile(req.file.path);
      throw ApiError.notFound('Customer not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    const rawCompanyId = req.headers['x-company-id'];
    if (rawCompanyId && mongoose.Types.ObjectId.isValid(rawCompanyId) && customer.company.toString() !== rawCompanyId) {
      if (req.file?.path) removeLocalCustomerDocFile(req.file.path);
      throw ApiError.forbidden('Access denied. Customer belongs to a different transport company.');
    }

    const docType = String(req.body.doc_type || '').trim().toUpperCase();
    if (!docType) {
      if (req.file?.path) removeLocalCustomerDocFile(req.file.path);
      throw ApiError.badRequest('Document type (GST, PAN, TDS, KYC) is required.', ERROR_CODES.VALIDATION_ERROR);
    }

    const parseDateInput = (val) => {
      if (val === '' || val === null || val === undefined || val === 'null') return null;
      const dt = new Date(val);
      return isNaN(dt.getTime()) ? null : dt;
    };

    const docs = Array.isArray(customer.documents) ? [...customer.documents] : [];
    const existingIdx = docs.findIndex((d) => String(d.doc_type).toUpperCase() === docType);
    const existingDoc = existingIdx >= 0 ? docs[existingIdx].toObject?.() || docs[existingIdx] : {};

    if (!req.file && !existingDoc.file_url && !req.body.file_url) {
      throw ApiError.badRequest('Please select a file (PDF/Image) to upload.', ERROR_CODES.VALIDATION_ERROR);
    }

    if (req.file && existingDoc.file_url) {
      removeLocalCustomerDocFile(existingDoc.file_url);
    }

    const updatedDoc = {
      doc_type: docType,
      doc_label: (req.body.doc_label || existingDoc.doc_label || DOC_TYPE_LABELS[docType] || docType).trim(),
      file_url: req.file ? `/uploads/customer-docs/${req.file.filename}` : (req.body.file_url || existingDoc.file_url || ''),
      file_name: req.file ? req.file.originalname : (req.body.file_name || existingDoc.file_name || ''),
      mime_type: req.file ? req.file.mimetype : (existingDoc.mime_type || ''),
      issue_date:
        req.body.issue_date !== undefined ? parseDateInput(req.body.issue_date) : (existingDoc.issue_date || null),
      expiry_date:
        req.body.expiry_date !== undefined ? parseDateInput(req.body.expiry_date) : (existingDoc.expiry_date || null),
      uploaded_at: req.file ? new Date() : (existingDoc.uploaded_at || new Date()),
      remarks: req.body.remarks !== undefined ? String(req.body.remarks).trim() : (existingDoc.remarks || ''),
    };

    if (existingIdx >= 0) {
      docs[existingIdx] = updatedDoc;
    } else {
      docs.push(updatedDoc);
    }

    customer.documents = docs;
    await customer.save();

    const populated = await CustomerMaster.findById(customer._id).populate('referred_by', 'name code city phone');
    return ApiResponse.success(res, populated, `${updatedDoc.doc_label} saved successfully`);
  } catch (error) {
    next(error);
  }
};

/**
 * Remove a specific document slot or file from Customer Master
 */
export const deleteCustomerDocument = async (req, res, next) => {
  try {
    const customer = await CustomerMaster.findById(req.params.id);
    if (!customer) {
      throw ApiError.notFound('Customer not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    const rawCompanyId = req.headers['x-company-id'];
    if (rawCompanyId && mongoose.Types.ObjectId.isValid(rawCompanyId) && customer.company.toString() !== rawCompanyId) {
      throw ApiError.forbidden('Access denied. Customer belongs to a different transport company.');
    }

    const docType = String(req.params.docType || '').trim().toUpperCase();
    const docs = Array.isArray(customer.documents) ? [...customer.documents] : [];
    const targetDoc = docs.find((d) => String(d.doc_type).toUpperCase() === docType);
    if (targetDoc?.file_url) {
      removeLocalCustomerDocFile(targetDoc.file_url);
    }

    customer.documents = docs.filter((d) => String(d.doc_type).toUpperCase() !== docType);
    await customer.save();

    const populated = await CustomerMaster.findById(customer._id).populate('referred_by', 'name code city phone');
    return ApiResponse.success(res, populated, `${docType} document removed successfully`);
  } catch (error) {
    next(error);
  }
};

/**
 * Generate & download pre-filled Customer KYC Form PDF for an existing Customer
 */
export const downloadCustomerKycPdf = async (req, res, next) => {
  try {
    const customer = await CustomerMaster.findById(req.params.id)
      .populate('referred_by', 'name code city phone')
      .populate('company')
      .lean();

    if (!customer) {
      throw ApiError.notFound('Customer not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    const rawCompanyId = req.headers['x-company-id'];
    if (
      rawCompanyId &&
      mongoose.Types.ObjectId.isValid(rawCompanyId) &&
      (customer.company?._id || customer.company)?.toString() !== rawCompanyId
    ) {
      throw ApiError.forbidden('Access denied. Customer belongs to a different transport company.');
    }

    let companyDoc = customer.company && customer.company.name ? customer.company : null;
    if (!companyDoc && rawCompanyId && mongoose.Types.ObjectId.isValid(rawCompanyId)) {
      companyDoc = await Company.findById(rawCompanyId).lean();
    }

    const pdfBuffer = await generateCustomerKycPdf(customer, companyDoc);
    const safeTag = String(customer.code || customer.name || 'CUSTOMER')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 32);
    const filename = `KYC_FORM_${safeTag}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.end(pdfBuffer);
  } catch (error) {
    next(error);
  }
};

/**
 * Generate & download Customer KYC Form PDF directly from live form draft payload
 */
export const downloadCustomerKycPdfPreview = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.body?.company;
    let companyDoc = null;
    if (rawCompanyId && mongoose.Types.ObjectId.isValid(rawCompanyId)) {
      companyDoc = await Company.findById(rawCompanyId).lean();
    }

    const draft = req.body || {};
    const pdfBuffer = await generateCustomerKycPdf(draft, companyDoc);
    const safeTag = String(draft.code || draft.name || 'DRAFT_KYC')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 32);
    const filename = `KYC_FORM_${safeTag}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.end(pdfBuffer);
  } catch (error) {
    next(error);
  }
};

export default {
  getNextCustomerCode,
  createCustomer,
  getCustomerStats,
  getCustomers,
  getCustomerById,
  updateCustomer,
  deleteCustomer,
  uploadCustomerDocument,
  deleteCustomerDocument,
  downloadCustomerKycPdf,
  downloadCustomerKycPdfPreview,
};
