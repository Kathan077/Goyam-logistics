import mongoose from 'mongoose';

/**
 * Shipping Line Master Schema based on SRS Section 3.3 & Section 7
 */
const shippingLineMasterSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Shipping line name is required.'],
      unique: true,
      trim: true,
      minlength: [2, 'Shipping line name must be at least 2 characters long.'],
      maxlength: [100, 'Shipping line name cannot exceed 100 characters.'],
      index: true,
    },
    code: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      index: true,
    },
    contact_person: {
      type: String,
      trim: true,
      default: '',
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      match: [/^(|\S+@\S+\.\S+)$/, 'Please provide a valid email address or leave empty.'],
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    address: {
      type: String,
      trim: true,
      default: '',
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

// Compound text index for fast search & autocomplete
shippingLineMasterSchema.index({ name: 'text', code: 'text', contact_person: 'text' });

export const ShippingLineMaster = mongoose.model('ShippingLineMaster', shippingLineMasterSchema);
export default ShippingLineMaster;
