import mongoose from 'mongoose';

/**
 * Company Schema — Multi-Entity Architecture for Goyam Group
 * Supports both GST and Non-GST Registered operating companies
 */
const companySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Company name is required.'],
      trim: true,
      index: true,
    },
    code: {
      type: String,
      required: [true, 'Company code is required.'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ['GST', 'NON_GST'],
      default: 'GST',
      required: true,
      index: true,
    },
    isGst: {
      type: Boolean,
      default: true,
      index: true,
    },
    gstin: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    pan: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    state: {
      type: String,
      trim: true,
      default: 'Gujarat',
    },
    stateCode: {
      type: String,
      trim: true,
      default: '24',
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    tagline: {
      type: String,
      trim: true,
      default: '',
    },
    badgeColor: {
      type: String,
      enum: ['blue', 'emerald', 'amber', 'purple', 'orange'],
      default: 'blue',
    },
    short_code: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    booking_prefix: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    lr_prefix: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    sequence_pad_length: {
      type: Number,
      default: 5,
      min: 3,
      max: 8,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const Company = mongoose.model('Company', companySchema);
export default Company;
