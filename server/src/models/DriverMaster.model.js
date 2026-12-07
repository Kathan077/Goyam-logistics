import mongoose from 'mongoose';
import { isExpiringWithinDays, isExpired, diffInDays } from '../utils/dateHelper.js';
import { masterYearDocSchema } from './sharedDocSchema.js';
import { sanitizeOptionalObjectId } from '../utils/objectIdHelper.js';

/**
 * Driver Master Schema based on SRS Section 4.5, 7, 8 & 9
 */
const driverMasterSchema = new mongoose.Schema(
  {
    driver_id: {
      type: String,
      trim: true,
      uppercase: true,
      unique: true,
      sparse: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Driver full name is required.'],
      trim: true,
      minlength: [2, 'Driver name must be at least 2 characters long.'],
      maxlength: [100, 'Driver name cannot exceed 100 characters.'],
      index: true,
    },
    mobile: {
      type: String,
      required: [true, 'Driver mobile number is required.'],
      trim: true,
      index: true,
    },
    mobile_numbers: {
      type: [
        new mongoose.Schema(
          {
            number: { type: String, trim: true, default: '' },
            label: { type: String, trim: true, default: 'Primary' },
            is_primary: { type: Boolean, default: false },
          },
          { _id: true }
        ),
      ],
      default: [],
    },
    licence_number: {
      type: String,
      required: [true, 'Driver licence number is required.'],
      unique: true,
      trim: true,
      uppercase: true,
      minlength: [5, 'Licence number must be at least 5 characters long.'],
      maxlength: [30, 'Licence number cannot exceed 30 characters.'],
      index: true,
    },
    licence_expiry: {
      type: Date,
      required: [true, 'Driver licence expiry date is required.'],
      index: true,
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    emergency_contact: {
      type: String,
      trim: true,
      default: '',
    },
    joining_date: {
      type: Date,
      default: null,
    },
    leaving_date: {
      type: Date,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    blood_group: {
      type: String,
      trim: true,
      default: '',
    },
    licence_type: {
      type: String,
      trim: true,
      default: 'HMV',
    },
    rto_issue_authority: {
      type: String,
      trim: true,
      default: '',
    },
    assigned_vehicle_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'VehicleMaster',
      default: null,
      set: sanitizeOptionalObjectId,
      index: true,
    },
    assigned_vehicle: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    vehicle_assigned_from: {
      type: Date,
      default: null,
    },
    vehicle_history: {
      type: [
        new mongoose.Schema(
          {
            vehicle: {
              type: mongoose.Schema.Types.ObjectId,
              ref: 'VehicleMaster',
              default: null,
              set: sanitizeOptionalObjectId,
            },
            vehicle_number: { type: String, trim: true, uppercase: true, default: '' },
            from_date: { type: Date, default: Date.now },
            to_date: { type: Date, default: null },
            is_current: { type: Boolean, default: true },
            notes: { type: String, trim: true, default: '' },
          },
          { _id: true }
        ),
      ],
      default: [],
    },
    owner_company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      set: sanitizeOptionalObjectId,
      index: true,
    },
    owner_company_name: {
      type: String,
      trim: true,
      default: '',
    },
    experience_years: {
      type: Number,
      default: 0,
    },
    carrier_type: {
      type: String,
      enum: ['OWN_FLEET', 'MARKET_ATTACHED'],
      default: 'OWN_FLEET',
    },
    status: {
      type: String,
      enum: ['AVAILABLE', 'ON_TRIP', 'ON_LEAVE', 'INACTIVE'],
      default: 'AVAILABLE',
      index: true,
    },
    aadhaar_number: {
      type: String,
      trim: true,
      default: '',
    },
    pan_number: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    bank_name: {
      type: String,
      trim: true,
      default: '',
    },
    bank_account_no: {
      type: String,
      trim: true,
      default: '',
    },
    bank_ifsc: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    upi_id: {
      type: String,
      trim: true,
      default: '',
    },
    bank_accounts: {
      type: [
        new mongoose.Schema(
          {
            bank_name: { type: String, trim: true, default: '' },
            account_holder_name: { type: String, trim: true, default: '' },
            bank_account_no: { type: String, trim: true, default: '' },
            bank_ifsc: { type: String, trim: true, uppercase: true, default: '' },
            upi_id: { type: String, trim: true, default: '' },
            is_primary: { type: Boolean, default: false },
            remarks: { type: String, trim: true, default: '' },
          },
          { _id: true }
        ),
      ],
      default: [],
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },
    documents: {
      type: [masterYearDocSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

/**
 * Instance method to check licence validity and warning status
 */
driverMasterSchema.methods.getLicenceStatus = function () {
  if (!this.licence_expiry) {
    return { isExpired: false, isExpiringSoon: false, daysRemaining: null };
  }

  const expired = isExpired(this.licence_expiry);
  const expiringSoon = isExpiringWithinDays(this.licence_expiry, 30);
  const daysRemaining = diffInDays(Date.now(), this.licence_expiry);

  return {
    isExpired: expired,
    isExpiringSoon: expiringSoon && !expired,
    daysRemaining,
  };
};

// Text index for driver lookup & autocomplete
driverMasterSchema.index({ driver_id: 'text', name: 'text', licence_number: 'text', mobile: 'text' });

export const DriverMaster = mongoose.model('DriverMaster', driverMasterSchema);
export default DriverMaster;
