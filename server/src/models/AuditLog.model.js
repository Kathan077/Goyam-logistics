import mongoose from 'mongoose';

/**
 * Immutable Audit Log Schema based on SRS Section 2, 4.7 & Section 12
 * Captures all creates, edits, cancellations, status transitions, date modifications,
 * PDF downloads, admin overrides, and automated retention purges.
 * NOTE: Records in this collection are strictly tamper-proof and immutable.
 */
const auditLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    user_name: {
      type: String,
      default: 'System',
      trim: true,
    },
    user_role: {
      type: String,
      default: 'SYSTEM',
      trim: true,
    },
    entity: {
      type: String,
      required: [true, 'Entity name is required.'],
      trim: true,
      index: true, // e.g. 'Booking', 'LR', 'ContainerRegister', 'CustomerMaster', etc.
    },
    entity_id: {
      type: String,
      required: [true, 'Entity ID / reference is required.'],
      trim: true,
      index: true,
    },
    action: {
      type: String,
      required: [true, 'Action type is required.'],
      enum: {
        values: [
          'CREATE',
          'UPDATE',
          'CANCEL',
          'STATUS_CHANGE',
          'DATE_CHANGE',
          'DOWNLOAD',
          'ADMIN_OVERRIDE',
          'PURGE',
        ],
        message: '{VALUE} is not a valid audit action.',
      },
      index: true,
    },
    field: {
      type: String,
      default: null,
      trim: true,
    },
    old_value: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    new_value: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    details: {
      type: String,
      default: '',
      trim: true,
    },
    ip_address: {
      type: String,
      default: null,
    },
    user_agent: {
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

// High-speed compound index for viewing audit trail by entity and timeline
auditLogSchema.index({ entity: 1, entity_id: 1, createdAt: -1 });

/**
 * Strict Immutability Guard:
 * Prevent any update or delete operations on audit logs
 */
const blockMutation = function (next) {
  const err = new Error('[SECURITY VIOLATION] Audit log records are strictly immutable and cannot be updated or deleted.');
  next(err);
};

auditLogSchema.pre('updateOne', blockMutation);
auditLogSchema.pre('updateMany', blockMutation);
auditLogSchema.pre('findOneAndUpdate', blockMutation);
auditLogSchema.pre('deleteOne', blockMutation);
auditLogSchema.pre('deleteMany', blockMutation);
auditLogSchema.pre('findOneAndDelete', blockMutation);

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
export default AuditLog;
