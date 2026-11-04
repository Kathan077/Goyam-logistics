import mongoose from 'mongoose';
import { ALL_LOCATION_TYPES, LOCATION_TYPES } from '../constants/statuses.js';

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
      enum: {
        values: ALL_LOCATION_TYPES,
        message: '{VALUE} is not a valid location type. Allowed: yard, factory, port, ICD, CFS.',
      },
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
locationMasterSchema.index({ name: 'text', city: 'text' });

export const LocationMaster = mongoose.model('LocationMaster', locationMasterSchema);
export default LocationMaster;
