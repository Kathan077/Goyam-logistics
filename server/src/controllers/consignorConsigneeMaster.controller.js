import mongoose from 'mongoose';
import {
  ConsignorConsigneeMaster,
  ALL_CONSIGNOR_CONSIGNEE_ROLES,
} from '../models/ConsignorConsigneeMaster.model.js';
import { CustomerMaster, normalizeCustomerContactsAndReferral } from '../models/CustomerMaster.model.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { safeRegex } from '../utils/regexHelper.js';

const normalizeObjectIdArray = (arr = [], singleId = null) => {
  const seen = new Set();
  const out = [];
  const candidates = [...(Array.isArray(arr) ? arr : []), ...(singleId ? [singleId] : [])];
  for (const val of candidates) {
    const str = String(val || '').trim();
    if (str && mongoose.Types.ObjectId.isValid(str) && !seen.has(str)) {
      seen.add(str);
      out.push(new mongoose.Types.ObjectId(str));
    }
  }
  return out;
};

const derivePartyRoleLabel = (doc) => {
  const roles = doc?.party_roles || {};
  if (roles.is_consignor && roles.is_consignee) return 'Both';
  if (roles.is_consignor) return 'Consignor';
  if (roles.is_consignee) return 'Consignee';
  return doc?.party_role || 'Both';
};

const formatUnifiedPartyAsCC = (doc) => {
  if (!doc) return doc;
  const plain = doc.toObject ? doc.toObject() : doc;
  return {
    ...plain,
    party_role: derivePartyRoleLabel(plain),
    mobile: plain.mobile || plain.phone || plain.contact_no || '',
    is_unified_party: true,
  };
};

const PARENT_BILLING_FIELDS = 'name common_name code customer_category party_roles gstin pan_no address city state state_code tds';

const resolveParentChaBillingPatch = async (parentBillingPartyId, linkedCustomerIds = []) => {
  const candidates = [];
  if (parentBillingPartyId && mongoose.Types.ObjectId.isValid(String(parentBillingPartyId))) {
    candidates.push(new mongoose.Types.ObjectId(String(parentBillingPartyId)));
  }
  for (const cid of linkedCustomerIds || []) {
    if (cid && mongoose.Types.ObjectId.isValid(String(cid))) {
      candidates.push(new mongoose.Types.ObjectId(String(cid)));
    }
  }
  if (candidates.length === 0) return null;

  const docs = await CustomerMaster.find({ _id: { $in: candidates } })
    .select(PARENT_BILLING_FIELDS)
    .lean();

  let parentDoc = null;
  if (parentBillingPartyId) {
    parentDoc = docs.find((d) => d._id.toString() === String(parentBillingPartyId));
  }
  if (!parentDoc) {
    parentDoc = docs.find(
      (d) =>
        ['CHA', 'FORWARDER', 'CHA_FORWARDER'].includes(d.customer_category) ||
        Boolean(d.party_roles?.is_cha_forwarder)
    );
  }
  if (!parentDoc) return null;

  return {
    billing_mode: 'CUSTOM_BILLING_PARTY',
    billing_party: parentDoc._id,
    billing_party_name: parentDoc.name || '',
    billing_party_gstin: parentDoc.gstin || '',
    billing_party_pan: parentDoc.pan_no || '',
    billing_party_address: parentDoc.address || '',
    billing_party_city: parentDoc.city || '',
    billing_party_state: parentDoc.state || '',
    billing_party_state_code: parentDoc.state_code || '',
    billing_party_tds: parentDoc.tds || '',
  };
};

/**
 * Unified Party Save from Consignor/Consignee or Booking/LR '+' modal:
 * Writes directly into CustomerMaster as ONE Single Source of Truth with 4-role flags
 * (Customer, Consignor, Consignee, Billing Party) so users never enter the same party in 10 places.
 */
export const createConsignorConsignee = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.body.company;
    if (!rawCompanyId || !mongoose.Types.ObjectId.isValid(String(rawCompanyId))) {
      throw ApiError.badRequest('Operating company context is required to create Party / Consignor / Consignee.');
    }
    const companyId = new mongoose.Types.ObjectId(String(rawCompanyId));
    const name = String(req.body.name || '').trim();
    if (!name) {
      throw ApiError.badRequest('Party firm name is required.');
    }

    const linkedCustomers = normalizeObjectIdArray(req.body.linked_customers, req.body.customer_id);
    const partyRole = ALL_CONSIGNOR_CONSIGNEE_ROLES.includes(req.body.party_role)
      ? req.body.party_role
      : 'Both';

    const incomingRoles = req.body.party_roles && typeof req.body.party_roles === 'object' ? req.body.party_roles : {};
    const wantConsignor =
      incomingRoles.is_consignor !== undefined
        ? Boolean(incomingRoles.is_consignor)
        : (partyRole === 'Consignor' || partyRole === 'Both');
    const wantConsignee =
      incomingRoles.is_consignee !== undefined
        ? Boolean(incomingRoles.is_consignee)
        : (partyRole === 'Consignee' || partyRole === 'Both');
    const wantCustomer =
      incomingRoles.is_customer !== undefined
        ? Boolean(incomingRoles.is_customer)
        : !Boolean(req.body.lr_only);
    const wantBilling = Boolean(incomingRoles.is_billing_party);
    const wantCha = Boolean(incomingRoles.is_cha_forwarder);

    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let existing = await CustomerMaster.findOne({
      company: companyId,
      name: new RegExp(`^${escaped}$`, 'i'),
    });

    if (existing) {
      const custSet = new Set((existing.linked_customers || []).map((id) => id.toString()));
      linkedCustomers.forEach((cid) => custSet.add(cid.toString()));
      existing.linked_customers = Array.from(custSet).map((id) => new mongoose.Types.ObjectId(id));

      existing.party_roles = {
        is_customer: Boolean(existing.party_roles?.is_customer) || wantCustomer,
        is_consignor: Boolean(existing.party_roles?.is_consignor) || wantConsignor,
        is_consignee: Boolean(existing.party_roles?.is_consignee) || wantConsignee,
        is_billing_party: Boolean(existing.party_roles?.is_billing_party) || wantBilling,
        is_cha_forwarder: Boolean(existing.party_roles?.is_cha_forwarder) || wantCha,
        is_vehicle_owner: Boolean(existing.party_roles?.is_vehicle_owner),
      };

      if (!existing.address && req.body.address) existing.address = String(req.body.address).trim();
      if (!existing.city && req.body.city) existing.city = String(req.body.city).trim();
      if (!existing.state && req.body.state) existing.state = String(req.body.state).trim();
      if (!existing.state_code && req.body.state_code) existing.state_code = String(req.body.state_code).trim();
      if (!existing.pincode && req.body.pincode) existing.pincode = String(req.body.pincode).trim();
      if (!existing.gstin && req.body.gstin) existing.gstin = String(req.body.gstin).trim().toUpperCase();
      if (!existing.pan_no && req.body.pan_no) existing.pan_no = String(req.body.pan_no).trim().toUpperCase();
      if (!existing.contact_person && req.body.contact_person) existing.contact_person = String(req.body.contact_person).trim();
      if (!existing.phone && req.body.mobile) {
        existing.phone = String(req.body.mobile).trim();
        existing.contact_no = existing.phone;
      }
      if (!existing.email && req.body.email) existing.email = String(req.body.email).trim().toLowerCase();
      if (Array.isArray(req.body.factory_addresses) && req.body.factory_addresses.length > 0) {
        existing.factory_addresses = req.body.factory_addresses;
      }
      const chaPatch = await resolveParentChaBillingPatch(req.body.parent_billing_party, existing.linked_customers);
      if (chaPatch && (!existing.billing_party || req.body.parent_billing_party)) {
        Object.assign(existing, chaPatch);
      }
      if (req.body.lr_only === false) existing.lr_only = false;
      existing.isActive = true;

      normalizeCustomerContactsAndReferral(existing);
      await existing.save();

      const populated = await CustomerMaster.findById(existing._id)
        .populate('linked_customers', PARENT_BILLING_FIELDS)
        .populate('billing_party', PARENT_BILLING_FIELDS)
        .lean();
      return ApiResponse.created(res, formatUnifiedPartyAsCC(populated), 'Unified Party updated & linked in Master');
    }

    const chaPatch = await resolveParentChaBillingPatch(req.body.parent_billing_party, linkedCustomers);
    const phoneVal = String(req.body.mobile || req.body.phone || '').trim();
    const createPayload = normalizeCustomerContactsAndReferral({
      company: companyId,
      name,
      code: String(req.body.code || '').trim().toUpperCase(),
      customer_category: wantCha ? 'CHA_FORWARDER' : 'CONSIGNOR_CONSIGNEE',
      party_roles: {
        is_customer: wantCustomer,
        is_consignor: wantConsignor,
        is_consignee: wantConsignee,
        is_billing_party: wantBilling,
        is_cha_forwarder: wantCha,
        is_vehicle_owner: false,
      },
      linked_customers: linkedCustomers,
      ...(chaPatch || {}),
      factory_addresses: Array.isArray(req.body.factory_addresses) ? req.body.factory_addresses : [],
      lr_only: Boolean(req.body.lr_only),
      address: String(req.body.address || '').trim(),
      city: String(req.body.city || '').trim(),
      state: String(req.body.state || '').trim(),
      state_code: String(req.body.state_code || '').trim(),
      pincode: String(req.body.pincode || '').trim(),
      gstin: String(req.body.gstin || '').trim().toUpperCase(),
      pan_no: String(req.body.pan_no || '').trim().toUpperCase(),
      contact_person: String(req.body.contact_person || '').trim(),
      phone: phoneVal,
      contact_no: phoneVal,
      email: String(req.body.email || '').trim().toLowerCase(),
      remarks: String(req.body.remarks || '').trim(),
      isActive: req.body.isActive !== false,
    });

    const created = await CustomerMaster.create(createPayload);
    const populated = await CustomerMaster.findById(created._id)
      .populate('linked_customers', PARENT_BILLING_FIELDS)
      .populate('billing_party', PARENT_BILLING_FIELDS)
      .lean();

    return ApiResponse.created(res, formatUnifiedPartyAsCC(populated), 'Party created in Unified Master');
  } catch (error) {
    next(error);
  }
};

export const getConsignorConsignees = async (req, res, next) => {
  try {
    const baseQuery = {};
    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    if (rawCompanyId && rawCompanyId !== 'undefined' && rawCompanyId !== 'null' && mongoose.Types.ObjectId.isValid(String(rawCompanyId))) {
      baseQuery.company = new mongoose.Types.ObjectId(String(rawCompanyId));
    }

    if (req.query.isActive !== undefined && req.query.isActive !== 'ALL') {
      baseQuery.isActive = req.query.isActive === 'true' || req.query.isActive === true;
    }

    if (req.query.lr_only === 'true') {
      baseQuery.lr_only = true;
    }

    const customerIdParam =
      req.query.customer_id && mongoose.Types.ObjectId.isValid(String(req.query.customer_id))
        ? new mongoose.Types.ObjectId(String(req.query.customer_id))
        : null;

    if (customerIdParam && req.query.include_global !== 'true') {
      baseQuery.linked_customers = customerIdParam;
    }

    if (req.query.search && String(req.query.search).trim()) {
      const regex = safeRegex(req.query.search);
      baseQuery.$or = [
        { name: regex },
        { code: regex },
        { city: regex },
        { state: regex },
        { address: regex },
        { gstin: regex },
        { contact_person: regex },
        { phone: regex },
        { mobile: regex },
      ];
    }

    // Unified CustomerMaster filter
    const unifiedQuery = { ...baseQuery };
    const roleFilter = [];
    if (req.query.party_role && req.query.party_role !== 'ALL') {
      if (req.query.party_role === 'Consignor') {
        roleFilter.push({ 'party_roles.is_consignor': true });
      } else if (req.query.party_role === 'Consignee') {
        roleFilter.push({ 'party_roles.is_consignee': true });
      } else if (req.query.party_role === 'Both') {
        roleFilter.push({ 'party_roles.is_consignor': true, 'party_roles.is_consignee': true });
      }
    } else {
      roleFilter.push({ 'party_roles.is_consignor': true }, { 'party_roles.is_consignee': true });
    }
    if (unifiedQuery.$or) {
      unifiedQuery.$and = [{ $or: unifiedQuery.$or }, { $or: roleFilter }];
      delete unifiedQuery.$or;
    } else {
      unifiedQuery.$or = roleFilter;
    }

    // Legacy ConsignorConsigneeMaster fallback query
    const legacyQuery = { ...baseQuery };
    if (req.query.party_role && req.query.party_role !== 'ALL') {
      if (req.query.exact_role === 'true' || req.query.party_role === 'Both') {
        legacyQuery.party_role = req.query.party_role;
      } else {
        legacyQuery.party_role = { $in: [req.query.party_role, 'Both'] };
      }
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(2000, Math.max(1, parseInt(req.query.limit, 10) || 200));

    const [unifiedItems, legacyItems] = await Promise.all([
      CustomerMaster.find(unifiedQuery)
        .populate('linked_customers', PARENT_BILLING_FIELDS)
        .populate('billing_party', PARENT_BILLING_FIELDS)
        .sort({ isActive: -1, name: 1 })
        .limit(limit)
        .lean(),
      ConsignorConsigneeMaster.find(legacyQuery)
        .populate('linked_customers', PARENT_BILLING_FIELDS)
        .sort({ isActive: -1, name: 1 })
        .limit(500)
        .lean(),
    ]);

    const seenNames = new Set();
    let merged = [];
    for (const u of unifiedItems) {
      seenNames.add(String(u.name || '').trim().toLowerCase());
      merged.push(formatUnifiedPartyAsCC(u));
    }
    for (const l of legacyItems) {
      const k = String(l.name || '').trim().toLowerCase();
      if (!seenNames.has(k)) {
        seenNames.add(k);
        merged.push(l);
      }
    }

    if (customerIdParam && req.query.include_global === 'true') {
      const targetStr = customerIdParam.toString();
      merged.sort((a, b) => {
        const aLinked = (a.linked_customers || []).some((c) => (c._id || c).toString() === targetStr) ? 0 : 1;
        const bLinked = (b.linked_customers || []).some((c) => (c._id || c).toString() === targetStr) ? 0 : 1;
        if (aLinked !== bLinked) return aLinked - bLinked;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });
    } else {
      merged.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    }

    const total = merged.length;
    const paged = merged.slice((page - 1) * limit, page * limit);

    return ApiResponse.paginated(res, paged, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    });
  } catch (error) {
    next(error);
  }
};

export const getConsignorConsigneeStats = async (req, res, next) => {
  try {
    const match = {};
    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    if (rawCompanyId && rawCompanyId !== 'undefined' && rawCompanyId !== 'null' && mongoose.Types.ObjectId.isValid(String(rawCompanyId))) {
      match.company = new mongoose.Types.ObjectId(String(rawCompanyId));
    }

    const ccMatch = {
      ...match,
      $or: [{ 'party_roles.is_consignor': true }, { 'party_roles.is_consignee': true }],
    };

    const [total, active, consignors, consignees, both, lrOnly] = await Promise.all([
      CustomerMaster.countDocuments(ccMatch),
      CustomerMaster.countDocuments({ ...ccMatch, isActive: true }),
      CustomerMaster.countDocuments({ ...match, isActive: true, 'party_roles.is_consignor': true }),
      CustomerMaster.countDocuments({ ...match, isActive: true, 'party_roles.is_consignee': true }),
      CustomerMaster.countDocuments({ ...match, isActive: true, 'party_roles.is_consignor': true, 'party_roles.is_consignee': true }),
      CustomerMaster.countDocuments({ ...ccMatch, isActive: true, lr_only: true }),
    ]);

    return ApiResponse.success(res, { total, active, consignors, consignees, both, lrOnly }, 'Stats fetched successfully');
  } catch (error) {
    next(error);
  }
};

export const getConsignorConsigneeById = async (req, res, next) => {
  try {
    let doc = await CustomerMaster.findById(req.params.id)
      .populate('linked_customers', PARENT_BILLING_FIELDS)
      .populate('billing_party', PARENT_BILLING_FIELDS)
      .lean();
    if (doc) {
      return ApiResponse.success(res, formatUnifiedPartyAsCC(doc), 'Record fetched successfully');
    }

    doc = await ConsignorConsigneeMaster.findById(req.params.id)
      .populate('linked_customers', 'name common_name code city state gstin')
      .lean();
    if (!doc) {
      throw ApiError.notFound('Consignor / Consignee record not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    return ApiResponse.success(res, doc, 'Record fetched successfully');
  } catch (error) {
    next(error);
  }
};

export const updateConsignorConsignee = async (req, res, next) => {
  try {
    let doc = await CustomerMaster.findById(req.params.id);
    if (doc) {
      const upFields = [
        'name',
        'code',
        'lr_only',
        'address',
        'city',
        'state',
        'state_code',
        'pincode',
        'gstin',
        'pan_no',
        'contact_person',
        'email',
        'remarks',
        'factory_addresses',
        'isActive',
      ];
      for (const f of upFields) {
        if (req.body[f] !== undefined) doc[f] = req.body[f];
      }
      if (req.body.mobile !== undefined) {
        doc.phone = req.body.mobile;
        doc.contact_no = req.body.mobile;
      }
      if (req.body.party_roles && typeof req.body.party_roles === 'object') {
        doc.party_roles = {
          ...(doc.party_roles?.toObject ? doc.party_roles.toObject() : doc.party_roles || {}),
          ...req.body.party_roles,
        };
      } else if (req.body.party_role) {
        doc.party_roles = {
          ...(doc.party_roles?.toObject ? doc.party_roles.toObject() : doc.party_roles || {}),
          is_consignor: req.body.party_role === 'Consignor' || req.body.party_role === 'Both',
          is_consignee: req.body.party_role === 'Consignee' || req.body.party_role === 'Both',
        };
      }
      if (req.body.linked_customers !== undefined || req.body.customer_id !== undefined) {
        if (req.body.customer_id && !req.body.linked_customers) {
          const existingSet = new Set((doc.linked_customers || []).map((id) => id.toString()));
          if (mongoose.Types.ObjectId.isValid(String(req.body.customer_id))) {
            existingSet.add(String(req.body.customer_id));
          }
          doc.linked_customers = Array.from(existingSet).map((id) => new mongoose.Types.ObjectId(id));
        } else {
          doc.linked_customers = normalizeObjectIdArray(req.body.linked_customers, req.body.customer_id);
        }
      }
      const chaPatch = await resolveParentChaBillingPatch(req.body.parent_billing_party, doc.linked_customers);
      if (chaPatch && (!doc.billing_party || req.body.parent_billing_party)) {
        Object.assign(doc, chaPatch);
      }
      normalizeCustomerContactsAndReferral(doc);
      await doc.save();
      const updated = await CustomerMaster.findById(doc._id)
        .populate('linked_customers', PARENT_BILLING_FIELDS)
        .populate('billing_party', PARENT_BILLING_FIELDS)
        .lean();
      return ApiResponse.success(res, formatUnifiedPartyAsCC(updated), 'Unified Party updated successfully');
    }

    // Legacy ConsignorConsigneeMaster fallback
    const legacy = await ConsignorConsigneeMaster.findById(req.params.id);
    if (!legacy) {
      throw ApiError.notFound('Consignor / Consignee record not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    const upLegacy = ['party_role', 'name', 'code', 'lr_only', 'address', 'city', 'state', 'state_code', 'pincode', 'gstin', 'pan_no', 'contact_person', 'mobile', 'email', 'remarks', 'isActive'];
    for (const f of upLegacy) {
      if (req.body[f] !== undefined) legacy[f] = req.body[f];
    }
    if (req.body.linked_customers !== undefined || req.body.customer_id !== undefined) {
      legacy.linked_customers = normalizeObjectIdArray(req.body.linked_customers, req.body.customer_id);
    }
    await legacy.save();
    const updatedLegacy = await ConsignorConsigneeMaster.findById(legacy._id)
      .populate('linked_customers', 'name common_name code city state gstin')
      .lean();
    return ApiResponse.success(res, updatedLegacy, 'Consignor / Consignee updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteConsignorConsignee = async (req, res, next) => {
  try {
    let doc = await CustomerMaster.findById(req.params.id);
    if (!doc) {
      doc = await ConsignorConsigneeMaster.findById(req.params.id);
    }
    if (!doc) {
      throw ApiError.notFound('Consignor / Consignee record not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    doc.isActive = !doc.isActive;
    await doc.save();
    return ApiResponse.success(res, doc, `Party ${doc.isActive ? 'activated' : 'deactivated'} successfully`);
  } catch (error) {
    next(error);
  }
};

export default {
  createConsignorConsignee,
  getConsignorConsignees,
  getConsignorConsigneeStats,
  getConsignorConsigneeById,
  updateConsignorConsignee,
  deleteConsignorConsignee,
};
