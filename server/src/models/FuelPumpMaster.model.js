import mongoose from 'mongoose';
import { sanitizeOptionalObjectId } from '../utils/objectIdHelper.js';

/**
 * Fuel Pump Master Schema
 * Supports standard Ltr x Rate pumps AND Combined-Amount pumps (e.g. Munikrupa)
 * where both Diesel & Cash are issued on a single slip and billed as a lump sum.
 * Maps each pump to its nearest Dispatch / Cash Office (Sanand / Khodiyar).
 */
const fuelPumpMasterSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Fuel pump name is required.'],
      unique: true,
      trim: true,
      minlength: [2, 'Fuel pump name must be at least 2 characters.'],
      maxlength: [140, 'Fuel pump name cannot exceed 140 characters.'],
      index: true,
    },
    code: {
      type: String,
      trim: true,
      uppercase: true,
      unique: true,
      sparse: true,
      index: true,
    },
    office: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OfficeMaster',
      default: null,
      set: sanitizeOptionalObjectId,
      index: true,
    },
    office_name: {
      type: String,
      trim: true,
      default: '',
    },
    entry_mode: {
      type: String,
      enum: ['DETAILED_LTR_RATE', 'COMBINED_AMOUNT_ONLY'],
      default: 'DETAILED_LTR_RATE',
    },
    allows_cash_bundling: {
      type: Boolean,
      default: false,
    },
    default_diesel_rate: {
      type: Number,
      default: 0,
      min: 0,
    },
    city: {
      type: String,
      trim: true,
      default: '',
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    mobile: {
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
      transform: (doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

fuelPumpMasterSchema.index({ name: 'text', code: 'text', city: 'text', office_name: 'text' });

export const FuelPumpMaster = mongoose.model('FuelPumpMaster', fuelPumpMasterSchema);
export default FuelPumpMaster;

