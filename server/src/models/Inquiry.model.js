import mongoose from 'mongoose';
import './CustomerMaster.model.js';
import './Company.model.js';
import './User.model.js';
import './Booking.model.js';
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
} from '../constants/statuses.js';

const getFYFromDate = (dt) => {
  const d = dt ? new Date(dt) : new Date();
  const safeD = isNaN(d.getTime()) ? new Date() : d;
  const yr = safeD.getFullYear();
  const startYr = safeD.getMonth() >= 3 ? yr : yr - 1;
  return `${String(startYr).slice(-2)}-${String(startYr + 1).slice(-2)}`;
};

const inquirySchema = new mongoose.Schema(
  {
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
      required: [true, 'Inquiry source (CHA or Forwarder) is required.'],
      enum: {
        values: ALL_INQUIRY_SOURCES,
        message: '{VALUE} is not a valid inquiry source. Allowed: CHA, Forwarder.',
      },
      index: true,
    },
    source_name: {
      type: String,
      trim: true,
      default: '',
    },
    source_contact: {
      type: String,
      trim: true,
      default: '',
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomerMaster',
      default: null,
      index: true,
    },
    customer_name: {
      type: String,
      required: [true, 'Customer / Client name is required.'],
      trim: true,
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
    container_size: {
      type: String,
      enum: [CONTAINER_SIZES.FT_20, CONTAINER_SIZES.FT_40, '40 ft HC'],
      default: CONTAINER_SIZES.FT_20,
    },
    container_type: {
      type: String,
      enum: ALL_CONTAINER_TYPES,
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
    commodity: {
      type: String,
      trim: true,
      default: '',
    },
    rate_quoted: {
      type: Number,
      default: 0,
      min: [0, 'Quoted rate cannot be negative.'],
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

  if (!this.inquiry_no) {
    const year = new Date().getFullYear();
    const prefix = `INQ-${year}-`;
    const lastDoc = await mongoose
      .model('Inquiry')
      .findOne({ inquiry_no: new RegExp(`^${prefix}`) })
      .sort({ createdAt: -1 })
      .select('inquiry_no')
      .lean();

    let nextSeq = 1;
    if (lastDoc?.inquiry_no) {
      const parsed = parseInt(String(lastDoc.inquiry_no).replace(prefix, ''), 10);
      if (!isNaN(parsed)) nextSeq = parsed + 1;
    }
    this.inquiry_no = `${prefix}${String(nextSeq).padStart(5, '0')}`;
  }

  next();
});

export const Inquiry = mongoose.model('Inquiry', inquirySchema);
export default Inquiry;

