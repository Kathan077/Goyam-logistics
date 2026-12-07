/**
 * Booking Lifecycle Statuses based on SRS section 3.5
 */
export const BOOKING_STATUS = Object.freeze({
  DRAFT: 'Draft',
  CONFIRMED: 'Confirmed',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
});

export const ALL_BOOKING_STATUSES = Object.freeze(Object.values(BOOKING_STATUS));

/**
 * Lorry Receipt (LR) Lifecycle Statuses based on SRS section 4.6
 */
export const LR_STATUS = Object.freeze({
  CREATED: 'Created',
  LOADED: 'Loaded',
  IN_TRANSIT: 'In Transit',
  DELIVERED: 'Delivered',
  CLOSED: 'Closed',
  CANCELLED: 'Cancelled',
});

export const ALL_LR_STATUSES = Object.freeze(Object.values(LR_STATUS));

/**
 * Container Sizes based on SRS section 3.3 and section 5
 * Note: 40 ft HC is normalized and entered as 40 ft
 */
export const CONTAINER_SIZES = Object.freeze({
  SIZE_20: '20 ft',
  SIZE_40: '40 ft',
});

export const ALL_CONTAINER_SIZES = Object.freeze(Object.values(CONTAINER_SIZES));

/**
 * Truck Sizes based on SRS section 5.1
 */
export const TRUCK_SIZES = Object.freeze({
  SIZE_20: '20 ft',
  SIZE_40: '40 ft',
});

export const ALL_TRUCK_SIZES = Object.freeze(Object.values(TRUCK_SIZES));

/**
 * Container Types based on SRS section 3.3
 */
export const CONTAINER_TYPES = Object.freeze({
  DRY: 'Dry',
  REEFER: 'Reefer',
  OPEN_TOP: 'Open Top',
  FLAT_RACK: 'Flat Rack',
});

export const ALL_CONTAINER_TYPES = Object.freeze(Object.values(CONTAINER_TYPES));

/**
 * Vehicle Ownership Types based on SRS section 4.5 & section 7
 */
export const VEHICLE_TYPES = Object.freeze({
  OWN: 'Own',
  MARKET: 'Market',
});

export const ALL_VEHICLE_TYPES = Object.freeze(Object.values(VEHICLE_TYPES));

/**
 * Operation Types & Commercial Invoicing Classification (Document Section 2.2)
 */
export const OPERATION_TYPES = Object.freeze({
  IMPORT: 'Import',
  EXPORT: 'Export',
  DOMESTIC: 'Domestic',
});

export const ALL_OPERATION_TYPES = Object.freeze(Object.values(OPERATION_TYPES));

export const COMMERCIAL_DOC_TYPES = Object.freeze({
  BE: 'BE', // Bill of Entry (Import)
  SB: 'SB', // Shipping Bill (Export)
  DOM: 'DOM', // Domestic / E-Way Bill
});

export const ALL_COMMERCIAL_DOC_TYPES = Object.freeze(Object.values(COMMERCIAL_DOC_TYPES));

/**
 * Container Allocation Status (Document Section 2.8)
 */
export const CONTAINER_ALLOCATION_STATUS = Object.freeze({
  PENDING: 'Pending',
  ALLOCATED: 'Allocated',
});

export const ALL_CONTAINER_ALLOCATION_STATUSES = Object.freeze(Object.values(CONTAINER_ALLOCATION_STATUS));

/**
 * Container Category (Document Section 2.11)
 * EX  = Empty Container (without cargo)
 * IMP = Loaded Container (carrying cargo)
 */
export const CONTAINER_CATEGORY = Object.freeze({
  EX: 'EX',
  IMP: 'IMP',
});

export const ALL_CONTAINER_CATEGORIES = Object.freeze(Object.values(CONTAINER_CATEGORY));

/**
 * LR Categories (Document Section 2.14)
 */
export const LR_CATEGORIES = Object.freeze({
  STANDARD: 'Standard',
  SHIFTER_LR: 'Shifter LR',
  PURCHASE_LR: 'Purchase LR',
  HIRING_LR: 'Hiring LR',
});

export const ALL_LR_CATEGORIES = Object.freeze(Object.values(LR_CATEGORIES));

/**
 * Inquiry Source & Status (Document Section 2.1 + Extended Multi-Entity Quote Support)
 */
export const INQUIRY_SOURCES = Object.freeze({
  CHA: 'CHA',
  FORWARDER: 'Forwarder',
  DIRECT_CUSTOMER: 'Direct Customer',
  OTHER_ENTITY: 'Other Entity',
});

export const ALL_INQUIRY_SOURCES = Object.freeze(Object.values(INQUIRY_SOURCES));

export const GAUGE_TYPES = Object.freeze({
  IN_GAUGE: 'In-Gauge',
  OUT_OF_GAUGE: 'Out-of-Gauge',
});

export const ALL_GAUGE_TYPES = Object.freeze(Object.values(GAUGE_TYPES));

export const DIMENSION_UNITS = Object.freeze({
  METER: 'm',
  CENTIMETER: 'cm',
  FEET: 'ft',
  INCH: 'in',
});

export const ALL_DIMENSION_UNITS = Object.freeze(Object.values(DIMENSION_UNITS));

export const INQUIRY_CONTAINER_SIZES = Object.freeze([
  '20 ft',
  '40 ft',
  '40 ft HC',
  'Loose',
  'Other',
]);

export const DEFAULT_INQUIRY_CHARGE_TYPES = Object.freeze([
  'Basic Freight / Transportation',
  'Empty Container Pickup Charge',
  'Loaded Drop / Lift-Off Charge',
  'LOLO (Lift On / Lift Off)',
  'Detention / Halting Charge',
  'Toll & Highway Tax',
  'Weighment (Kanta) Charge',
  'ODC / Out-of-Gauge Surcharge',
  'Escort / Pilot Vehicle Charge',
  'Port Gate / Customs Docs Charge',
  'Loading / Unloading / Labour',
  'Misc / Halting Overnight',
  'Other',
]);

export const INQUIRY_STATUSES = Object.freeze({
  OPEN: 'Open',
  QUOTED: 'Quoted',
  CONVERTED: 'Converted',
  CLOSED: 'Closed',
});

export const ALL_INQUIRY_STATUSES = Object.freeze(Object.values(INQUIRY_STATUSES));

/**
 * Purchasing Module Constants (Document Section 2.15)
 */
export const PURCHASE_CATEGORIES = Object.freeze({
  SPARE_PARTS: 'Spare Parts',
  TYRES: 'Tyres & Tubes',
  FUEL: 'Diesel & Fuel',
  MAINTENANCE: 'Fleet Maintenance',
  OFFICE: 'Office Supplies',
  EQUIPMENT: 'Logistics Equipment',
  OTHER: 'Other',
});

export const ALL_PURCHASE_CATEGORIES = Object.freeze(Object.values(PURCHASE_CATEGORIES));

export const PURCHASE_PAYMENT_STATUS = Object.freeze({
  PENDING: 'Pending',
  PARTIAL: 'Partial',
  PAID: 'Paid',
});

export const ALL_PURCHASE_PAYMENT_STATUS = Object.freeze(Object.values(PURCHASE_PAYMENT_STATUS));

/**
 * Location Master Types based on SRS section 7
 */
export const LOCATION_TYPES = Object.freeze({
  YARD: 'yard',
  FACTORY: 'factory',
  PORT: 'port',
  ICD: 'ICD',
  CFS: 'CFS',
});

export const ALL_LOCATION_TYPES = Object.freeze(Object.values(LOCATION_TYPES));

/**
 * Expense Head Master Status
 */
export const EXPENSE_HEAD_STATUS = Object.freeze({
  ACTIVE: 'active',
  INACTIVE: 'inactive',
});

/**
 * Valid LR Status Transitions Matrix
 */
export const VALID_LR_TRANSITIONS = Object.freeze({
  [LR_STATUS.CREATED]: [LR_STATUS.LOADED, LR_STATUS.IN_TRANSIT, LR_STATUS.CANCELLED],
  [LR_STATUS.LOADED]: [LR_STATUS.IN_TRANSIT, LR_STATUS.CANCELLED],
  [LR_STATUS.IN_TRANSIT]: [LR_STATUS.DELIVERED, LR_STATUS.CANCELLED],
  [LR_STATUS.DELIVERED]: [LR_STATUS.CLOSED],
  [LR_STATUS.CLOSED]: [],    // Closed LR cannot transition unless unlocked by Admin
  [LR_STATUS.CANCELLED]: [], // Cancelled is a terminal state
});

/**
 * Valid Booking Status Transitions Matrix
 */
export const VALID_BOOKING_TRANSITIONS = Object.freeze({
  [BOOKING_STATUS.DRAFT]: [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.CANCELLED],
  [BOOKING_STATUS.CONFIRMED]: [BOOKING_STATUS.IN_PROGRESS, BOOKING_STATUS.CANCELLED],
  [BOOKING_STATUS.IN_PROGRESS]: [BOOKING_STATUS.COMPLETED, BOOKING_STATUS.CANCELLED],
  [BOOKING_STATUS.COMPLETED]: [],   // Terminal state
  [BOOKING_STATUS.CANCELLED]: [],   // Terminal state (Admin only)
});

/**
 * Helpers for transition validations
 */
export const isValidLRTransition = (currentStatus, nextStatus) => {
  const allowed = VALID_LR_TRANSITIONS[currentStatus];
  return allowed ? allowed.includes(nextStatus) : false;
};

export const isValidBookingTransition = (currentStatus, nextStatus) => {
  const allowed = VALID_BOOKING_TRANSITIONS[currentStatus];
  return allowed ? allowed.includes(nextStatus) : false;
};

/**
 * Helper to check if an LR is Delivered or Closed (used for container retention purge safeguards)
 */
export const isLRDeliveredOrClosed = (status) => {
  return status === LR_STATUS.DELIVERED || status === LR_STATUS.CLOSED;
};

export default {
  BOOKING_STATUS,
  ALL_BOOKING_STATUSES,
  LR_STATUS,
  ALL_LR_STATUSES,
  CONTAINER_SIZES,
  ALL_CONTAINER_SIZES,
  TRUCK_SIZES,
  ALL_TRUCK_SIZES,
  CONTAINER_TYPES,
  ALL_CONTAINER_TYPES,
  VEHICLE_TYPES,
  ALL_VEHICLE_TYPES,
  INQUIRY_SOURCES,
  ALL_INQUIRY_SOURCES,
  INQUIRY_STATUSES,
  ALL_INQUIRY_STATUSES,
  GAUGE_TYPES,
  ALL_GAUGE_TYPES,
  DIMENSION_UNITS,
  ALL_DIMENSION_UNITS,
  INQUIRY_CONTAINER_SIZES,
  DEFAULT_INQUIRY_CHARGE_TYPES,
  LOCATION_TYPES,
  ALL_LOCATION_TYPES,
  EXPENSE_HEAD_STATUS,
  VALID_LR_TRANSITIONS,
  VALID_BOOKING_TRANSITIONS,
  isValidLRTransition,
  isValidBookingTransition,
  isLRDeliveredOrClosed,
};
