import mongoose from 'mongoose';

/**
 * System Settings & Retention Policy Schema based on SRS Section 2, 3.4, 6.2 & 8
 */
const settingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'GLOBAL_CONFIG',
      unique: true,
      index: true,
    },
    // SRS 6.2: Default retention is 30 days. Admin can set any value from 30 to 60 days.
    retention_days: {
      type: Number,
      default: 30,
      min: [30, 'Retention period cannot be less than 30 days.'],
      max: [60, 'Retention period cannot exceed 60 days.'],
    },
    booking_prefix: {
      type: String,
      default: 'BK',
      trim: true,
      uppercase: true,
    },
    lr_prefix: {
      type: String,
      default: 'LR',
      trim: true,
      uppercase: true,
    },
    yearly_sequence_reset: {
      type: Boolean,
      default: true,
    },
    // SRS 3.4: Duplicate shipping line booking ref no: Block or Warn
    duplicate_ref_mode: {
      type: String,
      enum: {
        values: ['BLOCK', 'WARN'],
        message: '{VALUE} is not a valid duplicate ref mode. Allowed: BLOCK, WARN.',
      },
      default: 'BLOCK',
    },
    // SRS 8: Expired driver licence or vehicle documents: Block or Warn
    expired_doc_action: {
      type: String,
      enum: {
        values: ['BLOCK', 'WARN'],
        message: '{VALUE} is not a valid doc action mode. Allowed: BLOCK, WARN.',
      },
      default: 'WARN',
    },
    // Alert thresholds
    cutoff_alert_hours: {
      type: Number,
      default: 24,
      min: 1,
    },
    doc_expiry_alert_days: {
      type: Number,
      default: 30,
      min: 1,
    },
    updated_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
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

/**
 * Static method to fetch the active settings or create default instance if none exists
 */
settingSchema.statics.getSettings = async function () {
  let settings = await this.findOne({ key: 'GLOBAL_CONFIG' });
  if (!settings) {
    settings = await this.create({ key: 'GLOBAL_CONFIG' });
  }
  return settings;
};

export const Setting = mongoose.model('Setting', settingSchema);
export default Setting;
