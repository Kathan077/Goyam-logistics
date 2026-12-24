import mongoose from 'mongoose';
import { sanitizeOptionalObjectId } from '../utils/objectIdHelper.js';

/**
 * Statutory Document Sub-schema (GST, PAN, TDS Certificate, Signed KYC Form)
 */
const customerDocumentSchema = new mongoose.Schema(
  {
    doc_type: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    doc_year: {
      type: String,
      trim: true,
      default: '',
    },
    doc_label: {
      type: String,
      trim: true,
      default: '',
    },
    file_url: {
      type: String,
      trim: true,
      default: '',
    },
    file_name: {
      type: String,
      trim: true,
      default: '',
    },
    mime_type: {
      type: String,
      trim: true,
      default: '',
    },
    issue_date: {
      type: Date,
      default: null,
    },
    expiry_date: {
      type: Date,
      default: null,
    },
    uploaded_at: {
      type: Date,
      default: null,
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: false }
);

/**
 * Opening Balance Bill Item Schema
 */
const openingBalanceBillSchema = new mongoose.Schema(
  {
    sr_no: { type: Number, default: 1 },
    against_bill: { type: String, trim: true, default: '' },
    bill_date: { type: Date, default: null },
    amount: { type: Number, default: 0 },
  },
  { _id: false }
);

/**
 * Multi-Role Contact Person Sub-schema (Person 1-4+: Director, Sales, Accountant, Operations, Custom)
 */
const customerContactPersonSchema = new mongoose.Schema(
  {
    slot_label: { type: String, trim: true, default: '' },
    designation: { type: String, trim: true, default: '' },
    name: { type: String, trim: true, default: '' },
    mobile: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    is_primary: { type: Boolean, default: false },
  },
  { _id: false }
);

/**
 * Factory / Plant Unit Address Sub-schema (supports multiple dispatch/unloading plants)
 */
const factoryAddressSchema = new mongoose.Schema(
  {
    unit_number: { type: String, trim: true, default: '' },
    unit_name: { type: String, trim: true, default: '' },
    short_name: { type: String, trim: true, maxlength: 60, default: '' },
    area_name: { type: String, trim: true, default: '' },
    area_code: { type: String, trim: true, uppercase: true, default: '' },
    address: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    pincode: { type: String, trim: true, default: '' },
    contact_person: { type: String, trim: true, default: '' },
    contact_no: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

/**
 * 4-Way Operation-Aware Relationship Rule: Customer -> Consignor -> Consignee -> Billing Party
 */
const partyLinkRuleSchema = new mongoose.Schema(
  {
    operation_type: {
      type: String,
      enum: ['All', 'Export', 'Import', 'Domestic'],
      default: 'All',
    },
    consignor_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomerMaster',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    consignor_name: { type: String, trim: true, default: '' },
    consignee_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomerMaster',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    consignee_name: { type: String, trim: true, default: '' },
    billing_party_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomerMaster',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    billing_party_name: { type: String, trim: true, default: '' },
    factory_unit_number: { type: String, trim: true, default: '' },
    is_default: { type: Boolean, default: false },
    notes: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

/**
 * Owned / Attached Vehicle summary stored symmetrically from VehicleMaster
 */
const ownedVehicleSchema = new mongoose.Schema(
  {
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'VehicleMaster',
      required: true,
    },
    vehicle_number: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    truck_size: {
      type: String,
      trim: true,
      default: '',
    },
    type: {
      type: String,
      trim: true,
      default: 'Market',
    },
    attached_at: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

/**
 * Customer Master Schema based on SRS Section 3.3, Section 7 & ERP Master Standard
 */
const customerMasterSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'Operating transport company reference is required.'],
      index: true,
    },
    code: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Customer / Company name is required.'],
      trim: true,
      minlength: [2, 'Customer name must be at least 2 characters long.'],
      maxlength: [150, 'Customer name cannot exceed 150 characters.'],
      index: true,
    },
    common_name: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    customer_category: {
      type: String,
      enum: ['CONSIGNOR_CONSIGNEE', 'BOTH', 'CHA', 'FORWARDER', 'DOMESTIC', 'TRANSPORTER', 'OTHER', 'EXPORTER', 'IMPORTER', 'CHA_FORWARDER'],
      default: 'CONSIGNOR_CONSIGNEE',
      index: true,
    },
    area_name: {
      type: String,
      trim: true,
      default: '',
    },
    area_code: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    courier_same_as_gst: {
      type: Boolean,
      default: false,
    },
    courier_address: {
      type: String,
      trim: true,
      default: '',
    },
    courier_city: {
      type: String,
      trim: true,
      default: '',
    },
    courier_state: {
      type: String,
      trim: true,
      default: '',
    },
    courier_pincode: {
      type: String,
      trim: true,
      default: '',
    },
    factory_addresses: {
      type: [factoryAddressSchema],
      default: [],
    },
    city: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    state: {
      type: String,
      trim: true,
      default: '',
    },
    state_code: {
      type: String,
      trim: true,
      default: '',
    },
    pincode: {
      type: String,
      trim: true,
      default: '',
    },
    party_roles: {
      is_customer: { type: Boolean, default: true, index: true },
      is_consignor: { type: Boolean, default: false, index: true },
      is_consignee: { type: Boolean, default: false, index: true },
      is_billing_party: { type: Boolean, default: false, index: true },
      is_cha_forwarder: { type: Boolean, default: false, index: true },
      is_vehicle_owner: { type: Boolean, default: false, index: true },
    },
    linked_customers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CustomerMaster',
        index: true,
      },
    ],
    lr_only: {
      type: Boolean,
      default: false,
      index: true,
    },
    party_link_rules: {
      type: [partyLinkRuleSchema],
      default: [],
    },
    gstin: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    pan_no: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    contact_person: {
      type: String,
      trim: true,
      default: '',
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    contact_no: {
      type: String,
      trim: true,
      default: '',
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      match: [/^(|\S+@\S+\.\S+)$/, 'Please provide a valid email address or leave empty.'],
    },
    contact_persons: {
      type: [customerContactPersonSchema],
      default: [],
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },
    referred_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomerMaster',
      default: null,
      set: sanitizeOptionalObjectId,
      index: true,
    },
    referred_by_name: {
      type: String,
      trim: true,
      default: '',
    },
    ref_company_name: {
      type: String,
      trim: true,
      default: '',
    },
    ref_type: {
      type: String,
      trim: true,
      default: '',
    },
    ref_person_name: {
      type: String,
      trim: true,
      default: '',
    },
    ref_person_designation: {
      type: String,
      trim: true,
      default: '',
    },
    tds: {
      type: String,
      trim: true,
      default: '',
    },
    opening_balance_cr: {
      type: Number,
      default: 0,
    },
    opening_balance_db: {
      type: Number,
      default: 0,
    },
    opening_balance_bills: {
      type: [openingBalanceBillSchema],
      default: [],
    },
    documents: {
      type: [customerDocumentSchema],
      default: [],
    },
    party_category: {
      type: String,
      enum: ['CUSTOMER', 'VEHICLE_OWNER', 'TRANSPORTER', 'BOTH'],
      default: 'CUSTOMER',
      index: true,
    },
    ledger_group: {
      type: String,
      enum: ['Sundry Debtors', 'Sundry Creditors', 'Other'],
      default: 'Sundry Debtors',
      index: true,
    },
    billing_mode: {
      type: String,
      enum: ['DIRECT', 'REFERRED_PARTY', 'CUSTOM_BILLING_PARTY'],
      default: 'DIRECT',
    },
    billing_party: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomerMaster',
      default: null,
      set: sanitizeOptionalObjectId,
      index: true,
    },
    billing_party_name: { type: String, trim: true, default: '' },
    billing_party_gstin: { type: String, trim: true, uppercase: true, default: '' },
    billing_party_pan: { type: String, trim: true, uppercase: true, default: '' },
    billing_party_address: { type: String, trim: true, default: '' },
    billing_party_city: { type: String, trim: true, default: '' },
    billing_party_state: { type: String, trim: true, default: '' },
    billing_party_state_code: { type: String, trim: true, default: '' },
    billing_party_contact_person: { type: String, trim: true, default: '' },
    billing_party_phone: { type: String, trim: true, default: '' },
    billing_party_email: { type: String, trim: true, lowercase: true, default: '' },
    billing_party_tds: { type: String, trim: true, default: '' },
    owned_vehicles: {
      type: [ownedVehicleSchema],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

/**
 * Synchronize structured contact_persons <-> legacy contact_person / contact_no / phone
 * and referral company fields (reused by both pre('save') and updateCustomer).
 */
export const normalizeCustomerContactsAndReferral = (target) => {
  if (!target || typeof target !== 'object') return target;

  if (Array.isArray(target.contact_persons)) {
    const cleaned = target.contact_persons
      .map((p, idx) => ({
        slot_label: String(p?.slot_label || `Person ${idx + 1}`).trim(),
        designation: String(p?.designation || '').trim(),
        name: String(p?.name || '').trim(),
        mobile: String(p?.mobile || '').trim(),
        email: String(p?.email || '').trim().toLowerCase(),
        is_primary: Boolean(p?.is_primary),
      }))
      .filter((p) => p.name || p.mobile || p.email || p.designation);

    target.contact_persons = cleaned;

    const populated = cleaned.find((p) => p.is_primary && (p.name || p.mobile))
      || cleaned.find((p) => p.name || p.mobile);

    if (populated) {
      if (populated.name) target.contact_person = populated.name;
      if (populated.mobile) {
        target.contact_no = populated.mobile;
        target.phone = populated.mobile;
      }
    }
  }

  if (target.phone && !target.contact_no) {
    target.contact_no = target.phone;
  } else if (target.contact_no && !target.phone) {
    target.phone = target.contact_no;
  }

  const refCompany = String(target.ref_company_name || '').trim();
  const refLegacyName = String(target.referred_by_name || '').trim();
  if (refCompany && !refLegacyName) {
    target.referred_by_name = refCompany;
  } else if (refLegacyName && !refCompany) {
    target.ref_company_name = refLegacyName;
  }

  if (target.gstin && String(target.gstin).trim().length >= 12 && !target.pan_no) {
    target.pan_no = String(target.gstin).trim().toUpperCase().substring(2, 12);
  }
  if (target.gstin && String(target.gstin).trim().length >= 2 && !target.state_code) {
    target.state_code = String(target.gstin).trim().substring(0, 2);
  }

  // Normalize unified party_roles
  const rawRoles = target.party_roles && typeof target.party_roles === 'object' ? target.party_roles : {};
  target.party_roles = {
    is_customer: rawRoles.is_customer !== undefined ? Boolean(rawRoles.is_customer) : !Boolean(target.lr_only),
    is_consignor: Boolean(rawRoles.is_consignor) || ['CONSIGNOR_CONSIGNEE', 'BOTH'].includes(target.customer_category),
    is_consignee: Boolean(rawRoles.is_consignee) || ['CONSIGNOR_CONSIGNEE', 'BOTH'].includes(target.customer_category),
    is_billing_party: Boolean(rawRoles.is_billing_party),
    is_cha_forwarder:
      Boolean(rawRoles.is_cha_forwarder) ||
      ['CHA', 'FORWARDER', 'CHA_FORWARDER'].includes(target.customer_category),
    is_vehicle_owner:
      Boolean(rawRoles.is_vehicle_owner) ||
      ['VEHICLE_OWNER', 'TRANSPORTER', 'BOTH'].includes(target.party_category) ||
      target.customer_category === 'TRANSPORTER',
  };

  if (Array.isArray(target.party_link_rules)) {
    const cleanId = (v) => (v && mongoose.Types.ObjectId.isValid(String(v)) ? new mongoose.Types.ObjectId(String(v)) : null);
    target.party_link_rules = target.party_link_rules
      .map((r) => ({
        operation_type: ['All', 'Export', 'Import', 'Domestic'].includes(r?.operation_type) ? r.operation_type : 'All',
        consignor_id: cleanId(r?.consignor_id),
        consignor_name: String(r?.consignor_name || '').trim(),
        consignee_id: cleanId(r?.consignee_id),
        consignee_name: String(r?.consignee_name || '').trim(),
        billing_party_id: cleanId(r?.billing_party_id),
        billing_party_name: String(r?.billing_party_name || '').trim(),
        factory_unit_number: String(r?.factory_unit_number || '').trim(),
        is_default: Boolean(r?.is_default),
        notes: String(r?.notes || '').trim(),
      }))
      .filter((r) => r.consignor_name || r.consignee_name || r.billing_party_name || r.consignor_id || r.consignee_id || r.billing_party_id);
  }

  if (Array.isArray(target.factory_addresses)) {
    target.factory_addresses = target.factory_addresses
      .map((fa, idx) => ({
        unit_number: String(fa?.unit_number || '').trim() || `Unit ${idx + 1}`,
        unit_name: String(fa?.unit_name || '').trim(),
        short_name: String(fa?.short_name || '').trim(),
        area_name: String(fa?.area_name || '').trim(),
        area_code: String(fa?.area_code || '').trim().toUpperCase(),
        address: String(fa?.address || '').trim(),
        city: String(fa?.city || '').trim(),
        state: String(fa?.state || '').trim(),
        pincode: String(fa?.pincode || '').trim(),
        contact_person: String(fa?.contact_person || '').trim(),
        contact_no: String(fa?.contact_no || '').trim(),
      }))
      .filter((fa) => fa.unit_name || fa.short_name || fa.address || fa.city || fa.pincode || fa.area_name || fa.area_code);
  }

  if (Array.isArray(target.documents)) {
    const parseOptDate = (d) => {
      if (!d) return null;
      const dt = new Date(d);
      return isNaN(dt.getTime()) ? null : dt;
    };
    target.documents = target.documents
      .filter((doc) => doc && doc.doc_type)
      .map((doc) => ({
        doc_type: String(doc.doc_type).trim().toUpperCase(),
        doc_year: String(doc.doc_year || '').trim(),
        doc_label: String(doc.doc_label || doc.doc_type || '').trim(),
        file_url: String(doc.file_url || '').trim(),
        file_name: String(doc.file_name || '').trim(),
        mime_type: String(doc.mime_type || '').trim(),
        issue_date: parseOptDate(doc.issue_date),
        expiry_date: parseOptDate(doc.expiry_date),
        uploaded_at: parseOptDate(doc.uploaded_at),
        remarks: String(doc.remarks || '').trim(),
      }))
      .filter((doc) => doc.file_url || doc.issue_date || doc.expiry_date || doc.remarks);
  }

  return target;
};

// Pre-save hook: auto-extract PAN & State Code from GSTIN if available, and sync contacts/referral
customerMasterSchema.pre('save', function (next) {
  normalizeCustomerContactsAndReferral(this);

  if (this.gstin && this.gstin.length === 15) {
    if (!this.pan_no) {
      this.pan_no = this.gstin.substring(2, 12).toUpperCase();
    }
    if (!this.state_code) {
      this.state_code = this.gstin.substring(0, 2);
    }
  }

  next();
});

// Compound unique index: customer names are unique within each operating transport company
customerMasterSchema.index({ company: 1, name: 1 }, { unique: true });

// Compound index for sorting by creation date under company
customerMasterSchema.index({ company: 1, createdAt: -1 });

// Compound text index for autocomplete and fast search
customerMasterSchema.index({ name: 'text', contact_person: 'text', city: 'text', code: 'text' });

export const CustomerMaster = mongoose.model('CustomerMaster', customerMasterSchema);
export default CustomerMaster;
