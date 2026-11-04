import mongoose from 'mongoose';
import { ALL_ROLES } from '../constants/roles.js';

/**
 * System Notification & Alert Schema based on SRS Section 4.4 & Section 9
 */
const notificationSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Notification title is required.'],
      trim: true,
      minlength: [2, 'Title must be at least 2 characters.'],
      maxlength: [150, 'Title cannot exceed 150 characters.'],
    },
    message: {
      type: String,
      required: [true, 'Notification message is required.'],
      trim: true,
      minlength: [2, 'Message must be at least 2 characters.'],
      maxlength: [500, 'Message cannot exceed 500 characters.'],
    },
    type: {
      type: String,
      required: [true, 'Notification type is required.'],
      enum: {
        values: [
          'PENDING_CONTAINERS',
          'CUTOFF_APPROACHING',
          'DOC_EXPIRY',
          'POD_PENDING',
          'STALE_BOOKING',
          'CONTAINER_PURGE_DUE',
          'SYSTEM',
        ],
        message: '{VALUE} is not a valid notification type.',
      },
      index: true,
    },
    severity: {
      type: String,
      enum: {
        values: ['INFO', 'WARNING', 'CRITICAL'],
        message: '{VALUE} is not a valid severity level.',
      },
      default: 'INFO',
    },
    target_role: {
      type: String,
      enum: [...ALL_ROLES, 'ALL'],
      default: 'ALL',
      index: true,
    },
    target_user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    reference_id: {
      type: String,
      default: null,
      trim: true,
    },
    reference_model: {
      type: String,
      default: null,
      trim: true,
    },
    is_read: {
      type: Boolean,
      default: false,
      index: true,
    },
    read_at: {
      type: Date,
      default: null,
    },
    read_by: {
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

// High-speed compound index for fetching unread alerts per user role
notificationSchema.index({ target_role: 1, is_read: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);
export default Notification;
