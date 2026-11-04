import mongoose from 'mongoose';

/**
 * Container Register Schema based on SRS Section 1.3 & Section 6
 * This table is dedicated exclusively to active container number uniqueness
 * and automated retention window tracking (30 to 60 days).
 */
const containerRegisterSchema = new mongoose.Schema(
  {
    container_no: {
      type: String,
      required: [true, 'Container number is required.'],
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    lr: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LR',
      required: [true, 'Linked LR reference is required.'],
      index: true,
    },
    lr_no: {
      type: String,
      required: [true, 'LR number snapshot is required.'],
      uppercase: true,
      trim: true,
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: [true, 'Linked booking reference is required.'],
      index: true,
    },
    booking_no: {
      type: String,
      required: [true, 'Booking number snapshot is required.'],
      uppercase: true,
      trim: true,
    },
    effective_date: {
      type: Date,
      required: [true, 'Effective trip date is required.'],
      index: true,
    },
    removal_date: {
      type: Date,
      required: [true, 'Removal date is required.'],
      index: true,
    },
    retention_days: {
      type: Number,
      default: 30,
      min: [30, 'Retention days cannot be less than 30.'],
      max: [60, 'Retention days cannot exceed 60.'],
    },
    is_overridden: {
      type: Boolean,
      default: false,
    },
    override_reason: {
      type: String,
      trim: true,
      default: null,
    },
    overridden_by: {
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
 * Static method to check if a container number is actively in use
 */
containerRegisterSchema.statics.isContainerActive = async function (containerNumber) {
  if (!containerNumber) return false;
  const count = await this.countDocuments({
    container_no: containerNumber.trim().toUpperCase(),
  });
  return count > 0;
};

/**
 * Static method to find active register entry with linked LR details
 */
containerRegisterSchema.statics.findActiveEntry = async function (containerNumber) {
  if (!containerNumber) return null;
  return await this.findOne({
    container_no: containerNumber.trim().toUpperCase(),
  }).populate('lr', 'status planned_date departure_date vehicle_number driver_name');
};

export const ContainerRegister = mongoose.model('ContainerRegister', containerRegisterSchema);
export default ContainerRegister;
