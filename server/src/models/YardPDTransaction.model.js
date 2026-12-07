import mongoose from 'mongoose';
import { sanitizeOptionalObjectId } from '../utils/objectIdHelper.js';

/**
 * Yard / CFS Prepaid Deposit (PD) Account Ledger Transaction
 * Tracks Credits (Admin lump-sum deposit into Yard PD) and Debits (auto-synced from LR charges paid via PD Account).
 */
const yardPDTransactionSchema = new mongoose.Schema(
  {
    location: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LocationMaster',
      required: true,
      index: true,
    },
    yard_name: {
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
      min: [0, 'Transaction amount cannot be negative.'],
    },
    txn_date: {
      type: Date,
      default: Date.now,
      index: true,
    },
    payment_ref: {
      type: String,
      trim: true,
      default: '',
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
    charge_label: {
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

yardPDTransactionSchema.index({ location: 1, txn_date: -1 });
yardPDTransactionSchema.index({ lr: 1, lr_component_key: 1 });

export const YardPDTransaction = mongoose.model('YardPDTransaction', yardPDTransactionSchema);
export default YardPDTransaction;

