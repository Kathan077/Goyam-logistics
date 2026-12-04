import mongoose from 'mongoose';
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
      required: true,
    },
    shipping_line_name: {
      type: String,
      required: true,
      trim: true,
    },
    consignor: {
      type: String,
      required: true,
      trim: true,
    },
    consignee: {
      type: String,
      required: true,
      trim: true,
    },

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
    },
    driver_name: {
      type: String,
      required: [true, 'Driver name is required.'],
      trim: true,
    },
    driver_mobile: {
      type: String,
      required: [true, 'Driver mobile is required.'],
      trim: true,
    },
    driver_licence_number: {
      type: String,
      required: [true, 'Driver licence number is required.'],
      uppercase: true,
      trim: true,
    },
    driver_licence_expiry: {
      type: Date,
      required: [true, 'Driver licence expiry date is required.'],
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
    balance_freight: {
      type: Number,
      default: 0,
    },

    // 8 Incidental Surcharges from ERP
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
    hire_charge: {
      type: Number,
      default: 0,
      min: [0, 'Market hire charge cannot be negative.'],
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

    // Itemized Charges Breakdown Grid
    charges_breakdown: [
      {
        category: { type: String, trim: true, default: '' },
        charge_type: { type: String, trim: true, default: '' },
        bill_amt: { type: Number, default: 0, min: 0 },
        advance: { type: Number, default: 0, min: 0 },
        amount: { type: Number, default: 0, min: 0 },
        rcm: { type: Boolean, default: false },
        cash_type: { type: String, trim: true, default: '' },
      },
    ],

    // Commercial Billing Overrides & Header Metadata
    billing_party_name: { type: String, trim: true, default: '' },
    company_account: { type: String, trim: true, default: '' },
    financial_year: { type: String, trim: true, default: '' },
    book_type: { type: String, trim: true, default: 'Container Export' },
    operation_type: { type: String, enum: ['Import', 'Export'], default: 'Export', index: true },
    commercial_doc_type: { type: String, enum: ['BE', 'SB'], default: 'SB' },
    commercial_doc_no: { type: String, trim: true, uppercase: true, default: '' },
    commercial_doc_date: { type: Date, default: null },
    shipping_line_seal_no: { type: String, trim: true, uppercase: true, default: '' },
    e_seal_no: { type: String, trim: true, uppercase: true, default: '' },
    entry_no: { type: String, trim: true, default: '' },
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
    },
    status_history: {
      type: [lrStatusHistorySchema],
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
    },
    updated_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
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

  // Auto-calculate Diesel Amount if litres and rate provided
  const ltr = Number(this.diesel_ltr) || 0;
  const rate = Number(this.diesel_rate) || 0;
  if (ltr > 0 && rate > 0) {
    this.diesel_amount = Math.round(ltr * rate * 100) / 100;
  }
  if (this.diesel_amount && !this.fuel_expense) {
    this.fuel_expense = this.diesel_amount;
  }

  // Auto-calculate Net Balance Freight
  const freight = Number(this.truck_freight || this.freight_amount) || 0;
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

  // Operation Type & Commercial Doc Classification (Import -> BE, Export -> SB)
  if (!this.operation_type) {
    this.operation_type = String(this.book_type || '').toLowerCase().includes('import') ? 'Import' : 'Export';
  }
  this.commercial_doc_type = this.operation_type === 'Import' ? 'BE' : 'SB';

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

  // Sum of all individual trip expenses
  const expenseSum =
    (Number(this.kick_off_money) || 0) +
    (Number(this.fuel_expense) || 0) +
    (Number(this.toll_expense) || 0) +
    (Number(this.maintenance_expense) || 0) +
    (Number(this.loading_unloading_expense) || 0) +
    (Number(this.hire_charge) || 0) +
    surchargesSum +
    otherSum;

  this.total_expense = Math.round(expenseSum * 100) / 100;

  // Profit per LR calculation
  this.profit = Math.round((freight - this.total_expense) * 100) / 100;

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
