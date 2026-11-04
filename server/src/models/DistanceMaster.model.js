import mongoose from 'mongoose';

/**
 * Distance Master Schema based on SRS Section 4.5 & Section 7
 */
const distanceMasterSchema = new mongoose.Schema(
  {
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
      required: [true, 'Standard distance in KM is required.'],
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

// Compound unique index ensuring distinct origin-destination pairs
distanceMasterSchema.index({ from_location: 1, to_location: 1 }, { unique: true });

/**
 * Static method to find standard distance in either forward or reverse direction
 */
distanceMasterSchema.statics.findDistanceBetween = async function (origin, destination) {
  if (!origin || !destination) return null;

  const o = origin.trim();
  const d = destination.trim();

  // Try direct origin -> destination match
  let record = await this.findOne({
    from_location: new RegExp(`^${o}$`, 'i'),
    to_location: new RegExp(`^${d}$`, 'i'),
    isActive: true,
  });

  // If not found, try reverse match
  if (!record) {
    
    record = await this.findOne({
      from_location: new RegExp(`^${d}$`, 'i'),
      to_location: new RegExp(`^${o}$`, 'i'),
      isActive: true,
    });
  }

  return record || null;
};

export const DistanceMaster = mongoose.model('DistanceMaster', distanceMasterSchema);
export default DistanceMaster;
