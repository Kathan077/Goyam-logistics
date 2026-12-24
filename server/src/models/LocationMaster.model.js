import mongoose from 'mongoose';
import { ALL_LOCATION_TYPES, LOCATION_TYPES } from '../constants/statuses.js';

/**
 * Embedded Yard Sub-schema under a Location (multiple yards per Location/Port/ICD)
 */
const locationYardSchema = new mongoose.Schema(
  {
    yard_name: { type: String, required: true, trim: true },
    yard_code: { type: String, trim: true, uppercase: true, default: '' },
    address: { type: String, trim: true, default: '' },
    contact_person: { type: String, trim: true, default: '' },
    contact_no: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

/**
 * Location Master Schema based on SRS Section 3.3, 4.5 & Section 7
 */
const locationMasterSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Location name is required.'],
      trim: true,
      minlength: [2, 'Location name must be at least 2 characters long.'],
      maxlength: [100, 'Location name cannot exceed 100 characters.'],
      index: true,
    },
    city: {
      type: String,
      required: [true, 'City name is required.'],
      trim: true,
      index: true,
    },
    type: {
      type: String,
      required: [true, 'Location type is required.'],
      trim: true,
      default: LOCATION_TYPES.YARD,
      index: true,
    },
    state: {
      type: String,
      trim: true,
      default: '',
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    pincode: {
      type: String,
      trim: true,
      default: '',
    },
    yards: {
      type: [locationYardSchema],
      default: [],
    },
    has_pd_account: {
      type: Boolean,
      default: false,
      index: true,
    },
    pd_opening_balance: {
      type: Number,
      default: 0,
    },
    pd_current_balance: {
      type: Number,
      default: 0,
    },
    pd_low_alert_threshold: {
      type: Number,
      default: 10000,
      min: 0,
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

// Prevent duplicate hub names in the same city
locationMasterSchema.index({ name: 1, city: 1 }, { unique: true });

// Text index for autocomplete & search
locationMasterSchema.index({ name: 'text', city: 'text', 'yards.yard_name': 'text' });

export const LocationMaster = mongoose.model('LocationMaster', locationMasterSchema);
export default LocationMaster;
