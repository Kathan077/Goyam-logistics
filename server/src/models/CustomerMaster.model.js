import mongoose from 'mongoose';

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
    address: {
      type: String,
      trim: true,
      default: '',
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
