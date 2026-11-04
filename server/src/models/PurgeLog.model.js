import mongoose from 'mongoose';

/**
 * Purge Log Schema based on SRS Section 6.4 (Safeguards Rule 4)
 * Records audit logs of each daily scheduled container retention purge run.
 */
const purgeLogSchema = new mongoose.Schema(
  {
    run_date: {
      type: Date,
      default: Date.now,
      index: true,
    },
    purged_count: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    purged_containers: {
      type: [String],
      default: [],
    },
    // Containers whose removal date passed but trip was not Delivered/Closed (SRS 6.4 Safeguard 2)
    skipped_active_trips_count: {
      type: Number,
      default: 0,
      min: 0,
    },
    skipped_containers: {
      type: [String],
      default: [],
    },
    execution_duration_ms: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: {
        values: ['SUCCESS', 'FAILED'],
        message: '{VALUE} is not a valid purge log status.',
      },
      default: 'SUCCESS',
      index: true,
    },
    error_message: {
      type: String,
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

export const PurgeLog = mongoose.model('PurgeLog', purgeLogSchema);
export default PurgeLog;
