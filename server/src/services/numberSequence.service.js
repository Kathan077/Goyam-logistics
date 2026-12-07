import mongoose from 'mongoose';
import { Setting } from '../models/Setting.model.js';
import { Company } from '../models/Company.model.js';
import {
  formatSequenceNumber,
  getCurrentSequenceYear,
} from '../utils/sequenceGenerator.js';

/**
 * Mongoose Schema for Atomic Per-Company Concurrency Counters
 * Stores isolated atomic counter per (company, entity, year).
 */
const counterSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      index: true,
    },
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

// Compound unique index ensuring distinct counter per company, entity and year
counterSchema.index({ company: 1, entity: 1, year: 1 }, { unique: true });

// Prevent re-compiling model if already defined
export const Counter = mongoose.models.Counter || mongoose.model('Counter', counterSchema);

let indexEnsurePromise = null;

/**
 * Drop legacy global { entity: 1, year: 1 } unique index if present and sync { company, entity, year } index.
 * Memoized once per process so runtime increments pay zero overhead.
 */
export const ensureCounterIndexes = async () => {
  if (!indexEnsurePromise) {
    indexEnsurePromise = (async () => {
      try {
        const exists = await Counter.collection.collectionExists?.().catch(() => true);
        if (exists !== false) {
          const indexes = await Counter.collection.indexes().catch(() => []);
          const legacyIdx = indexes.find(
            (idx) =>
              idx.key &&
              idx.key.entity === 1 &&
              idx.key.year === 1 &&
              !Object.prototype.hasOwnProperty.call(idx.key, 'company')
          );
          if (legacyIdx?.name) {
            await Counter.collection.dropIndex(legacyIdx.name);
          }
        }
        await Counter.syncIndexes();
      } catch (err) {
        indexEnsurePromise = null;
        throw err;
      }
    })();
  }
  return indexEnsurePromise;
};

/**
 * Normalize a company identifier into an ObjectId (or null for legacy/global fallback)
 */
const normalizeCompanyObjectId = (companyId) => {
  if (!companyId) return null;
  if (companyId instanceof mongoose.Types.ObjectId) return companyId;
  if (typeof companyId === 'object' && companyId._id) {
    return normalizeCompanyObjectId(companyId._id);
  }
  if (mongoose.Types.ObjectId.isValid(String(companyId))) {
    return new mongoose.Types.ObjectId(String(companyId));
  }
  return null;
};

/**
 * Derive clean company-specific prefixes & padding from Company document + Global Settings
 */
const resolveCompanySequenceMeta = async (companyId) => {
  const settings = await Setting.getSettings();
  const normalizedCompanyId = normalizeCompanyObjectId(companyId);

  let companyDoc = null;
  if (normalizedCompanyId) {
    companyDoc = await Company.findById(normalizedCompanyId)
      .select('code short_code booking_prefix lr_prefix sequence_pad_length name')
      .lean();
  }

  let shortCode = '';
  if (companyDoc?.short_code?.trim()) {
    shortCode = companyDoc.short_code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  } else if (companyDoc?.code?.trim()) {
    const firstToken = companyDoc.code.trim().toUpperCase().split('-')[0];
    shortCode = firstToken.replace(/[^A-Z0-9]/g, '').slice(0, 6);
  }

  const baseBookingPrefix = (settings.booking_prefix || 'BK').trim().toUpperCase();
  const baseLrPrefix = (settings.lr_prefix || 'LR').trim().toUpperCase();

  const bookingPrefix =
    companyDoc?.booking_prefix?.trim().toUpperCase() ||
    (shortCode ? `${shortCode}-${baseBookingPrefix}` : baseBookingPrefix);

  const lrPrefix =
    companyDoc?.lr_prefix?.trim().toUpperCase() ||
    (shortCode ? `${shortCode}-${baseLrPrefix}` : baseLrPrefix);

  const quotationPrefix = shortCode ? `${shortCode}-QT` : 'QT';

  const entryPrefix = shortCode ? `${shortCode}/B` : 'B';
  const lrEntryPrefix = shortCode ? `${shortCode}/LR` : 'LR';
  const padLength = companyDoc?.sequence_pad_length || 5;

  return {
    settings,
    companyObjectId: normalizedCompanyId,
    companyCode: companyDoc?.code || '',
    shortCode,
    bookingPrefix,
    lrPrefix,
    quotationPrefix,
    entryPrefix,
    lrEntryPrefix,
    padLength,
  };
};

/**
 * Convert financial year string (e.g. '26-27') into a numeric key for counter lookup
 */
const resolveFinYearTrackingKey = (finYear = '') => {
  const digits = String(finYear || '').replace(/\D/g, '');
  if (digits.length >= 4) return parseInt(digits.slice(0, 4), 10);
  const yr = getCurrentSequenceYear();
  return yr;
};

/**
 * Compute default Indian Financial Year string (e.g. '26-27')
 */
export const getDefaultFinYearString = (refDate = new Date()) => {
  const d = refDate instanceof Date && !isNaN(refDate.getTime()) ? refDate : new Date();
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const startYr = month >= 4 ? year : year - 1;
  const endYr = startYr + 1;
  return `${String(startYr).slice(-2)}-${String(endYr).slice(-2)}`;
};

/**
 * Atomic upsert-increment helper that retries on rare simultaneous-first-upsert E11000 race
 * when a brand-new company counter document is created by concurrent requests at the same millisecond.
 */
const atomicBumpCounter = async (filter) => {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await Counter.findOneAndUpdate(
        filter,
        { $inc: { seq: 1 } },
        {
          upsert: true,
          new: true,
          setDefaultsOnInsert: true,
        }
      );
    } catch (err) {
      if (err?.code === 11000 && attempt < 4) {
        continue;
      }
      throw err;
    }
  }
  throw new Error('Failed to bump sequence counter cleanly after concurrent retries.');
};

/**
 * Core atomic increment function ensuring race-condition-free per-company serial generation
 * @param {string} entity 'BOOKING' | 'LR' | 'BOOKING_ENTRY'
 * @param {string} defaultPrefix 'BK' or 'LR'
 * @param {string|ObjectId|null} [companyId] Active operating company ID
 * @returns {Promise<string>} e.g. 'WET-BK-2026-00001'
 */
export const getNextSequenceNumber = async (entity, defaultPrefix, companyId = null) => {
  await ensureCounterIndexes();

  const meta = await resolveCompanySequenceMeta(companyId);
  const currentYear = getCurrentSequenceYear();
  const trackingYear = meta.settings.yearly_sequence_reset ? currentYear : 0;
  const normalizedEntity = entity.toUpperCase();

  const counterRecord = await atomicBumpCounter({
    company: meta.companyObjectId,
    entity: normalizedEntity,
    year: trackingYear,
  });

  const prefix =
    normalizedEntity === 'BOOKING'
      ? meta.bookingPrefix || defaultPrefix
      : normalizedEntity === 'QUOTATION'
        ? meta.quotationPrefix || defaultPrefix
        : meta.lrPrefix || defaultPrefix;

  return formatSequenceNumber(prefix, counterRecord.seq, currentYear, meta.padLength);
};

/**
 * Generate next unique per-company Booking Number: <COMP>-BK-YYYY-XXXXX
 */
export const getNextBookingNumber = async (companyId = null) => {
  return await getNextSequenceNumber('BOOKING', 'BK', companyId);
};

/**
 * Generate next unique per-company Quotation / Inquiry Number: <COMP>-QT-YYYY-XXXXX
 */
export const getNextQuotationNumber = async (companyId = null) => {
  return await getNextSequenceNumber('QUOTATION', 'QT', companyId);
};

/**
 * Generate next unique per-company LR Number: <COMP>-LR-YYYY-XXXXX
 * Strictly independent from Booking counter; never reused.
 */
export const getNextLRNumber = async (companyId = null) => {
  return await getNextSequenceNumber('LR', 'LR', companyId);
};

/**
 * Generate next atomic per-company Entry No: <COMP>/B/<FY>/<00001>
 * Replaces race-prone countDocuments() + 1.
 */
export const getNextEntryNumber = async (companyId = null, finYear = '') => {
  await ensureCounterIndexes();

  const meta = await resolveCompanySequenceMeta(companyId);
  const resolvedFinYear = (finYear || '').trim() || getDefaultFinYearString();
  const trackingKey = resolveFinYearTrackingKey(resolvedFinYear);

  const counterRecord = await atomicBumpCounter({
    company: meta.companyObjectId,
    entity: 'BOOKING_ENTRY',
    year: trackingKey,
  });

  const padded = String(Math.max(1, counterRecord.seq)).padStart(meta.padLength, '0');
  return `${meta.entryPrefix}/${resolvedFinYear}/${padded}`;
};

/**
 * Generate strictly independent atomic per-company LR Entry No: <COMP>/LR/<FY>/<00001>
 * Counts physical LR dispatches independently of Booking Entry No.
 */
export const getNextLREntryNumber = async (companyId = null, finYear = '') => {
  await ensureCounterIndexes();

  const meta = await resolveCompanySequenceMeta(companyId);
  const resolvedFinYear = (finYear || '').trim() || getDefaultFinYearString();
  const trackingKey = resolveFinYearTrackingKey(resolvedFinYear);

  const counterRecord = await atomicBumpCounter({
    company: meta.companyObjectId,
    entity: 'LR_ENTRY',
    year: trackingKey,
  });

  const padded = String(Math.max(1, counterRecord.seq)).padStart(meta.padLength, '0');
  return `${meta.lrEntryPrefix}/${resolvedFinYear}/${padded}`;
};

/**
 * Peek next preview sequence without incrementing (for read-only UI live preview)
 */
export const peekNextSequence = async (entity, defaultPrefix, companyId = null) => {
  await ensureCounterIndexes();

  const meta = await resolveCompanySequenceMeta(companyId);
  const currentYear = getCurrentSequenceYear();
  const trackingYear = meta.settings.yearly_sequence_reset ? currentYear : 0;
  const normalizedEntity = entity.toUpperCase();

  const counterRecord = await Counter.findOne({
    company: meta.companyObjectId,
    entity: normalizedEntity,
    year: trackingYear,
  }).lean();

  const nextSeq = (counterRecord?.seq || 0) + 1;
  const prefix =
    normalizedEntity === 'BOOKING'
      ? meta.bookingPrefix || defaultPrefix
      : normalizedEntity === 'QUOTATION'
        ? meta.quotationPrefix || defaultPrefix
        : meta.lrPrefix || defaultPrefix;

  return formatSequenceNumber(prefix, nextSeq, currentYear, meta.padLength);
};

export const peekNextQuotationNumber = async (companyId = null) => {
  return await peekNextSequence('QUOTATION', 'QT', companyId);
};

/**
 * Peek next Entry No without incrementing
 */
export const peekNextEntryNumber = async (companyId = null, finYear = '') => {
  await ensureCounterIndexes();

  const meta = await resolveCompanySequenceMeta(companyId);
  const resolvedFinYear = (finYear || '').trim() || getDefaultFinYearString();
  const trackingKey = resolveFinYearTrackingKey(resolvedFinYear);

  const counterRecord = await Counter.findOne({
    company: meta.companyObjectId,
    entity: 'BOOKING_ENTRY',
    year: trackingKey,
  }).lean();

  const nextSeq = (counterRecord?.seq || 0) + 1;
  const padded = String(nextSeq).padStart(meta.padLength, '0');
  return `${meta.entryPrefix}/${resolvedFinYear}/${padded}`;
};

export const peekNextLREntryNumber = async (companyId = null, finYear = '') => {
  await ensureCounterIndexes();

  const meta = await resolveCompanySequenceMeta(companyId);
  const resolvedFinYear = (finYear || '').trim() || getDefaultFinYearString();
  const trackingKey = resolveFinYearTrackingKey(resolvedFinYear);

  const counterRecord = await Counter.findOne({
    company: meta.companyObjectId,
    entity: 'LR_ENTRY',
    year: trackingKey,
  }).lean();

  const nextSeq = (counterRecord?.seq || 0) + 1;
  const padded = String(nextSeq).padStart(meta.padLength, '0');
  return `${meta.lrEntryPrefix}/${resolvedFinYear}/${padded}`;
};

/**
 * Generate next unique sequential Driver ID: DRV-0001, DRV-0002, ...
 * Atomic MongoDB counter bump guarantees race-free numbering under concurrent driver creation.
 */
export const getNextDriverId = async (highestExistingSeq = 0) => {
  await ensureCounterIndexes();

  if (highestExistingSeq > 0) {
    await Counter.findOneAndUpdate(
      { company: null, entity: 'DRIVER_ID', year: 0 },
      { $max: { seq: highestExistingSeq } },
      { upsert: true, setDefaultsOnInsert: true }
    );
  }

  const counterRecord = await atomicBumpCounter({
    company: null,
    entity: 'DRIVER_ID',
    year: 0,
  });

  return `DRV-${String(Math.max(1, counterRecord.seq)).padStart(4, '0')}`;
};

/**
 * Peek next Driver ID without incrementing (for live preview in Driver Registration Modal)
 */
export const peekNextDriverId = async (highestExistingSeq = 0) => {
  await ensureCounterIndexes();
  const counterRecord = await Counter.findOne({
    company: null,
    entity: 'DRIVER_ID',
    year: 0,
  }).lean();
  const baseSeq = Math.max(counterRecord?.seq || 0, highestExistingSeq || 0);
  return `DRV-${String(baseSeq + 1).padStart(4, '0')}`;
};

/**
 * Returns true if caller left serial blank or explicitly passed 'AUTO' sentinel
 */
export const isAutoSequenceInput = (value) => {
  const clean = String(value || '').trim().toUpperCase();
  return !clean || clean === 'AUTO';
};

/**
 * Save a Mongoose document whose serial field is generated atomically.
 * Retries safely up to maxAttempts if an older manual/legacy record causes E11000 on save.
 */
export const saveWithAutoSequenceRetry = async ({
  buildDocument,
  generateNextFn,
  uniqueField = 'lr_no',
  maxAttempts = 5,
}) => {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const seqNo = await generateNextFn();
    const doc = buildDocument(seqNo);
    try {
      return await doc.save();
    } catch (err) {
      const isDuplicateUniqueField =
        err?.code === 11000 &&
        (err?.keyPattern?.[uniqueField] || String(err?.message || '').includes(uniqueField));
      if (isDuplicateUniqueField && attempt < maxAttempts - 1) {
        continue;
      }
      throw err;
    }
  }
  throw new Error(`Failed to allocate unique ${uniqueField} after ${maxAttempts} concurrent attempts.`);
};

export default {
  Counter,
  ensureCounterIndexes,
  getDefaultFinYearString,
  isAutoSequenceInput,
  saveWithAutoSequenceRetry,
  getNextSequenceNumber,
  getNextBookingNumber,
  getNextLRNumber,
  getNextQuotationNumber,
  getNextEntryNumber,
  getNextDriverId,
  peekNextDriverId,
  peekNextSequence,
  peekNextQuotationNumber,
  peekNextEntryNumber,
};
