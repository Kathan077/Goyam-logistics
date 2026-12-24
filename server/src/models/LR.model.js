import mongoose from 'mongoose';
import './ConsignorConsigneeMaster.model.js';
import { sanitizeOptionalObjectId } from '../utils/objectIdHelper.js';
import {
  ALL_LR_STATUSES,
  LR_STATUS,
  ALL_LR_CATEGORIES,
  LR_CATEGORIES,
  ALL_TRUCK_SIZES,
  ALL_CONTAINER_SIZES,
  ALL_CONTAINER_TYPES,
  CONTAINER_TYPES,
  ALL_VEHICLE_TYPES,
  VEHICLE_TYPES,
} from '../constants/statuses.js';

/**
 * Sub-schema for Container details on an LR (SRS Section 4.5 Section C)
 * Holds 1 or 2 rows depending on truck physical capacity.
 */
const lrContainerSchema = new mongoose.Schema(
  {
    container_no: {
      type: String,
      uppercase: true,
      trim: true,
      default: '',
    },
    container_location: {
      type: String,
      trim: true,
      default: '',
    },
    allocation_status: {
      type: String,
      enum: ['Pending', 'Allocated'],
      default: 'Allocated',
    },
    container_size: {
      type: String,
      required: [true, 'Container size is required.'],
      trim: true,
    },
    container_type: {
      type: String,
      trim: true,
      default: CONTAINER_TYPES.DRY,
    },
    container_category: {
      type: String,
      enum: ['EX', 'IMP'],
      default: 'IMP',
    },
    payload_capacity: {
      type: Number,
      default: 0,
      min: [0, 'Payload capacity cannot be negative.'],
    },
    tare_weight: {
      type: Number,
      default: 0,
      min: [0, 'Tare weight cannot be negative.'],
    },
    seal_no: {
      type: String,
      trim: true,
      default: '',
    },
    e_seal_no: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    cargo_weight: {
      type: Number,
      default: null,
      min: [0, 'Cargo weight cannot be negative.'],
    },
    cargo_weight_unit: {
      type: String,
      enum: ['KG', 'MT'],
      default: 'MT',
    },
    max_gross_weight: {
      type: Number,
      default: 0,
      min: [0, 'Max gross weight cannot be negative.'],
    },
    loose_length: {
      type: Number,
      default: null,
      min: 0,
    },
    loose_width: {
      type: Number,
      default: null,
      min: 0,
    },
    loose_height: {
      type: Number,
      default: null,
      min: 0,
    },
    loose_dim_unit: {
      type: String,
      enum: ['cm', 'ft', 'm', 'in'],
      default: 'ft',
    },
    packages_description: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: true }
);

/**
 * Sub-schema for Multi-leg Intermediate Stops (SRS Section 4.5 Section E)
 */
const lrStopSchema = new mongoose.Schema(
  {
    location: {
      type: String,
      required: [true, 'Stop location is required.'],
      trim: true,
    },
    distance_km: {
      type: Number,
      required: [true, 'Distance in KM is required.'],
      min: [0, 'Distance cannot be negative.'],
    },
    sequence: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  { _id: false }
);

/**
 * Sub-schema for Flexible Multiple Pickup / Drop Locations (Document Section 2.16)
 */
const lrRoutePointSchema = new mongoose.Schema(
  {
    location: {
      type: String,
      required: [true, 'Location name is required.'],
      trim: true,
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: false }
);

/**
 * Sub-schema for Other Miscellaneous Expenses
 */
const otherExpenseSchema = new mongoose.Schema(
  {
    description: {
      type: String,
      required: [true, 'Expense description is required.'],
      trim: true,
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required.'],
      min: [0, 'Amount cannot be negative.'],
    },
  },
  { _id: false }
);

/**
 * Sub-schema for Audit Trail of Status Transitions
 */
const lrStatusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      required: true,
    },
    changed_at: {
      type: Date,
      default: Date.now,
    },
    changed_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: false }
);

/**
 * Main Lorry Receipt (LR) Schema based on SRS Module 2
 */
const lrSchema = new mongoose.Schema(
  {
    // Section A: Basic
    lr_no: {
      type: String,
      required: [true, 'LR number is required.'],
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    lr_date: {
      type: Date,
      default: Date.now,
      index: true,
    },
    loading_date: {
      type: Date,
      default: null,
      index: true,
    },
    lr_category: {
      type: String,
      trim: true,
      default: LR_CATEGORIES.STANDARD,
      index: true,
    },
    lr_stage: {
      type: String,
      trim: true,
      default: 'Full Round Trip',
      index: true,
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'Operating transport company reference is required.'],
      index: true,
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
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomerMaster',
      required: true,
    },
    customer_name: {
      type: String,
      required: true,
      trim: true,
    },
    shipping_line: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ShippingLineMaster',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    shipping_line_name: {
      type: String,
      default: '',
      trim: true,
    },
    consignor: {
      type: String,
      required: true,
      trim: true,
    },
    consignor_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConsignorConsigneeMaster',
      default: null,
      set: sanitizeOptionalObjectId,
      index: true,
    },
    consignor_address: { type: String, trim: true, default: '' },
    consignor_city: { type: String, trim: true, default: '' },
    consignor_state: { type: String, trim: true, default: '' },
    consignor_gstin: { type: String, trim: true, uppercase: true, default: '' },
    consignor_mobile: { type: String, trim: true, default: '' },
    consignee: {
      type: String,
      required: true,
      trim: true,
    },
    consignee_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConsignorConsigneeMaster',
      default: null,
      set: sanitizeOptionalObjectId,
      index: true,
    },
    consignee_address: { type: String, trim: true, default: '' },
    consignee_city: { type: String, trim: true, default: '' },
    consignee_state: { type: String, trim: true, default: '' },
    consignee_gstin: { type: String, trim: true, uppercase: true, default: '' },
    consignee_mobile: { type: String, trim: true, default: '' },
    factory_unit_number: { type: String, trim: true, default: '' },
    factory_unit_name: { type: String, trim: true, default: '' },
    factory_area_name: { type: String, trim: true, default: '' },
    factory_area_code: { type: String, trim: true, uppercase: true, default: '' },
    factory_unit_address: { type: String, trim: true, default: '' },
    billing_mode: {
      type: String,
      enum: ['DIRECT', 'REFERRED_PARTY', 'CUSTOM_BILLING_PARTY'],
      default: 'DIRECT',
    },
    billing_party: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomerMaster',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    billing_party_name: { type: String, trim: true, default: '' },
    billing_party_gstin: { type: String, trim: true, uppercase: true, default: '' },
    billing_party_pan: { type: String, trim: true, uppercase: true, default: '' },
    billing_party_address: { type: String, trim: true, default: '' },
    billing_party_state_code: { type: String, trim: true, default: '' },

    // Section B: Vehicle and Driver
    vehicle_type: {
      type: String,
      required: [true, 'Vehicle type is required.'],
      enum: ALL_VEHICLE_TYPES,
      default: VEHICLE_TYPES.OWN,
      set: (val) => {
        if (!val) return VEHICLE_TYPES.OWN;
        const str = String(val).trim().toUpperCase();
        if (str === 'MARKET') return VEHICLE_TYPES.MARKET;
        return VEHICLE_TYPES.OWN;
      },
    },
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'VehicleMaster',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    vehicle_ownership_snapshot: {
      type: String,
      enum: ['OWN', 'CONTRACT_OWN', 'MARKET'],
      default: 'OWN',
    },
    vehicle_owner_company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      set: sanitizeOptionalObjectId,
      index: true,
    },
    vehicle_owner_company_name: {
      type: String,
      trim: true,
      default: '',
    },
    dispatch_office: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OfficeMaster',
      default: null,
      set: sanitizeOptionalObjectId,
      index: true,
    },
    dispatch_office_name: {
      type: String,
      trim: true,
      default: '',
    },
    vehicle_number: {
      type: String,
      required: [true, 'Vehicle number is required.'],
      uppercase: true,
      trim: true,
      index: true,
    },
    truck_size: {
      type: String,
      required: [true, 'Truck size is required.'],
      trim: true,
    },
    transporter_name: {
      type: String,
      trim: true,
      default: '',
    },
    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DriverMaster',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    driver_name: {
      type: String,
      trim: true,
      default: '',
    },
    driver_mobile: {
      type: String,
      trim: true,
      default: '',
    },
    driver_licence_number: {
      type: String,
      uppercase: true,
      trim: true,
      default: '',
    },
    driver_licence_expiry: {
      type: Date,
      default: null,
    },
    driver_pilot_name: {
      type: String,
      trim: true,
      default: '',
    },
    driver_pilot_mobile: {
      type: String,
      trim: true,
      default: '',
    },
    kyc_incomplete: {
      type: Boolean,
      default: false,
      index: true,
    },
    kyc_missing_items: {
      type: [String],
      default: [],
    },

    // Section C: Container details
    containers: {
      type: [lrContainerSchema],
      validate: {
        validator: (c) => Array.isArray(c) && c.length >= 1 && c.length <= 2,
        message: 'An LR must hold 1 or 2 containers depending on truck capacity.',
      },
    },

    // Section D: Dates
    planned_date: {
      type: Date,
      required: [true, 'Planned date is required.'],
      index: true,
    },
    departure_date: {
      type: Date,
      default: null,
      index: true,
    },
    delivery_date: {
      type: Date,
      default: null,
    },

    // Section E: Route & Flexible 4-Stage Empty Location / Loaded Drop (Document Section 2.16)
    empty_start_location: {
      type: String,
      default: '',
      trim: true,
    },
    empty_container_pickup_location: {
      type: String,
      default: '',
      trim: true,
    },
    loaded_pickup_location: {
      type: String,
      default: '',
      trim: true,
    },
    loaded_container_drop_location: {
      type: String,
      default: '',
      trim: true,
    },
    from_location: {
      type: String,
      required: [true, 'Origin location is required.'],
      trim: true,
    },
    pickup_locations: {
      type: [lrRoutePointSchema],
      default: [],
    },
    via_stops: {
      type: [lrStopSchema],
      default: [],
    },
    drop_locations: {
      type: [lrRoutePointSchema],
      default: [],
    },
    to_location: {
      type: String,
      required: [true, 'Destination location is required.'],
      trim: true,
    },
    destination: {
      type: String,
      trim: true,
      default: '',
    },
    port: {
      type: String,
      trim: true,
      default: '',
    },
    pod: {
      type: String,
      trim: true,
      default: '',
    },
    total_distance_km: {
      type: Number,
      default: 0,
      min: 0,
    },
    route_plan: {
      provider: { type: String, trim: true, default: '' },
      route_label: { type: String, trim: true, default: '' },
      is_shortest: { type: Boolean, default: false },
      total_distance_km: { type: Number, default: 0, min: 0 },
      total_duration_text: { type: String, trim: true, default: '' },
      estimated_toll_inr: { type: Number, default: 0, min: 0 },
      toll_plaza_count: { type: Number, default: 0, min: 0 },
      toll_plazas: { type: [String], default: [] },
      segments: {
        type: [
          new mongoose.Schema(
            {
              from: { type: String, trim: true, default: '' },
              to: { type: String, trim: true, default: '' },
              distance_km: { type: Number, default: 0, min: 0 },
              duration_text: { type: String, trim: true, default: '' },
              estimated_toll_inr: { type: Number, default: 0, min: 0 },
              toll_plazas: { type: [String], default: [] },
            },
            { _id: false }
          ),
        ],
        default: [],
      },
      calculated_at: { type: Date, default: null },
    },

    // Section F: Expenses & Legacy Transport ERP Settlement
    freight_amount: {
      type: Number,
      default: 0,
      min: [0, 'Freight amount cannot be negative.'],
    },
    truck_freight: {
      type: Number,
      default: 0,
      min: [0, 'Truck freight cannot be negative.'],
    },
    kick_off_money: {
      type: Number,
      default: 0,
      min: [0, 'Kick-off advance money cannot be negative.'],
    },
    driver_advance: {
      type: Number,
      default: 0,
      min: [0, 'Driver advance cannot be negative.'],
    },
    diesel_ltr: {
      type: Number,
      default: 0,
      min: 0,
    },
    diesel_rate: {
      type: Number,
      default: 0,
      min: 0,
    },
    diesel_amount: {
      type: Number,
      default: 0,
      min: 0,
    },
    fuel_expense: {
      type: Number,
      default: 0,
      min: [0, 'Fuel expense cannot be negative.'],
    },
    fuel_pump: {
      type: String,
      trim: true,
      default: '',
    },
    diesel_slip_no: {
      type: String,
      trim: true,
      default: '',
    },
    fuel_entries: {
      type: [
        new mongoose.Schema(
          {
            fuel_pump: { type: mongoose.Schema.Types.ObjectId, ref: 'FuelPumpMaster', default: null, set: sanitizeOptionalObjectId },
            pump_name: { type: String, trim: true, default: '' },
            entry_mode: {
              type: String,
              enum: ['DETAILED_LTR_RATE', 'COMBINED_AMOUNT_ONLY'],
              default: 'DETAILED_LTR_RATE',
            },
            diesel_slip_no: { type: String, trim: true, uppercase: true, default: '' },
            diesel_ltr: { type: Number, default: 0, min: 0 },
            diesel_rate: { type: Number, default: 0, min: 0 },
            amount: { type: Number, default: 0, min: 0 },
            diesel_component_amt: { type: Number, default: 0, min: 0 },
            cash_component_amt: { type: Number, default: 0, min: 0 },
            paid_by: {
              type: String,
              enum: ['Company', 'Market Owner', 'Driver'],
              default: 'Company',
            },
            payment_mode: {
              type: String,
              enum: ['Pump Credit Bill', 'Cash', 'Online / Bank'],
              default: 'Pump Credit Bill',
            },
            paid_office: { type: mongoose.Schema.Types.ObjectId, ref: 'OfficeMaster', default: null, set: sanitizeOptionalObjectId },
            paid_office_name: { type: String, trim: true, default: '' },
            fuel_date: { type: Date, default: Date.now },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    balance_freight: {
      type: Number,
      default: 0,
    },

    // 8 Incidental Surcharges from ERP
    detention_days: {
      type: Number,
      default: 0,
      min: 0,
    },
    detention_rate_per_day: {
      type: Number,
      default: 0,
      min: 0,
    },
    detention_charge: {
      type: Number,
      default: 0,
      min: 0,
    },
    extra_charge: {
      type: Number,
      default: 0,
      min: 0,
    },
    loading_charge: {
      type: Number,
      default: 0,
      min: 0,
    },
    handling_charge: {
      type: Number,
      default: 0,
      min: 0,
    },
    washing_charge: {
      type: Number,
      default: 0,
      min: 0,
    },
    weighment_charge: {
      type: Number,
      default: 0,
      min: 0,
    },
    repair_charge: {
      type: Number,
      default: 0,
      min: 0,
    },
    kb_amount: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Standard Expenses for compatibility
    toll_expense: {
      type: Number,
      default: 0,
      min: [0, 'Toll expense cannot be negative.'],
    },
    maintenance_expense: {
      type: Number,
      default: 0,
      min: [0, 'Maintenance expense cannot be negative.'],
    },
    loading_unloading_expense: {
      type: Number,
      default: 0,
      min: [0, 'Loading/unloading expense cannot be negative.'],
    },
    loading_unloading_location: {
      type: String,
      trim: true,
      default: '',
    },
    hire_charge: {
      type: Number,
      default: 0,
      min: [0, 'Market hire charge cannot be negative.'],
    },
    expense_paid_by: {
      driver_advance: { type: String, enum: ['Company', 'Market Owner'], default: 'Company' },
      detention_charge: { type: String, enum: ['Company', 'Market Owner'], default: 'Company' },
      loading_charge: { type: String, enum: ['Company', 'Market Owner'], default: 'Company' },
      weighment_charge: { type: String, enum: ['Company', 'Market Owner'], default: 'Company' },
      washing_charge: { type: String, enum: ['Company', 'Market Owner'], default: 'Company' },
      handling_charge: { type: String, enum: ['Company', 'Market Owner'], default: 'Company' },
      repair_charge: { type: String, enum: ['Company', 'Market Owner'], default: 'Company' },
      kb_amount: { type: String, enum: ['Company', 'Market Owner'], default: 'Company' },
      extra_charge: { type: String, enum: ['Company', 'Market Owner'], default: 'Company' },
      toll_expense: { type: String, enum: ['Company', 'Market Owner'], default: 'Company' },
    },
    expense_payment_modes: {
      driver_advance: { type: String, enum: ['Cash', 'PD Account', 'Online / Bank'], default: 'Cash' },
      detention_charge: { type: String, enum: ['Cash', 'PD Account', 'Online / Bank'], default: 'Cash' },
      loading_charge: { type: String, enum: ['Cash', 'PD Account', 'Online / Bank'], default: 'Cash' },
      weighment_charge: { type: String, enum: ['Cash', 'PD Account', 'Online / Bank'], default: 'Cash' },
      washing_charge: { type: String, enum: ['Cash', 'PD Account', 'Online / Bank'], default: 'Cash' },
      handling_charge: { type: String, enum: ['Cash', 'PD Account', 'Online / Bank'], default: 'Cash' },
      repair_charge: { type: String, enum: ['Cash', 'PD Account', 'Online / Bank'], default: 'Cash' },
      kb_amount: { type: String, enum: ['Cash', 'PD Account', 'Online / Bank'], default: 'Cash' },
      extra_charge: { type: String, enum: ['Cash', 'PD Account', 'Online / Bank'], default: 'Cash' },
    },
    expense_offices: {
      type: Map,
      of: String,
      default: {},
    },
    expense_yards: {
      type: Map,
      of: String,
      default: {},
    },
    expense_yard_ids: {
      type: Map,
      of: String,
      default: {},
    },
    sales_billing: {
      quotation: { type: mongoose.Schema.Types.ObjectId, ref: 'Inquiry', default: null, set: sanitizeOptionalObjectId },
      quotation_no: { type: String, trim: true, uppercase: true, default: '' },
      agreed_freight_rate: { type: Number, default: 0, min: 0 },
      billable_charges_total: { type: Number, default: 0, min: 0 },
      total_sales_billable: { type: Number, default: 0, min: 0 },
      rate_source: {
        type: String,
        enum: ['Quotation Auto', 'Manual Override', 'None'],
        default: 'None',
      },
      sales_remarks: { type: String, trim: true, default: '' },
    },
    market_deduction_total: {
      type: Number,
      default: 0,
      min: 0,
    },
    market_net_payable: {
      type: Number,
      default: 0,
    },
    other_expenses: {
      type: [otherExpenseSchema],
      default: [],
    },
    total_expense: {
      type: Number,
      default: 0,
      min: 0,
    },
    profit: {
      type: Number,
      default: 0,
    },

    // 10 Audit Voucher Slips
    voucher_slips: {
      g_adv_e_no: { type: String, trim: true, default: '' },
      g_hand_e_no: { type: String, trim: true, default: '' },
      weigh_no: { type: String, trim: true, default: '' },
      kb_e_no: { type: String, trim: true, default: '' },
      r_adv_v_no: { type: String, trim: true, default: '' },
      lu_e_no: { type: String, trim: true, default: '' },
      washing_e_no: { type: String, trim: true, default: '' },
      rep_e_no: { type: String, trim: true, default: '' },
      diesel_e_no: { type: String, trim: true, default: '' },
      hand_j_no: { type: String, trim: true, default: '' },
    },

    // Itemized Charges Breakdown Grid (Unified Actual Trip / Yard / Other Charges)
    charges_breakdown: [
      {
        category: { type: String, trim: true, default: '' },
        charge_type: { type: String, trim: true, default: '' },
        bill_amt: { type: Number, default: 0, min: 0 },
        advance: { type: Number, default: 0, min: 0 },
        amount: { type: Number, default: 0, min: 0 },
        rcm: { type: Boolean, default: false },
        cash_type: { type: String, trim: true, default: '' },
        paid_by: { type: String, enum: ['Company', 'Market Owner'], default: 'Company' },
        payment_mode: { type: String, enum: ['Cash', 'PD Account', 'Online / Bank'], default: 'Cash' },
        yard_id: { type: mongoose.Schema.Types.ObjectId, ref: 'LocationMaster', default: null, set: sanitizeOptionalObjectId },
        yard_name: { type: String, trim: true, default: '' },
        paid_office: { type: mongoose.Schema.Types.ObjectId, ref: 'OfficeMaster', default: null, set: sanitizeOptionalObjectId },
        paid_office_name: { type: String, trim: true, default: '' },
        remarks: { type: String, trim: true, default: '' },
      },
    ],

    // Commercial Billing Overrides & Header Metadata
    company_account: { type: String, trim: true, default: '' },
    financial_year: { type: String, trim: true, default: '' },
    book_type: { type: String, trim: true, default: 'Containerized' },
    operation_type: { type: String, enum: ['Import', 'Export', 'Domestic'], default: 'Export', index: true },
    commercial_doc_type: { type: String, enum: ['BE', 'SB', 'DOM'], default: 'SB' },
    commercial_doc_no: { type: String, trim: true, uppercase: true, default: '' },
    commercial_doc_date: { type: Date, default: null },
    shipping_line_seal_no: { type: String, trim: true, uppercase: true, default: '' },
    e_seal_no: { type: String, trim: true, uppercase: true, default: '' },
    entry_no: { type: String, trim: true, default: '' },
    lr_entry_no: { type: String, trim: true, uppercase: true, default: '', index: true },
    job_no: { type: String, trim: true, uppercase: true, default: '', index: true },
    booking_container_line_id: { type: mongoose.Schema.Types.ObjectId, default: null, set: sanitizeOptionalObjectId, index: true },
    sailing_date: { type: Date, default: null },
    particulars: { type: String, trim: true, default: '' },
    be_invoice_no: { type: String, trim: true, default: '' },
    declared_value: { type: Number, default: 0, min: 0 },
    container_status: { type: String, trim: true, default: 'Loaded' },
    container_allocation_status: {
      type: String,
      enum: ['Pending', 'Allocated'],
      default: 'Allocated',
      index: true,
    },
    container_category: {
      type: String,
      enum: ['EX', 'IMP'],
      default: 'IMP',
      index: true,
    },
    payload_capacity: { type: Number, default: 0, min: 0 },
    tare_weight: { type: Number, default: 0, min: 0 },
    max_gross_weight: { type: Number, default: 0, min: 0 },
    loose_length: { type: Number, default: null, min: 0 },
    loose_width: { type: Number, default: null, min: 0 },
    loose_height: { type: Number, default: null, min: 0 },
    loose_dim_unit: { type: String, enum: ['cm', 'ft', 'm', 'in'], default: 'ft' },

    // Section G: Proof of Delivery (POD) & Remarks
    pod_url: {
      type: String,
      default: null,
    },
    pod_uploaded_at: {
      type: Date,
      default: null,
    },
    pod_uploaded_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },

    // Lifecycle Status (SRS Section 4.6)
    status: {
      type: String,
      enum: {
        values: ALL_LR_STATUSES,
        message: '{VALUE} is not a valid LR status.',
      },
      default: LR_STATUS.CREATED,
      index: true,
    },
    is_locked: {
      type: Boolean,
      default: false,
      index: true,
    },
    cancellation_reason: {
      type: String,
      trim: true,
      default: null,
    },
    cancelled_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    status_history: {
      type: [lrStatusHistorySchema],
      default: [],
    },
    revision_count: {
      type: Number,
      default: 0,
      min: 0,
    },
    is_revised: {
      type: Boolean,
      default: false,
      index: true,
    },
    revision_history: {
      type: [
        new mongoose.Schema(
          {
            revision_no: { type: Number, required: true },
            edited_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, set: sanitizeOptionalObjectId },
            edited_by_name: { type: String, trim: true, default: '' },
            edited_by_role: { type: String, trim: true, default: '' },
            edited_at: { type: Date, default: Date.now },
            reason: { type: String, trim: true, default: '' },
            changes: {
              type: [
                new mongoose.Schema(
                  {
                    field: { type: String, trim: true },
                    label: { type: String, trim: true },
                    old_value: { type: mongoose.Schema.Types.Mixed, default: null },
                    new_value: { type: mongoose.Schema.Types.Mixed, default: null },
                  },
                  { _id: false }
                ),
              ],
              default: [],
            },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    downloads_count: {
      type: Number,
      default: 0,
    },
    created_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    updated_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      set: sanitizeOptionalObjectId,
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
 * Pre-save hook: Automatically calculate Total Expense and Profit per LR
 * Rule (SRS Section 4.5 Section F): Profit = Freight - Total Expense
 */
lrSchema.pre('save', function (next) {
  // Sync legacy ERP freight and advance names
  if (this.truck_freight && !this.freight_amount) {
    this.freight_amount = this.truck_freight;
  } else if (this.freight_amount && !this.truck_freight) {
    this.truck_freight = this.freight_amount;
  }

  if (this.driver_advance && !this.kick_off_money) {
    this.kick_off_money = this.driver_advance;
  } else if (this.kick_off_money && !this.driver_advance) {
    this.driver_advance = this.kick_off_money;
  }

  // Multi-row Fuel Entries aggregation (Supports Ltr x Rate OR Munikrupa Combined Total ₹)
  if (Array.isArray(this.fuel_entries) && this.fuel_entries.length > 0) {
    let totalLtr = 0;
    let totalFuelAmt = 0;
    for (const fe of this.fuel_entries) {
      const fLtr = Number(fe.diesel_ltr) || 0;
      const fRate = Number(fe.diesel_rate) || 0;
      const manualAmt = Number(fe.amount) || 0;
      const dieselComp = Number(fe.diesel_component_amt) || 0;
      const cashComp = Number(fe.cash_component_amt) || 0;
      const fAmt =
        fLtr > 0 && fRate > 0
          ? Math.round(fLtr * fRate * 100) / 100
          : manualAmt > 0
          ? manualAmt
          : Math.round((dieselComp + cashComp) * 100) / 100;
      fe.amount = fAmt;
      totalLtr += fLtr;
      totalFuelAmt += fAmt;
    }
    this.diesel_ltr = Math.round(totalLtr * 100) / 100;
    this.diesel_amount = Math.round(totalFuelAmt * 100) / 100;
    this.fuel_expense = this.diesel_amount;
    if (this.diesel_ltr > 0) {
      this.diesel_rate = Math.round((this.diesel_amount / this.diesel_ltr) * 100) / 100;
    }
    this.fuel_pump = this.fuel_entries.map((f) => f.pump_name).filter(Boolean).join(', ') || this.fuel_pump;
    this.diesel_slip_no = this.fuel_entries.map((f) => f.diesel_slip_no).filter(Boolean).join(', ') || this.diesel_slip_no;
  } else {
    // Legacy single Diesel Amount calculation if litres and rate provided
    const ltr = Number(this.diesel_ltr) || 0;
    const rate = Number(this.diesel_rate) || 0;
    if (ltr > 0 && rate > 0) {
      this.diesel_amount = Math.round(ltr * rate * 100) / 100;
    }
    if (this.diesel_amount && !this.fuel_expense) {
      this.fuel_expense = this.diesel_amount;
    }
  }

  // Per-Day Detention Calculator (days * rate)
  const dDays = Number(this.detention_days) || 0;
  const dRate = Number(this.detention_rate_per_day) || 0;
  if (dDays > 0 && dRate > 0 && (this.isModified('detention_days') || this.isModified('detention_rate_per_day') || !this.detention_charge)) {
    this.detention_charge = Math.round(dDays * dRate * 100) / 100;
  }

  // Market Vehicle Settlement Ledger: Net Balance = Agreed Hire Charge - Company-Paid Deductions
  const isMarketLR = this.vehicle_type === VEHICLE_TYPES.MARKET || this.vehicle_ownership_snapshot === 'MARKET' || (Number(this.hire_charge) || 0) > 0;
  if (isMarketLR) {
    const paidByMap = this.expense_paid_by || {};
    let deductions = 0;

    if (Array.isArray(this.fuel_entries) && this.fuel_entries.length > 0) {
      deductions += this.fuel_entries
        .filter((fe) => (fe.paid_by || 'Company') === 'Company')
        .reduce((acc, fe) => acc + (Number(fe.amount) || 0), 0);
    } else {
      deductions += Number(this.diesel_amount || this.fuel_expense) || 0;
    }

    const paidKeyAmounts = [
      ['driver_advance', Number(this.driver_advance || this.kick_off_money) || 0],
      ['detention_charge', Number(this.detention_charge) || 0],
      ['loading_charge', Number(this.loading_charge) || 0],
      ['weighment_charge', Number(this.weighment_charge) || 0],
      ['washing_charge', Number(this.washing_charge) || 0],
      ['handling_charge', Number(this.handling_charge) || 0],
      ['repair_charge', Number(this.repair_charge) || 0],
      ['kb_amount', Number(this.kb_amount) || 0],
      ['extra_charge', Number(this.extra_charge) || 0],
      ['toll_expense', Number(this.toll_expense) || 0],
    ];
    for (const [k, amt] of paidKeyAmounts) {
      if (amt > 0 && (paidByMap[k] || 'Company') === 'Company') {
        deductions += amt;
      }
    }
    if (Array.isArray(this.charges_breakdown)) {
      for (const cb of this.charges_breakdown) {
        const cbAmt = Number(cb.amount ?? cb.bill_amt) || 0;
        if (cbAmt > 0 && (cb.paid_by || 'Company') === 'Company') {
          deductions += cbAmt;
        }
      }
    }
    const baseHire = Number(this.hire_charge || this.truck_freight || this.freight_amount) || 0;
    this.market_deduction_total = Math.round(deductions * 100) / 100;
    this.market_net_payable = Math.round((baseHire - this.market_deduction_total) * 100) / 100;
  } else {
    this.market_deduction_total = 0;
    this.market_net_payable = 0;
  }

  // Auto-calculate Net Balance Freight
  const freight = isMarketLR ? Number(this.hire_charge || this.truck_freight || this.freight_amount) || 0 : (Number(this.truck_freight || this.freight_amount) || 0);
  const adv = Number(this.driver_advance || this.kick_off_money) || 0;
  const diesel = Number(this.diesel_amount || this.fuel_expense) || 0;
  this.balance_freight = Math.round((freight - adv - diesel) * 100) / 100;

  // Auto financial year if missing
  if (!this.financial_year) {
    const d = this.lr_date ? new Date(this.lr_date) : new Date();
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    const startYr = month >= 4 ? year : year - 1;
    const endYr = startYr + 1;
    this.financial_year = `${String(startYr).slice(-2)}-${String(endYr).slice(-2)}`;
  }

  // Operation Type & Commercial Doc Classification (Import -> BE, Export -> SB, Domestic -> DOM)
  if (!this.operation_type) {
    const bt = String(this.book_type || '').toLowerCase();
    this.operation_type = bt.includes('import') ? 'Import' : bt.includes('domestic') ? 'Domestic' : 'Export';
  }
  this.commercial_doc_type =
    this.operation_type === 'Import' ? 'BE' : this.operation_type === 'Domestic' ? 'DOM' : 'SB';

  if (this.isModified('commercial_doc_no') && this.commercial_doc_no !== undefined) {
    this.be_invoice_no = this.commercial_doc_no;
  } else if (this.isModified('be_invoice_no') && this.be_invoice_no !== undefined) {
    this.commercial_doc_no = String(this.be_invoice_no).toUpperCase();
  } else if (this.commercial_doc_no && !this.be_invoice_no) {
    this.be_invoice_no = this.commercial_doc_no;
  } else if (this.be_invoice_no && !this.commercial_doc_no) {
    this.commercial_doc_no = String(this.be_invoice_no).toUpperCase();
  }

  // Sync shipping_line_seal_no <-> containers[0].seal_no (KEPT SEPARATE FROM e_seal_no)
  const firstSeal = this.containers?.[0]?.seal_no || '';
  if (this.shipping_line_seal_no && this.containers?.length > 0 && !firstSeal) {
    this.containers[0].seal_no = this.shipping_line_seal_no;
  } else if (firstSeal && !this.shipping_line_seal_no) {
    this.shipping_line_seal_no = String(firstSeal).toUpperCase();
  }

  // Sync e_seal_no (Customs Seal) <-> containers[0].e_seal_no (NEVER mixed with shipping_line_seal_no)
  const firstESeal = this.containers?.[0]?.e_seal_no || '';
  if (this.e_seal_no && this.containers?.length > 0 && !firstESeal) {
    this.containers[0].e_seal_no = this.e_seal_no;
  } else if (firstESeal && !this.e_seal_no) {
    this.e_seal_no = String(firstESeal).toUpperCase();
  }

  // Sync flexible pickup_locations / drop_locations <-> from_location / to_location
  if (Array.isArray(this.pickup_locations) && this.pickup_locations.length > 0) {
    this.pickup_locations = this.pickup_locations.filter((p) => p && p.location && p.location.trim());
    if (this.pickup_locations.length > 0 && (!this.from_location || this.isModified('pickup_locations'))) {
      this.from_location = this.pickup_locations[0].location.trim();
    }
  } else if (this.from_location && this.from_location.trim()) {
    this.pickup_locations = [{ location: this.from_location.trim(), address: '', notes: '' }];
  }

  if (Array.isArray(this.drop_locations) && this.drop_locations.length > 0) {
    this.drop_locations = this.drop_locations.filter((d) => d && d.location && d.location.trim());
    if (this.drop_locations.length > 0 && (!this.to_location || this.isModified('drop_locations'))) {
      this.to_location = this.drop_locations[this.drop_locations.length - 1].location.trim();
    }
  } else if (this.to_location && this.to_location.trim()) {
    this.drop_locations = [{ location: this.to_location.trim(), address: '', notes: '' }];
  }

  // Sync Container Allocation Status (Pending vs Allocated), EX/IMP Category, Payload & Tare Weight
  if (Array.isArray(this.containers) && this.containers.length > 0) {
    let anyPending = false;
    for (const c of this.containers) {
      if (c.container_no && String(c.container_no).trim().length === 11) {
        c.allocation_status = 'Allocated';
      } else {
        c.allocation_status = 'Pending';
        anyPending = true;
      }
      if (!c.container_category) {
        c.container_category = this.container_category || (String(this.container_status || '').toLowerCase() === 'empty' ? 'EX' : 'IMP');
      }
      if (!c.payload_capacity && this.payload_capacity) c.payload_capacity = this.payload_capacity;
      if (!c.tare_weight && this.tare_weight) c.tare_weight = this.tare_weight;
    }
    this.container_allocation_status = anyPending ? 'Pending' : 'Allocated';
    if (!this.payload_capacity && this.containers[0].payload_capacity) {
      this.payload_capacity = this.containers[0].payload_capacity;
    }
    if (!this.tare_weight && this.containers[0].tare_weight) {
      this.tare_weight = this.containers[0].tare_weight;
    }
    if (this.containers[0].container_category) {
      this.container_category = this.containers[0].container_category;
    }
  }
  if (this.container_category === 'EX') {
    this.container_status = 'Empty';
  } else if (this.container_category === 'IMP' && (!this.container_status || this.container_status === 'Empty')) {
    this.container_status = 'Loaded';
  }

  let otherSum = 0;
  if (Array.isArray(this.other_expenses)) {
    otherSum = this.other_expenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  }

  // Include surcharges in total expense if present
  const surchargesSum =
    (Number(this.detention_charge) || 0) +
    (Number(this.extra_charge) || 0) +
    (Number(this.loading_charge) || 0) +
    (Number(this.handling_charge) || 0) +
    (Number(this.washing_charge) || 0) +
    (Number(this.weighment_charge) || 0) +
    (Number(this.repair_charge) || 0) +
    (Number(this.kb_amount) || 0);

  // Include dynamic charges_breakdown sum as well
  let dynamicChargesSum = 0;
  if (Array.isArray(this.charges_breakdown)) {
    dynamicChargesSum = this.charges_breakdown.reduce(
      (sum, row) => sum + ((row.paid_by || 'Company') === 'Company' ? (Number(row.amount ?? row.bill_amt) || 0) : 0),
      0
    );
  }

  // Sum of all individual Company-incurred trip expenses
  const effectiveHire = isMarketLR ? (Number(this.hire_charge) || 0) : 0;
  const expenseSum =
    (Number(this.kick_off_money) || 0) +
    (Number(this.fuel_expense) || 0) +
    (Number(this.toll_expense) || 0) +
    (Number(this.maintenance_expense) || 0) +
    (Number(this.loading_unloading_expense) || 0) +
    effectiveHire +
    surchargesSum +
    dynamicChargesSum +
    otherSum;

  this.total_expense = Math.round(expenseSum * 100) / 100;

  // Profit per LR calculation: Sales Billable (Quotation/Freight) minus Actual Trip Purchase/Cost
  const effectiveSalesRev =
    Number(this.sales_billing?.total_sales_billable) ||
    Number(this.sales_billing?.agreed_freight_rate) ||
    Number(this.truck_freight || this.freight_amount) ||
    0;
  if (this.sales_billing) {
    const baseSalesFreight = Number(this.sales_billing.agreed_freight_rate) || 0;
    const baseSalesSurcharges = Number(this.sales_billing.billable_charges_total) || 0;
    if (!this.sales_billing.total_sales_billable && (baseSalesFreight > 0 || baseSalesSurcharges > 0)) {
      this.sales_billing.total_sales_billable = Math.round((baseSalesFreight + baseSalesSurcharges) * 100) / 100;
    }
  }
  this.profit = Math.round((effectiveSalesRev - this.total_expense) * 100) / 100;

  // If status is Closed, lock the LR (SRS Section 8 rule)
  if (this.status === LR_STATUS.CLOSED) {
    this.is_locked = true;
  }

  next();
});

// Compound indexes for multi-tenant isolation, sorting and rapid lookup
lrSchema.index({ company: 1, createdAt: -1 });
lrSchema.index({ company: 1, status: 1 });
lrSchema.index({ customer: 1 });

// Text index for search
lrSchema.index({
  lr_no: 'text',
  booking_no: 'text',
  vehicle_number: 'text',
  driver_name: 'text',
});

export const LR = mongoose.model('LR', lrSchema);
export default LR;
