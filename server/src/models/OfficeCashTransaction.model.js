import mongoose from 'mongoose';
import { sanitizeOptionalObjectId } from '../utils/objectIdHelper.js';

/**
 * Multi-Office Petty Cashbook Ledger Transaction
 * Independently tracks cash issued to & spent by physical offices (Sanand Office, Khodiyar Office)
 * across ALL legal billing companies (Goyam, Shivshakti, Cameon).
 */
const officeCashTransactionSchema = new mongoose.Schema(
  {
    office: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OfficeMaster',
      required: true,
      index: true,
    },
    office_name: {
      type: String,
      required: true,
      trim: true,
    },
    txn_type: {
      type: String,
      enum: ['CREDIT', 'DEBIT'],
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: [0, 'Cash amount cannot be negative.'],
    },
    txn_date: {
      type: Date,
      default: Date.now,
      index: true,
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      set: sanitizeOptionalObjectId,
      index: true,
    },
    company_name: {
      type: String,
      trim: true,
      default: '',
    },
    source_type: {
      type: String,
      enum: ['ADMIN_TOPUP', 'LR_ADVANCE', 'LR_DIESEL', 'LR_CHARGE', 'MANUAL_ADJUSTMENT'],
      default: 'LR_CHARGE',
      index: true,
    },
    lr: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LR',
      default: null,
      set: sanitizeOptionalObjectId,
      index: true,
    },
    lr_no: {
      type: String,
      trim: true,
      default: '',
    },
    lr_component_key: {
      type: String,
      trim: true,
      default: '',
    },
    expense_head: {
      type: String,
      trim: true,
      default: '',
    },
    vehicle_number: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    fuel_pump_name: {
      type: String,
      trim: true,
      default: '',
    },
    yard_name: {
      type: String,
      trim: true,
      default: '',
    },
    payment_ref: {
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
    created_by_name: {
      type: String,
      trim: true,
      default: '',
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

officeCashTransactionSchema.index({ office: 1, txn_date: -1 });
officeCashTransactionSchema.index({ lr: 1, lr_component_key: 1 });

export const OfficeCashTransaction = mongoose.model('OfficeCashTransaction', officeCashTransactionSchema);
export default OfficeCashTransaction;

