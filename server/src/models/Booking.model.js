import mongoose from 'mongoose';
import './CustomerMaster.model.js';
import './ConsignorConsigneeMaster.model.js';
import './ShippingLineMaster.model.js';
import './Company.model.js';
import './User.model.js';
import { sanitizeOptionalObjectId } from '../utils/objectIdHelper.js';
import {
  ALL_BOOKING_STATUSES,
  BOOKING_STATUS,
  ALL_CONTAINER_SIZES,
  CONTAINER_SIZES,
  ALL_CONTAINER_TYPES,
  CONTAINER_TYPES,
} from '../constants/statuses.js';

/**
 * Embedded Sub-schema for Physical Container Rows in a Booking (1 Row = 1 Container)
 * Client Spec: Container No (4A+7D), Vehicle No, Size, Type, Max Gross Wt, Cargo Wt + Unit, Allocation Status, Validity Date + Loose LxWxH
 */
const bookingContainerLineSchema = new mongoose.Schema(
  {
    container_no: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    vehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'VehicleMaster',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    vehicle_number: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    container_size: {
      type: String,
      required: [true, 'Container size is required.'],
      trim: true,
      default: '20 ft',
    },
    container_type: {
      type: String,
      trim: true,
      default: CONTAINER_TYPES.DRY,
    },
    max_gross_weight: {
      type: Number,
      default: 0,
      min: [0, 'Max gross weight cannot be negative.'],
    },
    cargo_weight: {
      type: Number,
      default: 0,
      min: [0, 'Cargo weight cannot be negative.'],
    },
    cargo_weight_unit: {
      type: String,
      enum: ['KG', 'MT'],
      default: 'MT',
    },
    allocation_status: {
      type: String,
      enum: ['Pending', 'Allocated'],
      default: 'Pending',
    },
    allocated_lr: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LR',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    allocated_lr_no: {
      type: String,
      trim: true,
      default: '',
    },
    repositioning_lr: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LR',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    repositioning_lr_no: {
      type: String,
      trim: true,
      default: '',
    },
    container_validity_date: {
      type: Date,
      default: null,
    },
    container_location: {
      type: String,
      trim: true,
      default: '',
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
    // Compatibility fields preserved (default 1 physical container per row)
    quantity: {
      type: Number,
      default: 1,
      min: [1, 'Quantity must be at least 1.'],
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
    assigned_quantity: {
      type: Number,
      default: 0,
      min: [0, 'Assigned quantity cannot be negative.'],
    },
  },
  { _id: true }
);

/**
 * Audit Sub-schema tracking edits / amendments after Booking creation
 */
const bookingAmendmentSchema = new mongoose.Schema(
  {
    edited_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      set: sanitizeOptionalObjectId,
    },
    edited_by_name: {
      type: String,
      trim: true,
      default: 'System',
    },
    edited_at: {
      type: Date,
      default: Date.now,
    },
    summary: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: false }
);

/**
 * Sub-schema for Itemized Charges in Legacy ERP Billing Section
 */
const bookingChargeItemSchema = new mongoose.Schema(
  {
    category: { type: String, trim: true, default: '' },
    charge_type: { type: String, trim: true, default: '' },
    bill_amt: { type: Number, default: 0, min: 0 },
    advance: { type: Number, default: 0, min: 0 },
    amount: { type: Number, default: 0, min: 0 },
    rcm: { type: Boolean, default: false },
  },
  { _id: false }
);

/**
 * Sub-schema for Voucher Slip Numbers in Legacy ERP
 */
const bookingVoucherSlipsSchema = new mongoose.Schema(
  {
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
  { _id: false }
);

/**
 * Main Booking Schema based on SRS Module 1
 */
const bookingSchema = new mongoose.Schema(
  {
    // Section A: Booking information
    booking_no: {
      type: String,
      required: [true, 'Booking number is required.'],
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      index: true,
    },
    entry_date: {
      type: Date,
      default: Date.now,
      index: true,
    },
    booking_date: {
      type: Date,
      default: Date.now,
      index: true,
    },
    booking_validation_date: {
      type: Date,
      default: null,
      index: true,
    },
    mail_received_datetime: {
      type: Date,
      default: Date.now,
    },
    shipping_line: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ShippingLineMaster',
      default: null,
      set: sanitizeOptionalObjectId,
      index: true,
    },
    shipping_line_booking_ref_no: {
      type: String,
      default: '',
      trim: true,
      uppercase: true,
      index: true,
    },
    mail_attachment_url: {
      type: String,
      default: null,
    },

    // Section B: Customer
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomerMaster',
      required: [true, 'Customer reference is required.'],
      index: true,
    },
    consignor: {
      type: String,
      default: '',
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
      default: '',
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

    // Section C: Container details (lines)
    container_lines: {
      type: [bookingContainerLineSchema],
      default: function () {
        return [
          {
            container_size: this.container_size || '20 ft',
            quantity: 1,
            container_type: this.container_type || 'Dry',
          },
        ];
      },
      validate: {
        validator: (lines) => Array.isArray(lines) && lines.length > 0,
        message: 'A booking must have at least one container line.',
      },
    },

    // Other Cargo Details
    commodity: {
      type: String,
      trim: true,
      default: '',
    },
    estimated_weight_per_container: {
      type: Number,
      default: null,
      min: [0, 'Weight cannot be negative.'],
    },

    // Section D: Route and schedule (4-Stage Empty Location & Loaded Drop + Legacy Sync)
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
    pickup_locations: {
      type: [
        new mongoose.Schema(
          {
            location: { type: String, trim: true, default: '' },
            address: { type: String, trim: true, default: '' },
            notes: { type: String, trim: true, default: '' },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    drop_locations: {
      type: [
        new mongoose.Schema(
          {
            location: { type: String, trim: true, default: '' },
            address: { type: String, trim: true, default: '' },
            notes: { type: String, trim: true, default: '' },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    pickup_location: {
      type: String,
      default: 'Origin Port CFS',
      trim: true,
    },
    loading_location: {
      type: String,
      default: 'Sanand Industrial GIDC',
      trim: true,
    },
    destination: {
      type: String,
      default: 'Mundra Terminal 2',
      trim: true,
    },
    via_stops: {
      type: [
        new mongoose.Schema(
          {
            location: { type: String, trim: true, default: '' },
            distance_km: { type: Number, default: 0, min: 0 },
            sequence: { type: Number, default: 1 },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    total_distance_km: {
      type: Number,
      default: 0,
      min: 0,
    },
    toll_expense: {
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
    cutoff_datetime: {
      type: Date,
      default: () => new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      index: true,
    },
    vessel_name: {
      type: String,
      trim: true,
      default: '',
    },
    voyage_no: {
      type: String,
      trim: true,
      default: '',
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },

    // ── Transport ERP Enhanced Fields (Legacy / Shree Logistics Console) ──
    financial_year: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    entry_no: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    job_no: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      index: true,
    },
    book_type: {
      type: String,
      trim: true,
      default: 'Containerized',
    },
    operation_type: {
      type: String,
      enum: ['Import', 'Export', 'Domestic'],
      default: 'Export',
      index: true,
    },
    commercial_doc_type: {
      type: String,
      enum: ['BE', 'SB', 'DOM'],
      default: 'SB',
    },
    commercial_doc_no: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    commercial_doc_date: {
      type: Date,
      default: null,
    },
    lr_no: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    loading_date: {
      type: Date,
      default: Date.now,
    },
    sailing_date: {
      type: Date,
      default: null,
    },
    transporter_name: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    vehicle_number: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      index: true,
    },
    from_location: {
      type: String,
      trim: true,
      default: '',
    },
    to_location: {
      type: String,
      trim: true,
      default: '',
    },
    company_account: {
      type: String,
      trim: true,
      default: '',
    },
    particulars: {
      type: String,
      trim: true,
      default: '',
    },
    container_status: {
      type: String,
      trim: true,
      default: 'Loaded',
    },
    container_allocation_status: {
      type: String,
      enum: ['Pending', 'Allocated'],
      default: 'Pending',
      index: true,
    },
    container_category: {
      type: String,
      enum: ['EX', 'IMP'],
      default: 'IMP',
      index: true,
    },
    payload_capacity: {
      type: Number,
      default: 0,
      min: 0,
    },
    tare_weight: {
      type: Number,
      default: 0,
      min: 0,
    },
    container_no: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      index: true,
    },
    container_location: {
      type: String,
      trim: true,
      default: '',
    },
    container_size: {
      type: String,
      trim: true,
      default: '20 ft',
    },
    container_type: {
      type: String,
      trim: true,
      default: 'Dry',
    },
    seal_no: {
      type: String,
      trim: true,
      default: '',
    },
    shipping_line_seal_no: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    e_seal_no: {
      type: String,
      trim: true,
      uppercase: true,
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
    pallets_count: {
      type: Number,
      default: 0,
      min: 0,
    },
    actual_weight: {
      type: Number,
      default: 0,
      min: 0,
    },
    chargeable_weight: {
      type: Number,
      default: 0,
      min: 0,
    },
    be_invoice_no: {
      type: String,
      trim: true,
      default: '',
    },
    declared_value: {
      type: Number,
      default: 0,
      min: 0,
    },
    driver_name: {
      type: String,
      trim: true,
      default: '',
    },
    driver_license: {
      type: String,
      trim: true,
      default: '',
    },
    driver_mobile: {
      type: String,
      trim: true,
      default: '',
    },

    // Financial & Advances
    truck_freight: {
      type: Number,
      default: 0,
      min: 0,
    },
    driver_advance: {
      type: Number,
      default: 0,
      min: 0,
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
    balance_freight: {
      type: Number,
      default: 0,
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

    // Trip Surcharges & Operational Expenses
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

    // Vouchers & Slips
    voucher_slips: {
      type: bookingVoucherSlipsSchema,
      default: () => ({}),
    },

    // Multi-Charge Item Breakdown
    charges_breakdown: {
      type: [bookingChargeItemSchema],
      default: [],
    },

    // Lifecycle & Governance (SRS 3.4 & 3.5)
    status: {
      type: String,
      enum: {
        values: ALL_BOOKING_STATUSES,
        message: '{VALUE} is not a valid booking status.',
      },
      default: BOOKING_STATUS.DRAFT,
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
    amendment_history: {
      type: [bookingAmendmentSchema],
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
 * Pre-save calculation hook for Diesel Amount & Balance Freight
 */
bookingSchema.pre('save', function (next) {
  // Auto-calculate Diesel Amount
  const ltr = Number(this.diesel_ltr) || 0;
  const rate = Number(this.diesel_rate) || 0;
  if (ltr > 0 && rate > 0) {
    this.diesel_amount = Math.round(ltr * rate * 100) / 100;
  }

  // Auto-calculate Balance Freight
  const freight = Number(this.truck_freight) || 0;
  const adv = Number(this.driver_advance) || 0;
  const diesel = Number(this.diesel_amount) || 0;
  this.balance_freight = Math.round((freight - adv - diesel) * 100) / 100;

  // Auto financial year if missing
  if (!this.financial_year) {
    const d = this.loading_date ? new Date(this.loading_date) : new Date();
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

  // Sync commercial_doc_no <-> be_invoice_no for backward compatibility
  if (this.isModified('commercial_doc_no') && this.commercial_doc_no !== undefined) {
    this.be_invoice_no = this.commercial_doc_no;
  } else if (this.isModified('be_invoice_no') && this.be_invoice_no !== undefined) {
    this.commercial_doc_no = String(this.be_invoice_no).toUpperCase();
  } else if (this.commercial_doc_no && !this.be_invoice_no) {
    this.be_invoice_no = this.commercial_doc_no;
  } else if (this.be_invoice_no && !this.commercial_doc_no) {
    this.commercial_doc_no = String(this.be_invoice_no).toUpperCase();
  }

  // Sync shipping_line_seal_no <-> seal_no
  if (this.isModified('shipping_line_seal_no') && this.shipping_line_seal_no !== undefined) {
    this.seal_no = this.shipping_line_seal_no;
  } else if (this.isModified('seal_no') && this.seal_no !== undefined) {
    this.shipping_line_seal_no = String(this.seal_no).toUpperCase();
  } else if (this.shipping_line_seal_no && !this.seal_no) {
    this.seal_no = this.shipping_line_seal_no;
  } else if (this.seal_no && !this.shipping_line_seal_no) {
    this.shipping_line_seal_no = String(this.seal_no).toUpperCase();
  }

  // Auto-transition Container Allocation Status: Pending <-> Allocated (Document Section 2.8)
  if (this.container_no && String(this.container_no).trim().length === 11) {
    this.container_allocation_status = 'Allocated';
  } else if (!this.container_no || String(this.container_no).trim() === '') {
    this.container_allocation_status = 'Pending';
  }

  // Sync container_category (EX = Empty Container, IMP = Loaded Container)
  if (this.isModified('container_category')) {
    if (this.container_category === 'EX') this.container_status = 'Empty';
    else if (this.container_category === 'IMP') this.container_status = 'Loaded';
  } else if (!this.container_category) {
    this.container_category = String(this.container_status || '').toLowerCase() === 'empty' ? 'EX' : 'IMP';
  }

  // Sync top-level container & total cargo weight summary from per-container rows
  if (Array.isArray(this.container_lines) && this.container_lines.length > 0) {
    let totalCargoMt = 0;
    for (const line of this.container_lines) {
      const cw = Number(line.cargo_weight) || 0;
      totalCargoMt += line.cargo_weight_unit === 'KG' ? cw / 1000 : cw;
      if (line.container_size === 'Loose') {
        line.container_no = '';
      }
      if (!line.container_validity_date && this.booking_validation_date) {
        line.container_validity_date = this.booking_validation_date;
      }
    }
    if (totalCargoMt > 0) {
      this.actual_weight = Math.round(totalCargoMt * 1000) / 1000;
    }
    const firstWithNo = this.container_lines.find((l) => l.container_no && String(l.container_no).trim());
    if (firstWithNo && !this.container_no) {
      this.container_no = String(firstWithNo.container_no).trim().toUpperCase();
    }
    const firstWithVeh = this.container_lines.find((l) => l.vehicle_number && String(l.vehicle_number).trim());
    if (firstWithVeh && !this.vehicle_number) {
      this.vehicle_number = String(firstWithVeh.vehicle_number).trim().toUpperCase();
    }
  }

  next();
});

/**
 * Virtual: Dynamic Booking Validity Status (Document Section 2.9)
 */
bookingSchema.virtual('booking_validity_status').get(function () {
  if (!this.booking_validation_date) return 'Not Set';
  const endOfValidDay = new Date(this.booking_validation_date);
  endOfValidDay.setHours(23, 59, 59, 999);
  return endOfValidDay.getTime() >= Date.now() ? 'Valid' : 'Expired';
});

/**
 * Virtual: Dynamic Counter Summary per SRS 3.6
 * Overall: Total, Assigned, Pending
 * By Size: 20 ft and 40 ft breakdown
 */
bookingSchema.virtual('counters').get(function () {
  const summary = {
    total: 0,
    assigned: 0,
    pending: 0,
    bySize: {
      [CONTAINER_SIZES.SIZE_20]: { total: 0, assigned: 0, pending: 0 },
      [CONTAINER_SIZES.SIZE_40]: { total: 0, assigned: 0, pending: 0 },
    },
  };

  if (Array.isArray(this.container_lines)) {
    for (const line of this.container_lines) {
      const qty = Number(line.quantity) || 1;
      const assigned = line.allocation_status === 'Allocated' || line.allocated_lr
        ? Math.max(1, Number(line.assigned_quantity) || 0)
        : Math.min(qty, Number(line.assigned_quantity) || 0);
      const pending = Math.max(0, qty - assigned);

      summary.total += qty;
      summary.assigned += assigned;
      summary.pending += pending;

      if (!summary.bySize[line.container_size]) {
        summary.bySize[line.container_size] = { total: 0, assigned: 0, pending: 0 };
      }
      summary.bySize[line.container_size].total += qty;
      summary.bySize[line.container_size].assigned += assigned;
      summary.bySize[line.container_size].pending += pending;
    }
  }

  return summary;
});

/**
 * Helper to check pending capacity for a specific container size
 */
bookingSchema.methods.getPendingForSize = function (size) {
  if (!Array.isArray(this.container_lines)) return 0;
  return this.container_lines
    .filter((line) => line.container_size === size)
    .reduce((sum, line) => sum + Math.max(0, (line.quantity || 0) - (line.assigned_quantity || 0)), 0);
};

// High-performance compound indexes for multi-tenant and sorting queries
bookingSchema.index({ company: 1, createdAt: -1 });
bookingSchema.index({ company: 1, status: 1 });
bookingSchema.index({ company: 1, booking_no: 1 });

// Text index for search
bookingSchema.index({
  booking_no: 'text',
  shipping_line_booking_ref_no: 'text',
  consignor: 'text',
  consignee: 'text',
});

export const Booking = mongoose.model('Booking', bookingSchema);
export default Booking;
