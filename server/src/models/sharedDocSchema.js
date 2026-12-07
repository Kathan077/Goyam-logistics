import mongoose from 'mongoose';

/**
 * Shared Mongoose Sub-Schema for Year-Wise Compliance Documents
 * Used by VehicleMaster & DriverMaster with adjacent Issue & Validation/Expiry dates.
 */
export const masterYearDocSchema = new mongoose.Schema(
  {
    doc_id: {
      type: String,
      trim: true,
      default: () => `DOC-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    },
    doc_year: {
      type: String,
      trim: true,
      default: '',
    },
    doc_scope: {
      type: String,
      enum: ['COMMON', 'YEAR_WISE', 'EXTRA'],
      default: 'YEAR_WISE',
    },
    doc_type: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    doc_label: {
      type: String,
      trim: true,
      default: '',
    },
    file_url: {
      type: String,
      trim: true,
      default: '',
    },
    file_name: {
      type: String,
      trim: true,
      default: '',
    },
    mime_type: {
      type: String,
      trim: true,
      default: '',
    },
    issue_date: {
      type: Date,
      default: null,
    },
    expiry_date: {
      type: Date,
      default: null,
    },
    is_lifetime: {
      type: Boolean,
      default: false,
    },
    is_extra: {
      type: Boolean,
      default: false,
    },
    uploaded_at: {
      type: Date,
      default: null,
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: false }
);

export const parseOptionalDate = (val) => {
  if (!val || val === 'null') return null;
  const dt = new Date(val);
  return isNaN(dt.getTime()) ? null : dt;
};

/**
 * Normalize an incoming documents array so dates and IDs stay clean across save/update.
 */
export const normalizeYearDocsArray = (docs) => {
  if (!Array.isArray(docs)) return [];
  return docs
    .filter((d) => d && (d.doc_type || d.doc_label || d.file_url || d.expiry_date || d.issue_date || d.remarks))
    .map((d, idx) => {
      const scopeRaw = String(d.doc_scope || 'YEAR_WISE').trim().toUpperCase();
      const docScope = ['COMMON', 'YEAR_WISE', 'EXTRA'].includes(scopeRaw) ? scopeRaw : 'YEAR_WISE';
      const isLifetime = Boolean(d.is_lifetime);
      const isExtra = Boolean(d.is_extra) || docScope === 'EXTRA';
      return {
        doc_id: String(d.doc_id || `DOC-${Date.now()}-${idx}`).trim(),
        doc_year: docScope === 'COMMON' ? 'COMMON' : String(d.doc_year || '').trim(),
        doc_scope: docScope,
        doc_type: String(d.doc_type || d.doc_label || 'OTHER').trim().toUpperCase(),
        doc_label: String(d.doc_label || d.doc_type || 'Document').trim(),
        file_url: String(d.file_url || '').trim(),
        file_name: String(d.file_name || '').trim(),
        mime_type: String(d.mime_type || '').trim(),
        issue_date: parseOptionalDate(d.issue_date),
        expiry_date: isLifetime ? null : parseOptionalDate(d.expiry_date),
        is_lifetime: isLifetime,
        is_extra: isExtra,
        uploaded_at: parseOptionalDate(d.uploaded_at),
        remarks: String(d.remarks || '').trim(),
      };
    });
};

