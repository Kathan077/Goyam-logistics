import mongoose from 'mongoose';
import { Setting } from '../models/Setting.model.js';
import {
  formatSequenceNumber,
  getCurrentSequenceYear,
} from '../utils/sequenceGenerator.js';

/**
 * Mongoose Schema for Atomic Concurrency Counters
 * Stores atomic counter per entity and calendar year.
 */
const counterSchema = new mongoose.Schema(
  {
    entity: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    year: {
      type: Number,
      required: true,
    },
    seq: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

// Compound unique index ensuring distinct counter per entity and year
counterSchema.index({ entity: 1, year: 1 }, { unique: true });

// Prevent re-compiling model if already defined
export const Counter = mongoose.models.Counter || mongoose.model('Counter', counterSchema);

/**
 * Core atomic increment function ensuring race-condition-free serial generation
 * @param {string} entity 'BOOKING' or 'LR'
 * @param {string} defaultPrefix 'BK' or 'LR'
 * @returns {Promise<string>} e.g. 'BK-2026-00001'
 */
export const getNextSequenceNumber = async (entity, defaultPrefix) => {
  const settings = await Setting.getSettings();

  const currentYear = getCurrentSequenceYear();
  const trackingYear = settings.yearly_sequence_reset ? currentYear : 0;

  // Atomic increment with upsert
  const counterRecord = await Counter.findOneAndUpdate(
    { entity: entity.toUpperCase(), year: trackingYear },
    { $inc: { seq: 1 } },
    {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    }
  );

  const prefix =
    entity.toUpperCase() === 'BOOKING'
      ? settings.booking_prefix || defaultPrefix
      : settings.lr_prefix || defaultPrefix;

  return formatSequenceNumber(prefix, counterRecord.seq, currentYear, 5);
};

/**
 * Generate next unique Booking Number: BK-YYYY-XXXXX
 * Rule (SRS 3.4): Auto-generated, prefix and yearly reset configurable
 */
export const getNextBookingNumber = async () => {
  return await getNextSequenceNumber('BOOKING', 'BK');
};

/**
 * Generate next unique LR Number: LR-YYYY-XXXXX
 * Rule (SRS 4.4): Auto-generated, never reused even after cancellation
 */
export const getNextLRNumber = async () => {
  return await getNextSequenceNumber('LR', 'LR');
};

/**
 * Peek next preview sequence without incrementing (for UI form placeholders)
 */
export const peekNextSequence = async (entity, defaultPrefix) => {
  const settings = await Setting.getSettings();
  const currentYear = getCurrentSequenceYear();
  const trackingYear = settings.yearly_sequence_reset ? currentYear : 0;

  const counterRecord = await Counter.findOne({
    entity: entity.toUpperCase(),
    year: trackingYear,
  });

  const nextSeq = (counterRecord?.seq || 0) + 1;
  const prefix =
    entity.toUpperCase() === 'BOOKING'
      ? settings.booking_prefix || defaultPrefix
      : settings.lr_prefix || defaultPrefix;

  return formatSequenceNumber(prefix, nextSeq, currentYear, 5);
};

export default {
  Counter,
  getNextSequenceNumber,
  getNextBookingNumber,
  getNextLRNumber,
  peekNextSequence,
};
