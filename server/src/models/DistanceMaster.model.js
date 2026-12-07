import mongoose from 'mongoose';
import { sanitizeOptionalObjectId } from '../utils/objectIdHelper.js';
import { safeRegex } from '../utils/regexHelper.js';

const routeStopSchema = new mongoose.Schema(
  {
    location: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

/**
 * Route, 4-Stage Container Movement Corridor & Distance Master Schema
 * Extends DistanceMaster to pre-disclose full 4-stage routes (used by Booking & LR dropdowns)
 */
const distanceMasterSchema = new mongoose.Schema(
  {
    route_name: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    route_code: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      index: true,
    },
    operation_type: {
      type: String,
      enum: ['Export', 'Import', 'Domestic', 'All'],
      default: 'Export',
      index: true,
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
      trim: true,
      default: '',
    },
    // 4-Stage Container Movement Presets (syncs cleanly into Booking & LR)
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
      type: [routeStopSchema],
      default: [],
    },
    drop_locations: {
      type: [routeStopSchema],
      default: [],
    },
    from_location: {
      type: String,
      required: [true, 'Origin / From location is required.'],
      trim: true,
      index: true,
    },
    to_location: {
      type: String,
      required: [true, 'Destination / To location is required.'],
      trim: true,
      index: true,
    },
    distance_km: {
      type: Number,
      default: 0,
      min: [0, 'Distance cannot be negative.'],
    },
    toll_charges: {
      type: Number,
      default: 0,
      min: [0, 'Toll charges cannot be negative.'],
    },
    estimated_duration_hours: {
      type: Number,
      default: null,
      min: [0, 'Duration cannot be negative.'],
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

// Non-unique lookup index so multiple 4-stage corridors with same origin/destination but different yards can coexist
distanceMasterSchema.index({ from_location: 1, to_location: 1 });

/**
 * Static method to find standard distance in either forward or reverse direction
 */
distanceMasterSchema.statics.findDistanceBetween = async function (origin, destination) {
  if (!origin || !destination) return null;

  const o = origin.trim();
  const d = destination.trim();

  // Try direct origin -> destination match
  let record = await this.findOne({
    from_location: safeRegex(o, 'i', { exact: true }),
    to_location: safeRegex(d, 'i', { exact: true }),
    isActive: true,
  });

  // If not found, try reverse match
  if (!record) {
    record = await this.findOne({
      from_location: safeRegex(d, 'i', { exact: true }),
      to_location: safeRegex(o, 'i', { exact: true }),
      isActive: true,
    });
  }

  return record || null;
};

export const DistanceMaster = mongoose.model('DistanceMaster', distanceMasterSchema);
export default DistanceMaster;
