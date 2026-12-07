import mongoose from 'mongoose';
import './CustomerMaster.model.js';
import './Company.model.js';
import './User.model.js';
import './Booking.model.js';
import { sanitizeOptionalObjectId } from '../utils/objectIdHelper.js';
import {
  ALL_INQUIRY_SOURCES,
  ALL_INQUIRY_STATUSES,
  INQUIRY_STATUSES,
  ALL_OPERATION_TYPES,
  OPERATION_TYPES,
  CONTAINER_SIZES,
  ALL_CONTAINER_TYPES,
  CONTAINER_TYPES,
  ALL_CONTAINER_CATEGORIES,
  CONTAINER_CATEGORY,
  ALL_GAUGE_TYPES,
  GAUGE_TYPES,
  ALL_DIMENSION_UNITS,
  DIMENSION_UNITS,
} from '../constants/statuses.js';

const inquiryContainerLineSchema = new mongoose.Schema(
  {
    container_size: { type: String, trim: true, default: '20 ft' },
    custom_size: { type: String, trim: true, default: '' },
    container_type: { type: String, trim: true, default: CONTAINER_TYPES.DRY },
    container_category: { type: String, enum: ALL_CONTAINER_CATEGORIES, default: CONTAINER_CATEGORY.IMP },
    quantity: { type: Number, default: 1, min: 1 },
    is_loose: { type: Boolean, default: false },
    length: { type: Number, default: 0, min: 0 },
    width: { type: Number, default: 0, min: 0 },
    height: { type: Number, default: 0, min: 0 },
    dimension_unit: { type: String, enum: ALL_DIMENSION_UNITS, default: DIMENSION_UNITS.FEET },
    weight_mt: { type: Number, default: 0, min: 0 },
    cargo_description: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const inquiryChargeSchema = new mongoose.Schema(
  {
    charge_type: { type: String, trim: true, default: 'Basic Freight / Transportation' },
    custom_charge_label: { type: String, trim: true, default: '' },
    charge_basis: { type: String, trim: true, default: 'Per Trip' },
    quantity: { type: Number, default: 1, min: 0 },
    rate: { type: Number, default: 0, min: 0 },
    amount: { type: Number, default: 0, min: 0 },
    remarks: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const inquiryStopSchema = new mongoose.Schema(
  {
    location: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const getFYFromDate = (dt) => {
  const d = dt ? new Date(dt) : new Date();
  const safeD = isNaN(d.getTime()) ? new Date() : d;
  const yr = safeD.getFullYear();
  const startYr = safeD.getMonth() >= 3 ? yr : yr - 1;
  return `${String(startYr).slice(-2)}-${String(startYr + 1).slice(-2)}`;
};

const inquirySchema = new mongoose.Schema(
  {
    quotation_no: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    inquiry_no: {
      type: String,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    inquiry_date: {
      type: Date,
      default: Date.now,
      index: true,
    },
    financial_year: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'Operating company is required for inquiry.'],
      index: true,
    },
    inquiry_source: {
      type: String,
      required: [true, 'Inquiry source is required.'],
      enum: {
        values: ALL_INQUIRY_SOURCES,
        message: '{VALUE} is not a valid inquiry source.',
      },
      index: true,
    },
    source_entity_type: {
      type: String,
      trim: true,
      default: '',
    },
    source_name: {
      type: String,
      trim: true,
      default: '',
    },
    source_mobile: {
      type: String,
      trim: true,
      default: '',
    },
    source_contact: {
      type: String,
      trim: true,
      default: '',
    },
    source_state: {
      type: String,
      trim: true,
      default: '',
    },
    source_city: {
      type: String,
      trim: true,
      default: '',
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomerMaster',
      default: null,
      set: sanitizeOptionalObjectId,
      index: true,
    },
    customer_name: {
      type: String,
      required: [true, 'Customer / Client name is required.'],
      trim: true,
    },
    customer_mobile: {
      type: String,
      trim: true,
      default: '',
    },
    customer_state: {
      type: String,
      trim: true,
      default: '',
    },
    customer_city: {
      type: String,
      trim: true,
      default: '',
    },
    operation_type: {
      type: String,
      enum: {
        values: ALL_OPERATION_TYPES,
        message: '{VALUE} is not a valid operation type. Allowed: Import, Export.',
      },
      default: OPERATION_TYPES.EXPORT,
      index: true,
    },
    gauge_type: {
      type: String,
      enum: ALL_GAUGE_TYPES,
      default: GAUGE_TYPES.IN_GAUGE,
      index: true,
    },
    container_lines: {
      type: [inquiryContainerLineSchema],
      default: [],
    },
    container_size: {
      type: String,
      trim: true,
      default: CONTAINER_SIZES.FT_20,
    },
    container_type: {
      type: String,
      trim: true,
      default: CONTAINER_TYPES.DRY,
    },
    container_category: {
      type: String,
      enum: ALL_CONTAINER_CATEGORIES,
      default: CONTAINER_CATEGORY.IMP,
    },
    container_quantity: {
      type: Number,
      default: 1,
      min: [1, 'Quantity must be at least 1.'],
    },
    is_loose: {
      type: Boolean,
      default: false,
    },
    dimension_unit: {
      type: String,
      enum: ALL_DIMENSION_UNITS,
      default: DIMENSION_UNITS.FEET,
    },
    cargo_length: {
      type: Number,
      default: 0,
      min: 0,
    },
    cargo_width: {
      type: Number,
      default: 0,
      min: 0,
    },
    cargo_height: {
      type: Number,
      default: 0,
      min: 0,
    },
    cargo_weight_mt: {
      type: Number,
      default: 0,
      min: 0,
    },
    // 4-Stage Container Pickup & Drop Route (Matching LR & Booking)
    selected_route_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DistanceMaster',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    empty_start_location: {
      type: String,
      trim: true,
      default: '',
    },
    empty_container_pickup_location: {
      type: String,
      trim: true,
      default: '',
    },
    loaded_pickup_location: {
      type: String,
      trim: true,
      default: '',
    },
    loaded_container_drop_location: {
      type: String,
      trim: true,
      default: '',
    },
    pickup_locations: {
      type: [inquiryStopSchema],
      default: [],
    },
    drop_locations: {
      type: [inquiryStopSchema],
      default: [],
    },
    pickup_location: {
      type: String,
      trim: true,
      default: '',
    },
    drop_location: {
      type: String,
      trim: true,
      default: '',
    },
    total_distance_km: {
      type: Number,
      default: 0,
      min: 0,
    },
    toll_expense: {
      type: Number,
      default: 0,
      min: 0,
    },
    commodity: {
      type: String,
      trim: true,
      default: '',
    },
    charges: {
      type: [inquiryChargeSchema],
      default: [],
    },
    total_charges: {
      type: Number,
      default: 0,
      min: 0,
    },
    rate_quoted: {
      type: Number,
      default: 0,
      min: [0, 'Quoted rate cannot be negative.'],
    },
    rate_valid_from: {
      type: Date,
      default: null,
      index: true,
    },
    rate_valid_to: {
      type: Date,
      default: null,
      index: true,
    },
    is_active_rate_card: {
      type: Boolean,
      default: false,
      index: true,
    },
    rate_revision_reason: {
      type: String,
      trim: true,
      default: '',
    },
    superseded_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Inquiry',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    status: {
      type: String,
      enum: {
        values: ALL_INQUIRY_STATUSES,
        message: '{VALUE} is not a valid inquiry status.',
      },
      default: INQUIRY_STATUSES.OPEN,
      index: true,
    },
    linked_booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    linked_booking_no: {
      type: String,
      trim: true,
      default: '',
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },
    created_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      set: sanitizeOptionalObjectId,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

inquirySchema.index({ company: 1, inquiry_source: 1, status: 1 });
inquirySchema.index({ company: 1, createdAt: -1 });

inquirySchema.pre('save', async function (next) {
  if (!this.financial_year) {
    this.financial_year = getFYFromDate(this.inquiry_date || new Date());
  }

  // Sync quotation_no <-> inquiry_no cleanly
  if (this.quotation_no && !this.inquiry_no) {
    this.inquiry_no = this.quotation_no;
  }
  if (!this.quotation_no && this.inquiry_no) {
    this.quotation_no = this.inquiry_no;
  }

  if (!this.quotation_no && !this.inquiry_no) {
    const year = new Date().getFullYear();
    const prefix = `QT-${year}-`;
    const lastDoc = await mongoose
      .model('Inquiry')
      .findOne({ $or: [{ quotation_no: new RegExp(`^${prefix}`) }, { inquiry_no: new RegExp(`^${prefix}`) }] })
      .sort({ createdAt: -1 })
      .select('quotation_no inquiry_no')
      .lean();

    let nextSeq = 1;
    const prevCode = lastDoc?.quotation_no || lastDoc?.inquiry_no;
    if (prevCode) {
      const parsed = parseInt(String(prevCode).replace(prefix, ''), 10);
      if (!isNaN(parsed)) nextSeq = parsed + 1;
    }
    const generated = `${prefix}${String(nextSeq).padStart(5, '0')}`;
    this.quotation_no = generated;
    this.inquiry_no = generated;
  }

  // Sync charges sum -> total_charges & rate_quoted
  if (Array.isArray(this.charges) && this.charges.length > 0) {
    const sum = this.charges.reduce((acc, c) => acc + (Number(c.amount) || 0), 0);
    this.total_charges = Math.round(sum * 100) / 100;
    this.rate_quoted = this.total_charges;
  } else {
    this.total_charges = Number(this.rate_quoted) || 0;
  }

  // Sync primary container summary from container_lines when provided
  if (Array.isArray(this.container_lines) && this.container_lines.length > 0) {
    const first = this.container_lines[0];
    this.container_size = first.container_size === 'Other' && first.custom_size ? first.custom_size : (first.container_size || '20 ft');
    this.container_type = first.container_type || CONTAINER_TYPES.DRY;
    this.container_category = first.container_category || CONTAINER_CATEGORY.IMP;
    this.container_quantity = this.container_lines.reduce((s, r) => s + (Number(r.quantity) || 1), 0);
    this.is_loose = this.container_lines.some((r) => r.is_loose || r.container_size === 'Loose');
    const dimRow = this.container_lines.find((r) => (Number(r.length) || 0) > 0 || (Number(r.width) || 0) > 0 || (Number(r.height) || 0) > 0);
    if (dimRow) {
      this.cargo_length = Number(dimRow.length) || 0;
      this.cargo_width = Number(dimRow.width) || 0;
      this.cargo_height = Number(dimRow.height) || 0;
      this.dimension_unit = dimRow.dimension_unit || this.dimension_unit || DIMENSION_UNITS.FEET;
      this.cargo_weight_mt = this.container_lines.reduce((s, r) => s + (Number(r.weight_mt) || 0), 0);
    }
  }

  // Sync pickup_location / drop_location summary from 4-stage route fields
  if (!this.pickup_location) {
    this.pickup_location = this.loaded_pickup_location || this.empty_container_pickup_location || this.empty_start_location || '';
  }
  if (!this.drop_location) {
    this.drop_location = this.loaded_container_drop_location || '';
  }

  next();
});

export const Inquiry = mongoose.model('Inquiry', inquirySchema);
export default Inquiry;

