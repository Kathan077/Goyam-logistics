import mongoose from 'mongoose';
import './Company.model.js';
import './User.model.js';
import { sanitizeOptionalObjectId } from '../utils/objectIdHelper.js';
import {
  ALL_PURCHASE_CATEGORIES,
  PURCHASE_CATEGORIES,
  ALL_PURCHASE_PAYMENT_STATUS,
  PURCHASE_PAYMENT_STATUS,
} from '../constants/statuses.js';

const getFYFromDate = (dt) => {
  const d = dt ? new Date(dt) : new Date();
  const safeD = isNaN(d.getTime()) ? new Date() : d;
  const yr = safeD.getFullYear();
  const startYr = safeD.getMonth() >= 3 ? yr : yr - 1;
  return `${String(startYr).slice(-2)}-${String(startYr + 1).slice(-2)}`;
};

const purchaseItemSchema = new mongoose.Schema(
  {
    item_name: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: [0.01, 'Quantity must be greater than 0.'] },
    unit: { type: String, trim: true, default: 'Nos' },
    rate: { type: Number, required: true, min: [0, 'Rate cannot be negative.'] },
    gst_percent: { type: Number, default: 18, min: 0, max: 100 },
    line_total: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const purchaseSchema = new mongoose.Schema(
  {
    purchase_no: {
      type: String,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    purchase_date: {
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
      required: [true, 'Operating company is required.'],
      index: true,
    },
    vendor_name: {
      type: String,
      required: [true, 'Vendor / Supplier name is required.'],
      trim: true,
      index: true,
    },
    vendor_gstin: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    vendor_phone: {
      type: String,
      trim: true,
      default: '',
    },
    bill_no: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      index: true,
    },
    bill_date: {
      type: Date,
      default: null,
    },
    category: {
      type: String,
      trim: true,
      default: PURCHASE_CATEGORIES.SPARE_PARTS,
      index: true,
    },
    vehicle_number: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    items: {
      type: [purchaseItemSchema],
      default: [],
    },
    subtotal_amount: { type: Number, default: 0, min: 0 },
    gst_amount: { type: Number, default: 0, min: 0 },
    total_amount: { type: Number, default: 0, min: 0 },
    paid_amount: { type: Number, default: 0, min: 0 },
    balance_amount: { type: Number, default: 0, min: 0 },
    payment_status: {
      type: String,
      enum: {
        values: ALL_PURCHASE_PAYMENT_STATUS,
        message: '{VALUE} is not a valid payment status.',
      },
      default: PURCHASE_PAYMENT_STATUS.PENDING,
      index: true,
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

purchaseSchema.index({ company: 1, category: 1, payment_status: 1 });
purchaseSchema.index({ company: 1, createdAt: -1 });

purchaseSchema.pre('save', async function (next) {
  if (!this.financial_year) {
    this.financial_year = getFYFromDate(this.purchase_date || new Date());
  }

  if (Array.isArray(this.items) && this.items.length > 0) {
    let sub = 0;
    let gstSum = 0;
    this.items = this.items.map((item) => {
      const qty = Number(item.quantity) || 0;
      const rate = Number(item.rate) || 0;
      const gstPct = Number(item.gst_percent) || 0;
      const base = Math.round(qty * rate * 100) / 100;
      const gstVal = Math.round(base * (gstPct / 100) * 100) / 100;
      sub += base;
      gstSum += gstVal;
      return {
        item_name: String(item.item_name || '').trim(),
        quantity: qty,
        unit: item.unit || 'Nos',
        rate,
        gst_percent: gstPct,
        line_total: Math.round((base + gstVal) * 100) / 100,
      };
    });
    this.subtotal_amount = Math.round(sub * 100) / 100;
    this.gst_amount = Math.round(gstSum * 100) / 100;
    this.total_amount = Math.round((sub + gstSum) * 100) / 100;
  } else {
    this.total_amount = Math.round((Number(this.total_amount) || Number(this.subtotal_amount) || 0) * 100) / 100;
  }

  const paid = Math.max(0, Math.min(Number(this.paid_amount) || 0, this.total_amount));
  this.paid_amount = Math.round(paid * 100) / 100;
  this.balance_amount = Math.max(0, Math.round((this.total_amount - this.paid_amount) * 100) / 100);

  if (this.total_amount > 0 && this.balance_amount === 0) {
    this.payment_status = PURCHASE_PAYMENT_STATUS.PAID;
  } else if (this.paid_amount > 0 && this.balance_amount > 0) {
    this.payment_status = PURCHASE_PAYMENT_STATUS.PARTIAL;
  } else if (!this.payment_status || this.payment_status === PURCHASE_PAYMENT_STATUS.PAID) {
    this.payment_status = this.paid_amount >= this.total_amount && this.total_amount > 0
      ? PURCHASE_PAYMENT_STATUS.PAID
      : PURCHASE_PAYMENT_STATUS.PENDING;
  }

  if (!this.purchase_no) {
    const year = new Date().getFullYear();
    const prefix = `PUR-${year}-`;
    const lastDoc = await mongoose
      .model('Purchase')
      .findOne({ purchase_no: new RegExp(`^${prefix}`) })
      .sort({ createdAt: -1 })
      .select('purchase_no')
      .lean();

    let nextSeq = 1;
    if (lastDoc?.purchase_no) {
      const parsed = parseInt(String(lastDoc.purchase_no).replace(prefix, ''), 10);
      if (!isNaN(parsed)) nextSeq = parsed + 1;
    }
    this.purchase_no = `${prefix}${String(nextSeq).padStart(5, '0')}`;
  }

  next();
});

export const Purchase = mongoose.model('Purchase', purchaseSchema);
export default Purchase;

