import mongoose from 'mongoose';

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

// Pre-save hook: auto-extract PAN & State Code from GSTIN if available, and sync phone/contact_no
customerMasterSchema.pre('save', function (next) {
  if (this.phone && !this.contact_no) {
    this.contact_no = this.phone;
  } else if (this.contact_no && !this.phone) {
    this.phone = this.contact_no;
  }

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
