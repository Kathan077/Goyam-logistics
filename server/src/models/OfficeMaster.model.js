import mongoose from 'mongoose';

/**
 * Dispatch & Petty Cash Office / Branch Master Schema
 * Tracks physical dispatch offices (e.g., Sanand Office, Khodiyar Office)
 * independently from legal billing entities (Goyam, Shivshakti, Cameon).
 */
const officeMasterSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Office name is required.'],
      unique: true,
      trim: true,
      minlength: [2, 'Office name must be at least 2 characters long.'],
      maxlength: [100, 'Office name cannot exceed 100 characters.'],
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
    cash_opening_balance: {
      type: Number,
      default: 0,
    },
    low_cash_threshold: {
      type: Number,
      default: 5000,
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

officeMasterSchema.index({ name: 'text', code: 'text', city: 'text' });

export const OfficeMaster = mongoose.model('OfficeMaster', officeMasterSchema);

let seededOnce = false;

/**
 * Seed default Sanand & Khodiyar dispatch offices if none exist yet.
 */
export const ensureDefaultOffices = async () => {
  if (seededOnce) return;
  try {
    const count = await OfficeMaster.countDocuments({});
    if (count === 0) {
      await OfficeMaster.insertMany(
        [
          {
            name: 'Sanand Office',
            code: 'SAN',
            city: 'Sanand',
            address: 'Sanand ICD / GIDC Dispatch Desk',
            cash_opening_balance: 0,
            isActive: true,
          },
          {
            name: 'Khodiyar Office',
            code: 'KHD',
            city: 'Khodiyar',
            address: 'ICD Khodiyar Dispatch Desk',
            cash_opening_balance: 0,
            isActive: true,
          },
        ],
        { ordered: false }
      ).catch(() => {});
    }
    seededOnce = true;
  } catch {
    // Non-fatal during disconnected schema tests
  }
};

export default OfficeMaster;

