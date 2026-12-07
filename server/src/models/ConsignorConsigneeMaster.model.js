import mongoose from 'mongoose';
import './Company.model.js';
import './CustomerMaster.model.js';
import { sanitizeOptionalObjectId } from '../utils/objectIdHelper.js';

export const CONSIGNOR_CONSIGNEE_ROLES = Object.freeze({
  CONSIGNOR: 'Consignor',
  CONSIGNEE: 'Consignee',
  BOTH: 'Both',
});

export const ALL_CONSIGNOR_CONSIGNEE_ROLES = Object.freeze(Object.values(CONSIGNOR_CONSIGNEE_ROLES));

/**
 * Dedicated Master for Consignor & Consignee Parties
 * Supports linking one party to one or multiple CustomerMaster records (e.g., "Lok Katha Pvt Ltd")
 * OR standalone / LR-only entries whose address & GSTIN are pulled automatically on Booking & LR.
 */
const consignorConsigneeMasterSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'Operating company context is required.'],
      index: true,
    },
    party_role: {
      type: String,
      enum: ALL_CONSIGNOR_CONSIGNEE_ROLES,
      default: CONSIGNOR_CONSIGNEE_ROLES.BOTH,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Consignor / Consignee firm name is required.'],
      trim: true,
    },
    code: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    linked_customers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CustomerMaster',
        set: sanitizeOptionalObjectId,
        index: true,
      },
    ],
    lr_only: {
      type: Boolean,
      default: false,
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
    mobile: {
      type: String,
      trim: true,
      default: '',
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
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
      virtuals: true,
      transform: (doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

consignorConsigneeMasterSchema.index({ company: 1, name: 1 });
consignorConsigneeMasterSchema.index({ company: 1, party_role: 1, isActive: 1 });

consignorConsigneeMasterSchema.pre('save', function (next) {
  if (this.gstin && this.gstin.length >= 2 && !this.state_code) {
    this.state_code = this.gstin.substring(0, 2);
  }
  if (this.gstin && this.gstin.length >= 12 && !this.pan_no) {
    this.pan_no = this.gstin.substring(2, 12);
  }
  next();
});

export const ConsignorConsigneeMaster =
  mongoose.models.ConsignorConsigneeMaster ||
  mongoose.model('ConsignorConsigneeMaster', consignorConsigneeMasterSchema);

export default ConsignorConsigneeMaster;

