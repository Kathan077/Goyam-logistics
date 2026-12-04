import mongoose from 'mongoose';
import { ALL_TRUCK_SIZES, TRUCK_SIZES, ALL_VEHICLE_TYPES, VEHICLE_TYPES } from '../constants/statuses.js';
import { isExpiringWithinDays, isExpired } from '../utils/dateHelper.js';
import { masterYearDocSchema } from './sharedDocSchema.js';

/**
 * Vehicle Master Schema based on SRS Section 4.5, 5.1 & Section 7
 */
const vehicleMasterSchema = new mongoose.Schema(
  {
    vehicle_number: {
      type: String,
      required: [true, 'Vehicle registration number is required.'],
      unique: true,
      trim: true,
      uppercase: true,
      minlength: [4, 'Vehicle number must be at least 4 characters.'],
      maxlength: [20, 'Vehicle number cannot exceed 20 characters.'],
      index: true,
    },
    truck_size: {
      type: String,
      required: [true, 'Truck physical size is required.'],
      trim: true,
      default: TRUCK_SIZES.SIZE_40,
      index: true,
    },
    type: {
      type: String,
      required: [true, 'Vehicle ownership type is required.'],
      trim: true,
      default: VEHICLE_TYPES.OWN,
      index: true,
    },
    transporter_name: {
      type: String,
      trim: true,
      default: '',
    },
    insurance_expiry: {
      type: Date,
      default: null,
    },
    fitness_expiry: {
      type: Date,
      default: null,
    },
    permit_expiry: {
      type: Date,
      default: null,
    },
    puc_expiry: {
      type: Date,
      default: null,
    },
    // Bidirectional Driver Link
    assigned_driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DriverMaster',
      default: null,
      index: true,
    },
    assigned_driver_name: {
      type: String,
      trim: true,
      default: '',
    },
    assigned_driver_mobile: {
      type: String,
      trim: true,
      default: '',
    },
    // Operating Company Ownership (All 3 Companies + Market/Other)
    owner_company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      index: true,
    },
    owner_company_name: {
      type: String,
      trim: true,
      default: '',
    },
    owner_company_code: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    owner_company_type: {
      type: String,
      trim: true,
      default: '',
    },
    owner_company_gstin: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    owner_details: {
      type: String,
      trim: true,
      default: '',
    },
    // Year-Wise Documents with Validation / Expiry Dates
    documents: {
      type: [masterYearDocSchema],
      default: [],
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
      virtuals: true,
      transform: (doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

/**
 * Instance method to check document validity and expiring alerts (SRS 9)
 */
vehicleMasterSchema.methods.getDocumentStatus = function () {
  const docs = [
    { name: 'Insurance', date: this.insurance_expiry },
    { name: 'Fitness', date: this.fitness_expiry },
    { name: 'Permit', date: this.permit_expiry },
    { name: 'PUC', date: this.puc_expiry },
  ];

  const expiredDocs = [];
  const expiringSoonDocs = [];

  for (const doc of docs) {
    if (doc.date) {
      if (isExpired(doc.date)) {
        expiredDocs.push({ document: doc.name, expiryDate: doc.date });
      } else if (isExpiringWithinDays(doc.date, 30)) {
        expiringSoonDocs.push({ document: doc.name, expiryDate: doc.date });
      }
    }
  }

  return {
    hasExpired: expiredDocs.length > 0,
    hasExpiringSoon: expiringSoonDocs.length > 0,
    expiredDocs,
    expiringSoonDocs,
  };
};

// Text index for autocomplete & search
vehicleMasterSchema.index({ vehicle_number: 'text', transporter_name: 'text' });

export const VehicleMaster = mongoose.model('VehicleMaster', vehicleMasterSchema);
export default VehicleMaster;
