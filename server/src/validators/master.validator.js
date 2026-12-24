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
  doc_scope: z.enum(['COMMON', 'YEAR_WISE', 'EXTRA']).optional().default('YEAR_WISE'),
  doc_type: z.string().trim().toUpperCase().min(1),
  doc_label: z.string().trim().optional().default(''),
  file_url: z.string().trim().optional().default(''),
  file_name: z.string().trim().optional().default(''),
  mime_type: z.string().trim().optional().default(''),
  issue_date: z.coerce.date().optional().nullable().or(z.literal('')),
  expiry_date: z.coerce.date().optional().nullable().or(z.literal('')),
  is_lifetime: z.boolean().optional().default(false),
  is_extra: z.boolean().optional().default(false),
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
  common_name: z.string().trim().optional().default(''),
  customer_category: z
    .enum(['CONSIGNOR_CONSIGNEE', 'BOTH', 'CHA', 'FORWARDER', 'DOMESTIC', 'TRANSPORTER', 'OTHER', 'EXPORTER', 'IMPORTER', 'CHA_FORWARDER'])
    .optional()
    .default('CONSIGNOR_CONSIGNEE'),
  area_name: z.string().trim().optional().default(''),
  area_code: z.string().trim().toUpperCase().optional().default(''),
  code: z.string().trim().toUpperCase().max(30).optional().default(''),
  address: z.string().trim().optional().default(''),
  courier_same_as_gst: z.boolean().optional().default(false),
  courier_address: z.string().trim().optional().default(''),
  courier_city: z.string().trim().optional().default(''),
  courier_state: z.string().trim().optional().default(''),
  courier_pincode: z.string().trim().optional().default(''),
  factory_addresses: z
    .array(
      z.object({
        unit_number: z.string().trim().optional().default(''),
        unit_name: z.string().trim().optional().default(''),
        short_name: z.string().trim().max(60).optional().default(''),
        area_name: z.string().trim().optional().default(''),
        area_code: z.string().trim().toUpperCase().optional().default(''),
        address: z.string().trim().optional().default(''),
        city: z.string().trim().optional().default(''),
        state: z.string().trim().optional().default(''),
        pincode: z.string().trim().optional().default(''),
        contact_person: z.string().trim().optional().default(''),
        contact_no: z.string().trim().optional().default(''),
      })
    )
    .optional()
    .default([]),
  city: z.string().trim().optional().default(''),
  state: z.string().trim().optional().default(''),
  state_code: z.string().trim().optional().default(''),
  pincode: z.string().trim().optional().default(''),
  party_roles: z
    .object({
      is_customer: z.boolean().optional(),
      is_consignor: z.boolean().optional(),
      is_consignee: z.boolean().optional(),
      is_billing_party: z.boolean().optional(),
      is_cha_forwarder: z.boolean().optional(),
      is_vehicle_owner: z.boolean().optional(),
    })
    .optional(),
  linked_customers: z.array(z.string().trim()).optional().default([]),
  lr_only: z.boolean().optional().default(false),
  party_link_rules: z
    .array(
      z.object({
        operation_type: z.enum(['All', 'Export', 'Import', 'Domestic']).optional().default('All'),
        consignor_id: z.string().trim().optional().nullable().or(z.literal('')),
        consignor_name: z.string().trim().optional().default(''),
        consignee_id: z.string().trim().optional().nullable().or(z.literal('')),
        consignee_name: z.string().trim().optional().default(''),
        billing_party_id: z.string().trim().optional().nullable().or(z.literal('')),
        billing_party_name: z.string().trim().optional().default(''),
        factory_unit_number: z.string().trim().optional().default(''),
        is_default: z.boolean().optional().default(false),
        notes: z.string().trim().optional().default(''),
      })
    )
    .optional()
    .default([]),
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
  party_category: z
    .enum(['CUSTOMER', 'VEHICLE_OWNER', 'TRANSPORTER', 'BOTH'])
    .optional()
    .default('CUSTOMER'),
  ledger_group: z
    .enum(['Sundry Debtors', 'Sundry Creditors', 'Other'])
    .optional()
    .default('Sundry Debtors'),
  billing_mode: z
    .enum(['DIRECT', 'REFERRED_PARTY', 'CUSTOM_BILLING_PARTY'])
    .optional()
    .default('DIRECT'),
  billing_party: z.string().trim().optional().nullable().or(z.literal('')),
  billing_party_name: z.string().trim().optional().default(''),
  billing_party_gstin: z.string().trim().toUpperCase().optional().default(''),
  billing_party_pan: z.string().trim().toUpperCase().optional().default(''),
  billing_party_address: z.string().trim().optional().default(''),
  billing_party_city: z.string().trim().optional().default(''),
  billing_party_state: z.string().trim().optional().default(''),
  billing_party_state_code: z.string().trim().optional().default(''),
  billing_party_contact_person: z.string().trim().optional().default(''),
  billing_party_phone: z.string().trim().optional().default(''),
  billing_party_email: z.string().trim().toLowerCase().optional().default(''),
  billing_party_tds: z.string().trim().optional().default(''),
  auto_register_cha: z.boolean().optional().default(true),
  owned_vehicle_ids: z.array(z.string().trim()).optional(),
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
    ownership_mode: z.enum(['OWN', 'CONTRACT_OWN', 'MARKET']).optional(),
    contract_hire: z
      .object({
        start_date: z.coerce.date().optional().nullable().or(z.literal('')),
        end_date: z.coerce.date().optional().nullable().or(z.literal('')),
        rate_amount: z.coerce.number().min(0).optional().default(0),
        billing_cycle: z.enum(['Monthly', 'Annual', 'Fixed', '']).optional().default('Annual'),
        notes: z.string().trim().optional().default(''),
      })
      .optional(),
    transporter_name: z.string().trim().optional().default(''),
    insurance_expiry: z.coerce.date().optional().nullable(),
    fitness_expiry: z.coerce.date().optional().nullable(),
    permit_expiry: z.coerce.date().optional().nullable(),
    puc_expiry: z.coerce.date().optional().nullable(),
    tax_expiry: z.coerce.date().optional().nullable(),
    assigned_driver: z.string().trim().optional().nullable().or(z.literal('')),
    assigned_driver_name: z.string().trim().optional().default(''),
    assigned_driver_mobile: z.string().trim().optional().default(''),
    driver_assigned_from: z.coerce.date().optional().nullable().or(z.literal('')),
    owner_company: z.string().trim().optional().nullable().or(z.literal('')),
    owner_company_name: z.string().trim().optional().default(''),
    owner_company_code: z.string().trim().optional().default(''),
    owner_company_type: z.string().trim().optional().default(''),
    owner_company_gstin: z.string().trim().optional().default(''),
    owner_customer: z.string().trim().optional().nullable().or(z.literal('')),
    owner_customer_name: z.string().trim().optional().default(''),
    owner_customer_mobile: z.string().trim().optional().default(''),
    owner_customer_gstin: z.string().trim().toUpperCase().optional().default(''),
    owner_customer_pan: z.string().trim().toUpperCase().optional().default(''),
    auto_add_owner_to_customer: z.boolean().optional().default(true),
    owner_details: z.string().trim().optional().default(''),
    documents: z.array(customerDocumentInputSchema).optional().default([]),
    isActive: z.boolean().optional().default(true),
  })
  .refine(
    (data) => {
      if (data.type === VEHICLE_TYPES.MARKET) {
        return Boolean(
          (data.transporter_name && data.transporter_name.trim().length > 0) ||
            (data.owner_customer && data.owner_customer.trim().length > 0) ||
            (data.owner_customer_name && data.owner_customer_name.trim().length > 0)
        );
      }
      return true;
    },
    {
      message: 'Transporter / Owner name or Customer Master link is required for market vehicles.',
      path: ['transporter_name'],
    }
  );

/**
 * Driver Master validation schema
 */
export const driverMasterSchema = z.object({
  driver_id: z
    .string()
    .trim()
    .toUpperCase()
    .max(30, 'Driver ID cannot exceed 30 characters.')
    .optional()
    .default(''),
  name: z
    .string({ required_error: 'Driver full name is required.' })
    .trim()
    .min(2, 'Driver name must be at least 2 characters.')
    .max(100, 'Driver name cannot exceed 100 characters.'),
  mobile: z
    .string({ required_error: 'Driver mobile number is required.' })
    .trim()
    .min(10, 'Driver mobile must be at least 10 digits.'),
  mobile_numbers: z
    .array(
      z.object({
        number: z.string().trim().optional().default(''),
        label: z.string().trim().optional().default('Alternate'),
        is_primary: z.boolean().optional().default(false),
      })
    )
    .optional(),
  licence_number: z
    .string({ required_error: 'Licence number is required.' })
    .trim()
    .toUpperCase()
    .min(5, 'Licence number must be at least 5 characters.')
    .max(30, 'Licence number cannot exceed 30 characters.'),
  licence_expiry: z.coerce.date({ required_error: 'Licence expiry date is required.' }),
  address: z.string().trim().optional().default(''),
  emergency_contact: z.string().trim().optional().default(''),
  joining_date: z.coerce.date().optional().nullable().or(z.literal('')),
  leaving_date: z.coerce.date().optional().nullable().or(z.literal('')),
  isActive: z.boolean().optional().default(true),
  blood_group: z.string().trim().optional().default(''),
  licence_type: z.string().trim().optional().default('HMV'),
  rto_issue_authority: z.string().trim().optional().default(''),
  assigned_vehicle_id: z.string().trim().optional().nullable().or(z.literal('')),
  assigned_vehicle: z.string().trim().optional().default(''),
  vehicle_assigned_from: z.coerce.date().optional().nullable().or(z.literal('')),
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
  bank_accounts: z
    .array(
      z.object({
        bank_name: z.string().trim().optional().default(''),
        account_holder_name: z.string().trim().optional().default(''),
        bank_account_no: z.string().trim().optional().default(''),
        bank_ifsc: z.string().trim().toUpperCase().optional().default(''),
        upi_id: z.string().trim().optional().default(''),
        is_primary: z.boolean().optional().default(false),
        remarks: z.string().trim().optional().default(''),
      })
    )
    .optional()
    .default([]),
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
  yards: z
    .array(
      z.object({
        yard_name: z.string().trim().min(1, 'Yard name is required.'),
        yard_code: z.string().trim().toUpperCase().optional().default(''),
        address: z.string().trim().optional().default(''),
        contact_person: z.string().trim().optional().default(''),
        contact_no: z.string().trim().optional().default(''),
        isActive: z.boolean().optional().default(true),
      })
    )
    .optional()
    .default([]),
  has_pd_account: z.boolean().optional().default(false),
  pd_opening_balance: z.coerce.number().optional().default(0),
  pd_low_alert_threshold: z.coerce.number().min(0).optional().default(10000),
  isActive: z.boolean().optional().default(true),
});

const routeStopInputSchema = z.object({
  location: z.string().trim().optional().default(''),
  address: z.string().trim().optional().default(''),
  notes: z.string().trim().optional().default(''),
});

/**
 * Route Corridor & Distance Master validation schema
 */
export const distanceMasterSchema = z
  .object({
    route_name: z.string().trim().optional().default(''),
    route_code: z.string().trim().toUpperCase().optional().default(''),
    operation_type: z.enum(['Export', 'Import', 'Domestic', 'All']).optional().default('Export'),
    customer: z.string().trim().optional().nullable().or(z.literal('')),
    customer_name: z.string().trim().optional().default(''),
    empty_start_location: z.string().trim().optional().default(''),
    empty_container_pickup_location: z.string().trim().optional().default(''),
    loaded_pickup_location: z.string().trim().optional().default(''),
    loaded_container_drop_location: z.string().trim().optional().default(''),
    pickup_locations: z.array(routeStopInputSchema).optional().default([]),
    drop_locations: z.array(routeStopInputSchema).optional().default([]),
    from_location: z.string().trim().optional().default(''),
    to_location: z.string().trim().optional().default(''),
    distance_km: z.coerce.number().min(0, 'Distance cannot be negative.').optional().default(0),
    toll_charges: z.coerce.number().min(0, 'Toll charges cannot be negative.').optional().default(0),
    estimated_duration_hours: z.coerce.number().min(0).optional().nullable(),
    isActive: z.boolean().optional().default(true),
  })
  .refine(
    (data) => {
      const hasLegacy =
        String(data.from_location || '').trim().length >= 2 &&
        String(data.to_location || '').trim().length >= 2;
      const stagesFilled = [
        data.empty_start_location,
        data.empty_container_pickup_location,
        data.loaded_pickup_location,
        data.loaded_container_drop_location,
      ].filter((s) => String(s || '').trim().length >= 2).length;
      return hasLegacy || stagesFilled >= 2;
    },
    {
      message: 'Please provide at least 2 route stages or Origin -> Destination locations.',
      path: ['from_location'],
    }
  );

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
  target_module: z.enum(['LR', 'BOOKING', 'PURCHASE', 'ALL']).optional().default('LR'),
  target_section: z.string().trim().optional().default('Section 04: Trip Charges'),
  target_field: z.string().trim().optional().default('Charge Category / Type'),
  charge_category: z.string().trim().optional().default('Terminal / Yard'),
  default_payment_mode: z.enum(['Cash', 'PD Account', 'Online / Bank']).optional().default('Cash'),
  requires_yard: z.boolean().optional().default(false),
  description: z.string().trim().optional().default(''),
  isActive: z.boolean().optional().default(true),
});

/**
 * Consignor & Consignee Master validation schema
 */
export const consignorConsigneeMasterSchema = z.object({
  company: z.string().trim().optional(),
  party_role: z.enum(['Consignor', 'Consignee', 'Both']).optional().default('Both'),
  name: z
    .string({ required_error: 'Consignor / Consignee name is required.' })
    .trim()
    .min(2, 'Firm name must be at least 2 characters.')
    .max(180, 'Firm name cannot exceed 180 characters.'),
  code: z.string().trim().toUpperCase().optional().default(''),
  linked_customers: z.array(z.string().trim()).optional().default([]),
  customer_id: z.string().trim().optional().nullable().or(z.literal('')),
  parent_billing_party: z.string().trim().optional().nullable().or(z.literal('')),
  lr_only: z.boolean().optional().default(false),
  factory_addresses: z
    .array(
      z.object({
        unit_number: z.string().trim().optional().default(''),
        unit_name: z.string().trim().optional().default(''),
        short_name: z.string().trim().max(60).optional().default(''),
        area_name: z.string().trim().optional().default(''),
        area_code: z.string().trim().toUpperCase().optional().default(''),
        address: z.string().trim().optional().default(''),
        city: z.string().trim().optional().default(''),
        state: z.string().trim().optional().default(''),
        pincode: z.string().trim().optional().default(''),
        contact_person: z.string().trim().optional().default(''),
        contact_no: z.string().trim().optional().default(''),
      })
    )
    .optional()
    .default([]),
  party_roles: z
    .object({
      is_customer: z.boolean().optional(),
      is_consignor: z.boolean().optional(),
      is_consignee: z.boolean().optional(),
      is_billing_party: z.boolean().optional(),
      is_cha_forwarder: z.boolean().optional(),
      is_vehicle_owner: z.boolean().optional(),
    })
    .optional(),
  address: z.string().trim().optional().default(''),
  city: z.string().trim().optional().default(''),
  state: z.string().trim().optional().default(''),
  state_code: z.string().trim().optional().default(''),
  pincode: z.string().trim().optional().default(''),
  party_roles: z
    .object({
      is_customer: z.boolean().optional(),
      is_consignor: z.boolean().optional(),
      is_consignee: z.boolean().optional(),
      is_billing_party: z.boolean().optional(),
      is_cha_forwarder: z.boolean().optional(),
      is_vehicle_owner: z.boolean().optional(),
    })
    .optional(),
  linked_customers: z.array(z.string().trim()).optional().default([]),
  lr_only: z.boolean().optional().default(false),
  party_link_rules: z
    .array(
      z.object({
        operation_type: z.enum(['All', 'Export', 'Import', 'Domestic']).optional().default('All'),
        consignor_id: z.string().trim().optional().nullable().or(z.literal('')),
        consignor_name: z.string().trim().optional().default(''),
        consignee_id: z.string().trim().optional().nullable().or(z.literal('')),
        consignee_name: z.string().trim().optional().default(''),
        billing_party_id: z.string().trim().optional().nullable().or(z.literal('')),
        billing_party_name: z.string().trim().optional().default(''),
        factory_unit_number: z.string().trim().optional().default(''),
        is_default: z.boolean().optional().default(false),
        notes: z.string().trim().optional().default(''),
      })
    )
    .optional()
    .default([]),
  pincode: z.string().trim().optional().default(''),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .optional()
    .default('')
    .refine(
      (val) => !val || val.length === 15,
      'GSTIN must be 15 characters when provided.'
    ),
  pan_no: z.string().trim().toUpperCase().optional().default(''),
  contact_person: z.string().trim().optional().default(''),
  mobile: z.string().trim().optional().default(''),
  email: z.string().trim().toLowerCase().optional().default(''),
  remarks: z.string().trim().optional().default(''),
  isActive: z.boolean().optional().default(true),
});

/**
 * Dispatch / Petty Cash Office Master validation schema
 */
export const officeMasterSchema = z.object({
  name: z
    .string({ required_error: 'Office name is required.' })
    .trim()
    .min(2, 'Office name must be at least 2 characters.')
    .max(100, 'Office name cannot exceed 100 characters.'),
  code: z.string().trim().toUpperCase().optional().default(''),
  city: z.string().trim().optional().default(''),
  address: z.string().trim().optional().default(''),
  cash_opening_balance: z.coerce.number().optional().default(0),
  low_cash_threshold: z.coerce.number().min(0).optional().default(5000),
  isActive: z.boolean().optional().default(true),
});

export const fuelPumpMasterSchema = z.object({
  name: z
    .string({ required_error: 'Fuel pump name is required.' })
    .trim()
    .min(2, 'Fuel pump name must be at least 2 characters.')
    .max(140, 'Fuel pump name cannot exceed 140 characters.'),
  code: z.string().trim().toUpperCase().optional().default(''),
  office: z.string().trim().optional().nullable().or(z.literal('')),
  office_name: z.string().trim().optional().default(''),
  entry_mode: z.enum(['DETAILED_LTR_RATE', 'COMBINED_AMOUNT_ONLY']).optional().default('DETAILED_LTR_RATE'),
  allows_cash_bundling: z.boolean().optional().default(false),
  default_diesel_rate: z.coerce.number().min(0).optional().default(0),
  city: z.string().trim().optional().default(''),
  address: z.string().trim().optional().default(''),
  mobile: z.string().trim().optional().default(''),
  gstin: z.string().trim().toUpperCase().optional().default(''),
  remarks: z.string().trim().optional().default(''),
  isActive: z.boolean().optional().default(true),
});

export default {
  officeMasterSchema,
  fuelPumpMasterSchema,
  customerMasterSchema,
  shippingLineMasterSchema,
  vehicleMasterSchema,
  driverMasterSchema,
  locationMasterSchema,
  distanceMasterSchema,
  expenseHeadMasterSchema,
  consignorConsigneeMasterSchema,
};
