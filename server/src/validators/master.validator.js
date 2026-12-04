import { z } from 'zod';
import {
  ALL_TRUCK_SIZES,
  ALL_VEHICLE_TYPES,
  VEHICLE_TYPES,
  ALL_LOCATION_TYPES,
} from '../constants/statuses.js';

/**
 * Opening Balance Bill Item Schema
 */
export const openingBalanceBillSchema = z.object({
  sr_no: z.number().int().optional().default(1),
  against_bill: z.string().trim().optional().default(''),
  bill_date: z.coerce.date().optional().nullable(),
  amount: z.number().optional().default(0),
});

const customerContactPersonInputSchema = z.object({
  slot_label: z.string().trim().optional().default(''),
  designation: z.string().trim().optional().default(''),
  name: z.string().trim().optional().default(''),
  mobile: z.string().trim().optional().default(''),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .default('')
    .refine((v) => !v || /^\S+@\S+\.\S+$/.test(v), 'Please provide a valid contact person email.'),
  is_primary: z.boolean().optional().default(false),
});

const customerDocumentInputSchema = z.object({
  doc_id: z.string().trim().optional().default(''),
  doc_year: z.string().trim().optional().default(''),
  doc_type: z.string().trim().toUpperCase().min(1),
  doc_label: z.string().trim().optional().default(''),
  file_url: z.string().trim().optional().default(''),
  file_name: z.string().trim().optional().default(''),
  mime_type: z.string().trim().optional().default(''),
  issue_date: z.coerce.date().optional().nullable().or(z.literal('')),
  expiry_date: z.coerce.date().optional().nullable().or(z.literal('')),
  uploaded_at: z.coerce.date().optional().nullable().or(z.literal('')),
  remarks: z.string().trim().optional().default(''),
});

/**
 * Customer Master validation schema
 */
export const customerMasterSchema = z.object({
  company: z.string().trim().optional().nullable(),
  name: z
    .string({ required_error: 'Customer name is required.' })
    .trim()
    .min(2, 'Customer name must be at least 2 characters.')
    .max(150, 'Customer name cannot exceed 150 characters.'),
  code: z.string().trim().toUpperCase().max(30).optional().default(''),
  address: z.string().trim().optional().default(''),
  city: z.string().trim().optional().default(''),
  state: z.string().trim().optional().default(''),
  state_code: z.string().trim().optional().default(''),
  gstin: z.string().trim().toUpperCase().optional().default(''),
  pan_no: z.string().trim().toUpperCase().optional().default(''),
  contact_person: z.string().trim().optional().default(''),
  phone: z.string().trim().optional().default(''),
  contact_no: z.string().trim().optional().default(''),
  email: z.string().trim().toLowerCase().email().optional().or(z.literal('')),
  contact_persons: z.array(customerContactPersonInputSchema).optional().default([]),
  remarks: z.string().trim().optional().default(''),
  referred_by: z.string().trim().optional().nullable().or(z.literal('')),
  referred_by_name: z.string().trim().optional().default(''),
  ref_company_name: z.string().trim().optional().default(''),
  ref_type: z.string().trim().optional().default(''),
  ref_person_name: z.string().trim().optional().default(''),
  ref_person_designation: z.string().trim().optional().default(''),
  tds: z.string().trim().optional().default(''),
  opening_balance_cr: z.number().optional().default(0),
  opening_balance_db: z.number().optional().default(0),
  opening_balance_bills: z.array(openingBalanceBillSchema).optional().default([]),
  documents: z.array(customerDocumentInputSchema).optional().default([]),
  isActive: z.boolean().optional().default(true),
});

/**
 * Shipping Line Master validation schema
 */
export const shippingLineMasterSchema = z.object({
  name: z
    .string({ required_error: 'Shipping line carrier name is required.' })
    .trim()
    .min(2, 'Name must be at least 2 characters.')
    .max(100, 'Name cannot exceed 100 characters.'),
  code: z.string().trim().toUpperCase().optional().default(''),
  contact_person: z.string().trim().optional().default(''),
  email: z.string().trim().toLowerCase().email().optional().or(z.literal('')),
  phone: z.string().trim().optional().default(''),
  address: z.string().trim().optional().default(''),
  isActive: z.boolean().optional().default(true),
});

/**
 * Vehicle Master validation schema
 * Rule (SRS Section 4.5 & 7): Transporter name required for market vehicles.
 */
export const vehicleMasterSchema = z
  .object({
    vehicle_number: z
      .string({ required_error: 'Vehicle registration number is required.' })
      .trim()
      .toUpperCase()
      .min(4, 'Vehicle number must be at least 4 characters.')
      .max(20, 'Vehicle number cannot exceed 20 characters.'),
    truck_size: z.string().trim().min(1, 'Truck size is required.'),
    type: z.string().trim().min(1, 'Vehicle type is required.'),
    transporter_name: z.string().trim().optional().default(''),
    insurance_expiry: z.coerce.date().optional().nullable(),
    fitness_expiry: z.coerce.date().optional().nullable(),
    permit_expiry: z.coerce.date().optional().nullable(),
    puc_expiry: z.coerce.date().optional().nullable(),
    assigned_driver: z.string().trim().optional().nullable().or(z.literal('')),
    assigned_driver_name: z.string().trim().optional().default(''),
    assigned_driver_mobile: z.string().trim().optional().default(''),
    owner_company: z.string().trim().optional().nullable().or(z.literal('')),
    owner_company_name: z.string().trim().optional().default(''),
    owner_company_code: z.string().trim().optional().default(''),
    owner_company_type: z.string().trim().optional().default(''),
    owner_company_gstin: z.string().trim().optional().default(''),
    owner_details: z.string().trim().optional().default(''),
    documents: z.array(customerDocumentInputSchema).optional().default([]),
    isActive: z.boolean().optional().default(true),
  })
  .refine(
    (data) => {
      if (data.type === VEHICLE_TYPES.MARKET) {
        return !!data.transporter_name && data.transporter_name.trim().length > 0;
      }
      return true;
    },
    {
      message: 'Transporter name is mandatory for market (hired) vehicles.',
      path: ['transporter_name'],
    }
  );

/**
 * Driver Master validation schema
 */
export const driverMasterSchema = z.object({
  name: z
    .string({ required_error: 'Driver full name is required.' })
    .trim()
    .min(2, 'Driver name must be at least 2 characters.')
    .max(100, 'Driver name cannot exceed 100 characters.'),
  mobile: z
    .string({ required_error: 'Driver mobile number is required.' })
    .trim()
    .min(10, 'Driver mobile must be at least 10 digits.'),
  licence_number: z
    .string({ required_error: 'Licence number is required.' })
    .trim()
    .toUpperCase()
    .min(5, 'Licence number must be at least 5 characters.')
    .max(30, 'Licence number cannot exceed 30 characters.'),
  licence_expiry: z.coerce.date({ required_error: 'Licence expiry date is required.' }),
  address: z.string().trim().optional().default(''),
  emergency_contact: z.string().trim().optional().default(''),
  isActive: z.boolean().optional().default(true),
  blood_group: z.string().trim().optional().default(''),
  licence_type: z.string().trim().optional().default('HMV'),
  rto_issue_authority: z.string().trim().optional().default(''),
  assigned_vehicle_id: z.string().trim().optional().nullable().or(z.literal('')),
  assigned_vehicle: z.string().trim().optional().default(''),
  owner_company: z.string().trim().optional().nullable().or(z.literal('')),
  owner_company_name: z.string().trim().optional().default(''),
  experience_years: z.coerce.number().optional().default(0),
  carrier_type: z.enum(['OWN_FLEET', 'MARKET_ATTACHED']).optional().default('OWN_FLEET'),
  status: z.enum(['AVAILABLE', 'ON_TRIP', 'ON_LEAVE', 'INACTIVE']).optional().default('AVAILABLE'),
  aadhaar_number: z.string().trim().optional().default(''),
  pan_number: z.string().trim().optional().default(''),
  bank_name: z.string().trim().optional().default(''),
  bank_account_no: z.string().trim().optional().default(''),
  bank_ifsc: z.string().trim().optional().default(''),
  upi_id: z.string().trim().optional().default(''),
  remarks: z.string().trim().optional().default(''),
  documents: z.array(customerDocumentInputSchema).optional().default([]),
});

/**
 * Location Master validation schema
 */
export const locationMasterSchema = z.object({
  name: z
    .string({ required_error: 'Location name is required.' })
    .trim()
    .min(2, 'Location name must be at least 2 characters.')
    .max(100, 'Location name cannot exceed 100 characters.'),
  city: z
    .string({ required_error: 'City name is required.' })
    .trim()
    .min(2, 'City name must be at least 2 characters.'),
  type: z.string().trim().min(1, 'Location type is required.'),
  state: z.string().trim().optional().default(''),
  address: z.string().trim().optional().default(''),
  pincode: z.string().trim().optional().default(''),
  isActive: z.boolean().optional().default(true),
});

/**
 * Distance Master validation schema
 */
export const distanceMasterSchema = z.object({
  from_location: z
    .string({ required_error: 'Origin location is required.' })
    .trim()
    .min(2, 'Origin location must be at least 2 characters.'),
  to_location: z
    .string({ required_error: 'Destination location is required.' })
    .trim()
    .min(2, 'Destination location must be at least 2 characters.'),
  distance_km: z
    .number({ required_error: 'Distance in KM is required.' })
    .min(0.1, 'Distance must be greater than zero.'),
  toll_charges: z.number().min(0, 'Toll charges cannot be negative.').optional().default(0),
  estimated_duration_hours: z.number().min(0).optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

/**
 * Expense Head Master validation schema
 */
export const expenseHeadMasterSchema = z.object({
  name: z
    .string({ required_error: 'Expense head name is required.' })
    .trim()
    .min(2, 'Expense head name must be at least 2 characters.')
    .max(100, 'Expense head name cannot exceed 100 characters.'),
  code: z.string().trim().toUpperCase().optional().default(''),
  category: z
    .enum(['DIRECT_TRIP', 'DRIVER_ADVANCE', 'MAINTENANCE', 'MARKET_HIRE', 'OTHER'])
    .optional()
    .default('DIRECT_TRIP'),
  description: z.string().trim().optional().default(''),
  isActive: z.boolean().optional().default(true),
});

export default {
  customerMasterSchema,
  shippingLineMasterSchema,
  vehicleMasterSchema,
  driverMasterSchema,
  locationMasterSchema,
  distanceMasterSchema,
  expenseHeadMasterSchema,
};
