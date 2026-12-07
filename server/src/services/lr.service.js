import mongoose from 'mongoose';
import { LR } from '../models/LR.model.js';
import { Booking } from '../models/Booking.model.js';
import { DistanceMaster } from '../models/DistanceMaster.model.js';
import { CustomerMaster } from '../models/CustomerMaster.model.js';
import { ConsignorConsigneeMaster } from '../models/ConsignorConsigneeMaster.model.js';
import { ShippingLineMaster } from '../models/ShippingLineMaster.model.js';
import { VehicleMaster } from '../models/VehicleMaster.model.js';
import { DriverMaster } from '../models/DriverMaster.model.js';
import { User } from '../models/User.model.js';
import { OfficeMaster } from '../models/OfficeMaster.model.js';
import {
  LR_STATUS,
  BOOKING_STATUS,
  isValidLRTransition,
} from '../constants/statuses.js';
import { ROLES } from '../constants/roles.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { ApiError } from '../utils/customError.js';
import {
  getNextLRNumber,
  getNextLREntryNumber,
  getDefaultFinYearString,
  isAutoSequenceInput,
  saveWithAutoSequenceRetry,
} from './numberSequence.service.js';
import {
  assertTruckCapacity,
  assertNoDuplicateContainersOnLR,
} from './capacityCheck.service.js';
import { validateIsoContainer } from '../utils/isoContainerValidator.js';
import {
  validateContainersAvailability,
  registerContainersForLR,
  releaseContainersForLR,
  recalculateRetentionForLR,
} from './containerRegister.service.js';
import { syncBookingContainerAssignments } from './booking.service.js';
import { logAuditEvent } from '../middlewares/auditLogger.middleware.js';
import { normalizeMovementFields } from '../utils/routeMovementSync.js';
import { normalizeObjectIdFields, sanitizeOptionalObjectId } from '../utils/objectIdHelper.js';
import { safeRegex } from '../utils/regexHelper.js';
import { evaluateLrKycCompliance } from './fleetLinkSync.service.js';

const LR_OPTIONAL_OBJECT_IDS = [
  'customer',
  'shipping_line',
  'consignor_id',
  'consignee_id',
  'billing_party',
  'vehicle',
  'vehicle_owner_company',
  'dispatch_office',
  'driver',
  'booking_container_line_id',
];

const normalizeLRPayloadObjectIds = (payload = {}) => {
  normalizeObjectIdFields(payload, LR_OPTIONAL_OBJECT_IDS);
  if (Array.isArray(payload.fuel_entries)) {
    for (const fe of payload.fuel_entries) {
      normalizeObjectIdFields(fe, ['fuel_pump', 'paid_office']);
    }
  }
  if (Array.isArray(payload.charges_breakdown)) {
    for (const cb of payload.charges_breakdown) {
      normalizeObjectIdFields(cb, ['yard_id', 'paid_office']);
    }
  }
  if (payload.sales_billing && typeof payload.sales_billing === 'object') {
    normalizeObjectIdFields(payload.sales_billing, ['quotation']);
  }
  return payload;
};
import { syncLRFinancialLedgers } from './ledgerSync.service.js';

export const resolveLRVehicleAndOfficeMeta = async (lrData = {}, userId = null) => {
  const actorUser = userId
    ? await User.findById(userId).populate('default_office', 'name').select('name role default_office default_office_name').lean()
    : null;

  let vehicleDoc = null;
  if (lrData.vehicle && mongoose.Types.ObjectId.isValid(String(lrData.vehicle))) {
    vehicleDoc = await VehicleMaster.findById(lrData.vehicle).populate('owner_company', 'name').lean();
  } else if (lrData.vehicle_number && String(lrData.vehicle_number).trim() && String(lrData.vehicle_number).trim().toUpperCase() !== 'UNASSIGNED') {
    vehicleDoc = await VehicleMaster.findOne({ vehicle_number: String(lrData.vehicle_number).trim().toUpperCase() })
      .populate('owner_company', 'name')
      .lean();
  }

  let ownershipSnap = lrData.vehicle_ownership_snapshot || '';
  if (!ownershipSnap) {
    if (vehicleDoc) {
      ownershipSnap = vehicleDoc.ownership_mode || (vehicleDoc.type === 'Market' ? 'MARKET' : 'OWN');
    } else if (lrData.vehicle_type === 'Market' || (lrData.transporter_name && !String(lrData.transporter_name).toLowerCase().includes('own'))) {
      ownershipSnap = 'MARKET';
    } else {
      ownershipSnap = 'OWN';
    }
  }

  const effectiveVehicleType = ownershipSnap === 'MARKET' ? 'Market' : 'Own';
  const ownerCompanyId = vehicleDoc?.owner_company?._id || vehicleDoc?.owner_company || null;
  const ownerCompanyName = vehicleDoc?.owner_company?.name || vehicleDoc?.owner_company_name || '';

  let dispatchOfficeId = lrData.dispatch_office && mongoose.Types.ObjectId.isValid(String(lrData.dispatch_office))
    ? lrData.dispatch_office
    : actorUser?.default_office?._id || actorUser?.default_office || null;
  let dispatchOfficeName = lrData.dispatch_office_name || actorUser?.default_office?.name || actorUser?.default_office_name || '';
  if (dispatchOfficeId && !dispatchOfficeName) {
    const offDoc = await OfficeMaster.findById(dispatchOfficeId).select('name').lean();
    dispatchOfficeName = offDoc?.name || '';
  }

  return {
    actorUser,
    vehicleOwnershipMeta: {
      vehicle_type: effectiveVehicleType,
      vehicle_ownership_snapshot: ownershipSnap,
      vehicle_owner_company: ownerCompanyId,
      vehicle_owner_company_name: ownerCompanyName,
      dispatch_office: dispatchOfficeId || null,
      dispatch_office_name: dispatchOfficeName,
    },
  };
};

const LR_DIFF_TRACKED_FIELDS = [
  ['vehicle_number', 'Vehicle No'],
  ['vehicle_type', 'Vehicle Type'],
  ['driver_name', 'Driver Name'],
  ['driver_mobile', 'Driver Mobile'],
  ['dispatch_office_name', 'Dispatch Office'],
  ['truck_freight', 'Purchase / Truck Freight (₹)'],
  ['hire_charge', 'Market Hire Charge (₹)'],
  ['driver_advance', 'Driver Advance (₹)'],
  ['diesel_ltr', 'Diesel (Ltr)'],
  ['diesel_amount', 'Diesel Total (₹)'],
  ['detention_days', 'Detention Days'],
  ['detention_rate_per_day', 'Detention Rate/Day (₹)'],
  ['detention_charge', 'Detention Total (₹)'],
  ['loading_charge', 'Loading / Unloading (₹)'],
  ['loading_unloading_location', 'L/U Yard'],
  ['handling_charge', 'Handling Charge (₹)'],
  ['washing_charge', 'Washing Charge (₹)'],
  ['weighment_charge', 'Weighment Charge (₹)'],
  ['repair_charge', 'Repair Charge (₹)'],
  ['kb_amount', 'KB Amount (₹)'],
  ['extra_charge', 'Extra Charge (₹)'],
  ['from_location', 'Origin'],
  ['to_location', 'Destination'],
  ['e_seal_no', 'E-Seal No'],
  ['shipping_line_seal_no', 'Shipping Line Seal'],
  ['remarks', 'Remarks'],
];

/**
 * Create a new Lorry Receipt (LR)
 * Rule (SRS Module 2 & Sections 4, 5, 6):
 * - Validates linked booking state (must be Confirmed or In Progress)
 * - Truck physical capacity check (20ft truck = 1x 20ft; 40ft truck = 1x 40ft OR 2x 20ft)
 * - Container uniqueness check on same LR
 * - Container ISO 6346 validation
 * - Checks availability in active ContainerRegister (30-60 days retention window)
 * - Auto-populates distance from DistanceMaster if available
 * - Atomically generates sequential LR number: LR-YYYY-XXXXX
 * - Automatically recalculates Booking assigned counters and status
 *
 * @param {object} lrData
 * @param {string|mongoose.Types.ObjectId} userId
 * @returns {Promise<object>} Created LR
 */
export const createLR = async (lrData, userId) => {
  normalizeLRPayloadObjectIds(lrData);
  // 1. Verify linked booking exists and is eligible for LR creation
  const booking = await Booking.findById(lrData.booking)
    .populate('customer', 'name code')
    .populate('shipping_line', 'name code');

  if (!booking) {
    throw new ApiError(404, 'Linked booking not found.', ERROR_CODES.BOOKING_NOT_FOUND);
  }

  if (booking.status === BOOKING_STATUS.DRAFT) {
    throw new ApiError(
      400,
      'Cannot create an LR against a Draft booking. Please confirm the booking first.',
      ERROR_CODES.INVALID_BOOKING_STATUS_TRANSITION
    );
  }

  if (booking.status === BOOKING_STATUS.CANCELLED) {
    throw new ApiError(
      400,
      'Cannot create an LR against a Cancelled booking.',
      ERROR_CODES.INVALID_BOOKING_STATUS_TRANSITION
    );
  }

  // Normalize containers array when caller sends flat container fields (matching booking dispatch endpoint)
  if (!Array.isArray(lrData.containers) || lrData.containers.length === 0) {
    const fallbackSize = lrData.container_size || lrData.truck_size || '20 ft';
    const isLooseCargo = fallbackSize === 'Loose' || String(lrData.book_type || booking.book_type || '').toLowerCase().includes('loose');
    const flatContNo = isLooseCargo ? '' : String(lrData.container_no || '').trim().toUpperCase();
    lrData.containers = [
      {
        container_no: flatContNo,
        allocation_status: isLooseCargo ? 'Allocated' : (flatContNo ? 'Allocated' : (lrData.container_allocation_status || 'Pending')),
        container_size: fallbackSize,
        container_type: lrData.container_type || 'Dry',
        container_category: lrData.container_category || 'IMP',
        payload_capacity: Number(lrData.payload_capacity) || 0,
        tare_weight: Number(lrData.tare_weight) || 0,
        max_gross_weight: Number(lrData.max_gross_weight) || 0,
        seal_no: String(lrData.shipping_line_seal_no || lrData.seal_no || booking.shipping_line_seal_no || booking.seal_no || '').trim().toUpperCase(),
        e_seal_no: String(lrData.e_seal_no || booking.e_seal_no || '').trim().toUpperCase(),
        cargo_weight: parseFloat(lrData.actual_weight) || null,
        cargo_weight_unit: lrData.cargo_weight_unit === 'KG' ? 'KG' : 'MT',
        loose_length: lrData.loose_length !== '' && lrData.loose_length !== null && lrData.loose_length !== undefined ? Number(lrData.loose_length) : null,
        loose_width: lrData.loose_width !== '' && lrData.loose_width !== null && lrData.loose_width !== undefined ? Number(lrData.loose_width) : null,
        loose_height: lrData.loose_height !== '' && lrData.loose_height !== null && lrData.loose_height !== undefined ? Number(lrData.loose_height) : null,
        loose_dim_unit: lrData.loose_dim_unit || 'ft',
        packages_description: lrData.particulars || lrData.commodity || '',
      },
    ];
  }
  if (!lrData.planned_date) {
    lrData.planned_date = lrData.lr_date || lrData.loading_date || new Date();
  }

  // 2. Validate Truck Capacity (SRS Section 5)
  assertTruckCapacity(lrData.truck_size, lrData.containers);

  // 3. Ensure no duplicate containers on this exact LR (SRS Section 6.4 Safeguard 6)
  assertNoDuplicateContainersOnLR(lrData.containers);

  // 4. Validate 4A+7N format (or allow blank when container allocation status is Pending or Loose cargo)
  const allocatedNumbers = [];
  for (const c of lrData.containers) {
    const isLoose = c.container_size === 'Loose' || String(lrData.book_type || booking.book_type || '').toLowerCase().includes('loose');
    const rawNo = isLoose ? '' : (c.container_no || '').trim().toUpperCase();
    const isPending = isLoose || (!rawNo && (c.allocation_status === 'Pending' || lrData.container_allocation_status === 'Pending'));
    if (rawNo) {
      const isoResult = validateIsoContainer(rawNo);
      if (!isoResult.isValid) {
        throw new ApiError(
          400,
          `Invalid container '${c.container_no}': ${isoResult.error}`,
          ERROR_CODES.INVALID_ISO_CONTAINER
        );
      }
      c.container_no = isoResult.containerNumber;
      c.allocation_status = 'Allocated';
      allocatedNumbers.push(isoResult.containerNumber);
    } else if (isPending) {
      c.container_no = '';
      c.allocation_status = isLoose ? 'Allocated' : 'Pending';
    } else {
      throw new ApiError(
        400,
        'Container number is required when allocation status is Allocated. Select Pending if container number is awaited.',
        ERROR_CODES.INVALID_ISO_CONTAINER
      );
    }
  }

  // 5. Check container availability in active ContainerRegister for allocated container numbers
  const allowSameBookingStage = lrData.lr_stage && lrData.lr_stage !== 'Full Round Trip';
  const availability = await validateContainersAvailability(
    allocatedNumbers,
    null,
    allowSameBookingStage ? booking._id : null
  );

  if (!availability.isAvailable) {
    throw new ApiError(
      409,
      `Container(s) already active in register: ${availability.conflictingContainers.join(', ')}. Cannot allocate to a new trip until retention window expires.`,
      ERROR_CODES.CONTAINER_ALREADY_IN_USE
    );
  }

  const normalizedRoute = normalizeMovementFields(lrData, booking);

  // 5b. Lock check against explicit Booking container row (prevent duplicate LR on same physical container)
  let resolvedLineId = lrData.booking_container_line_id || null;
  if (!resolvedLineId && allocatedNumbers.length > 0 && Array.isArray(booking.container_lines)) {
    const matchedLine = booking.container_lines.find(
      (l) =>
        String(l.container_no || '').trim().toUpperCase() === allocatedNumbers[0] &&
        l.allocation_status !== 'Allocated' &&
        !l.allocated_lr
    );
    if (matchedLine?._id) resolvedLineId = matchedLine._id;
  }

  if (resolvedLineId && lrData.lr_stage !== 'Repositioning LR') {
    const existingLineLr = await LR.findOne({
      booking: booking._id,
      booking_container_line_id: resolvedLineId,
      lr_stage: { $ne: 'Repositioning LR' },
      status: { $ne: LR_STATUS.CANCELLED },
    }).select('lr_no').lean();

    if (existingLineLr) {
      throw new ApiError(
        409,
        `This Booking container row is already dispatched on active LR #${existingLineLr.lr_no}. Please select another Pending container.`,
        ERROR_CODES.CONTAINER_ALREADY_IN_USE
      );
    }
  }

  // 6. Auto-inherit route plan from Booking or fetch distance from DistanceMaster
  let calculatedDistance =
    Number(lrData.total_distance_km) ||
    Number(lrData.route_plan?.total_distance_km) ||
    Number(booking.total_distance_km) ||
    Number(booking.route_plan?.total_distance_km) ||
    0;
  let standardToll = Number(booking.toll_expense) || Number(booking.route_plan?.estimated_toll_inr) || 0;

  if (calculatedDistance === 0 && normalizedRoute.from_location && normalizedRoute.to_location) {
    const standardDistanceDoc = await DistanceMaster.findDistanceBetween(
      normalizedRoute.from_location,
      normalizedRoute.to_location
    );
    if (standardDistanceDoc) {
      calculatedDistance = standardDistanceDoc.distance_km;
      standardToll = standardDistanceDoc.toll_charges || 0;
    }
  }

  // 7. Determine manual LR override or generate atomic per-company LR number & independent LR Entry No
  const effectiveCompanyId = lrData.company || booking.company || null;
  const lrFinYear = lrData.financial_year || booking.financial_year || getDefaultFinYearString();
  const isAutoLrEntry = isAutoSequenceInput(lrData.lr_entry_no);
  const lr_entry_no = isAutoLrEntry
    ? await getNextLREntryNumber(effectiveCompanyId, lrFinYear)
    : lrData.lr_entry_no.trim().toUpperCase();

  if (!isAutoLrEntry && effectiveCompanyId) {
    const dupLrEntry = await LR.findOne({ company: effectiveCompanyId, lr_entry_no }).select('_id lr_no').lean();
    if (dupLrEntry) {
      throw new ApiError(
        409,
        `LR Entry No '${lr_entry_no}' already exists on LR #${dupLrEntry.lr_no}.`,
        ERROR_CODES.DUPLICATE_MASTER_ENTRY
      );
    }
  }

  let resolvedCustomerId = booking.customer._id || booking.customer;
  let resolvedCustomerName = booking.customer.name || lrData.customer_name || 'Unknown Customer';
  if (lrData.customer && mongoose.Types.ObjectId.isValid(String(lrData.customer))) {
    const lrCustDoc = await CustomerMaster.findById(lrData.customer).select('_id name').lean();
    if (lrCustDoc) {
      resolvedCustomerId = lrCustDoc._id;
      resolvedCustomerName = lrCustDoc.name;
    }
  }

  const isAutoLR = isAutoSequenceInput(lrData.lr_no);
  const manualLrNo = isAutoLR ? '' : lrData.lr_no.trim().toUpperCase();
  if (!isAutoLR) {
    const duplicate = await LR.findOne({ lr_no: manualLrNo }).select('_id').lean();
    if (duplicate) {
      throw new ApiError(400, `LR number '${manualLrNo}' already exists.`);
    }
  }

  // 8. Construct LR entity
  const initialStatus = lrData.status || LR_STATUS.CREATED;
  const isDepartureSet = Boolean(lrData.departure_date);

  // If status is In Transit on creation, departure date is mandatory
  if (initialStatus === LR_STATUS.IN_TRANSIT && !isDepartureSet) {
    throw new ApiError(
      400,
      'Departure date is mandatory for In Transit status.',
      ERROR_CODES.DEPARTURE_DATE_REQUIRED
    );
  }

  const rawOpStr = String(lrData.book_type || booking.book_type || '').toLowerCase();
  const effectiveOperationType =
    lrData.operation_type ||
    booking.operation_type ||
    (rawOpStr.includes('import') ? 'Import' : rawOpStr.includes('domestic') ? 'Domestic' : 'Export');

  // Evaluate Vehicle/Owner/Driver KYC status (non-blocking) + Ownership/Office Snapshot
  const [kycEval, metaResolved] = await Promise.all([
    evaluateLrKycCompliance(lrData),
    resolveLRVehicleAndOfficeMeta(lrData, userId),
  ]);
  if (!lrData.vehicle && kycEval.vehicleId) {
    lrData.vehicle = kycEval.vehicleId;
  }

  // Resolve full Consignor & Consignee Address/GSTIN from Unified CustomerMaster OR ConsignorConsigneeMaster
  const resolveLrPartySnapshot = async (prefix) => {
    const idKey = `${prefix}_id`;
    const rawId = lrData[idKey];
    const rawName = String(lrData[prefix] || '').trim();
    const bookingName = String(booking[prefix] || '').trim();
    let masterDoc = null;
    if (rawId && mongoose.Types.ObjectId.isValid(String(rawId))) {
      masterDoc =
        (await CustomerMaster.findById(rawId).lean()) ||
        (await ConsignorConsigneeMaster.findById(rawId).lean());
    } else if (rawName && effectiveCompanyId) {
      const esc = rawName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(`^${esc}$`, 'i');
      masterDoc =
        (await CustomerMaster.findOne({ company: effectiveCompanyId, name: rx, isActive: true }).lean()) ||
        (await ConsignorConsigneeMaster.findOne({ company: effectiveCompanyId, name: rx, isActive: true }).lean());
    } else if (!rawName && booking[`${prefix}_id`]) {
      masterDoc =
        (await CustomerMaster.findById(booking[`${prefix}_id`]).lean()) ||
        (await ConsignorConsigneeMaster.findById(booking[`${prefix}_id`]).lean());
    }
    const nameChangedFromBooking = rawName && bookingName && rawName.toLowerCase() !== bookingName.toLowerCase();
    if (masterDoc) {
      const formattedAddr = [masterDoc.address, masterDoc.city, masterDoc.state, masterDoc.pincode].filter(Boolean).join(', ');
      lrData[idKey] = masterDoc._id;
      lrData[prefix] = rawName || masterDoc.name;
      if (!lrData[`${prefix}_address`] || nameChangedFromBooking) lrData[`${prefix}_address`] = formattedAddr;
      if (!lrData[`${prefix}_city`] || nameChangedFromBooking) lrData[`${prefix}_city`] = masterDoc.city || '';
      if (!lrData[`${prefix}_state`] || nameChangedFromBooking) lrData[`${prefix}_state`] = masterDoc.state || '';
      if (!lrData[`${prefix}_gstin`] || nameChangedFromBooking) lrData[`${prefix}_gstin`] = masterDoc.gstin || '';
      if (!lrData[`${prefix}_mobile`] || nameChangedFromBooking) lrData[`${prefix}_mobile`] = masterDoc.mobile || masterDoc.phone || masterDoc.contact_no || '';
    }
  };
  await Promise.all([resolveLrPartySnapshot('consignor'), resolveLrPartySnapshot('consignee')]);

  const buildLRDoc = (resolvedLrNo) =>
    new LR({
      ...lrData,
      ...normalizedRoute,
      ...metaResolved.vehicleOwnershipMeta,
      driver_licence_expiry: lrData.driver_licence_expiry ? new Date(lrData.driver_licence_expiry) : null,
      kyc_incomplete: kycEval.kyc_incomplete,
      kyc_missing_items: kycEval.kyc_missing_items,
      lr_no: resolvedLrNo,
      lr_entry_no,
      entry_no: lrData.entry_no || booking.entry_no || '',
      booking_container_line_id: resolvedLineId || null,
      lr_date: lrData.lr_date ? new Date(lrData.lr_date) : new Date(),
      loading_date: lrData.loading_date ? new Date(lrData.loading_date) : (lrData.lr_date ? new Date(lrData.lr_date) : new Date()),
      financial_year: lrData.financial_year || booking.financial_year || '',
      book_type: lrData.book_type || booking.book_type || 'Container Export',
      operation_type: effectiveOperationType,
      commercial_doc_type:
        effectiveOperationType === 'Import' ? 'BE' : effectiveOperationType === 'Domestic' ? 'DOM' : 'SB',
      commercial_doc_no: lrData.commercial_doc_no || lrData.be_invoice_no || booking.commercial_doc_no || booking.be_invoice_no || '',
      commercial_doc_date: lrData.commercial_doc_date || booking.commercial_doc_date || null,
      shipping_line_seal_no: lrData.shipping_line_seal_no || lrData.containers?.[0]?.seal_no || booking.shipping_line_seal_no || booking.seal_no || '',
      e_seal_no: lrData.e_seal_no?.trim()?.toUpperCase() || lrData.containers?.[0]?.e_seal_no?.trim()?.toUpperCase() || booking.e_seal_no || '',
      company: effectiveCompanyId,
      booking: booking._id,
      booking_no: booking.booking_no,
      job_no: lrData.job_no !== undefined ? lrData.job_no : (booking.job_no || ''),
      customer: resolvedCustomerId,
      customer_name: resolvedCustomerName,
      shipping_line: booking.shipping_line?._id || booking.shipping_line || null,
      shipping_line_name: booking.shipping_line?.name || '',
      consignor: lrData.consignor?.trim() || booking.consignor?.trim() || booking.customer?.name || 'Shipper',
      consignor_id: lrData.consignor_id || booking.consignor_id || null,
      consignor_address: lrData.consignor_address || booking.consignor_address || '',
      consignor_city: lrData.consignor_city || booking.consignor_city || '',
      consignor_state: lrData.consignor_state || booking.consignor_state || '',
      consignor_gstin: lrData.consignor_gstin || booking.consignor_gstin || '',
      consignor_mobile: lrData.consignor_mobile || booking.consignor_mobile || '',
      consignee: lrData.consignee?.trim() || booking.consignee?.trim() || booking.customer?.name || 'Consignee',
      consignee_id: lrData.consignee_id || booking.consignee_id || null,
      consignee_address: lrData.consignee_address || booking.consignee_address || '',
      consignee_city: lrData.consignee_city || booking.consignee_city || '',
      consignee_state: lrData.consignee_state || booking.consignee_state || '',
      consignee_gstin: lrData.consignee_gstin || booking.consignee_gstin || '',
      consignee_mobile: lrData.consignee_mobile || booking.consignee_mobile || '',
      factory_unit_number: lrData.factory_unit_number || booking.factory_unit_number || '',
      factory_unit_name: lrData.factory_unit_name || booking.factory_unit_name || '',
      factory_area_name: lrData.factory_area_name || booking.factory_area_name || '',
      factory_area_code: lrData.factory_area_code || booking.factory_area_code || '',
      factory_unit_address: lrData.factory_unit_address || booking.factory_unit_address || '',
      billing_mode: lrData.billing_mode || booking.billing_mode || 'DIRECT',
      billing_party: lrData.billing_party !== undefined ? (lrData.billing_party || booking.billing_party || null) : (booking.billing_party || null),
      billing_party_name: lrData.billing_party_name || booking.billing_party_name || '',
      billing_party_gstin: lrData.billing_party_gstin || booking.billing_party_gstin || '',
      billing_party_pan: lrData.billing_party_pan || booking.billing_party_pan || '',
      billing_party_address: lrData.billing_party_address || booking.billing_party_address || '',
      billing_party_state_code: lrData.billing_party_state_code || booking.billing_party_state_code || '',
      total_distance_km: calculatedDistance,
      toll_expense: lrData.toll_expense !== undefined ? lrData.toll_expense : standardToll,
      via_stops: Array.isArray(lrData.via_stops) && lrData.via_stops.length > 0 ? lrData.via_stops : (booking.via_stops || []),
      route_plan: lrData.route_plan || booking.route_plan || undefined,
      port: lrData.port || booking.port || '',
      pod: lrData.pod || booking.pod || '',
      status: initialStatus,
      is_locked: initialStatus === LR_STATUS.CLOSED,
      status_history: [
        {
          status: initialStatus,
          changed_at: new Date(),
          changed_by: userId,
          notes: 'LR Created',
        },
      ],
      created_by: userId,
      updated_by: userId,
    });

  const savedLR = isAutoLR
    ? await saveWithAutoSequenceRetry({
        uniqueField: 'lr_no',
        generateNextFn: () => getNextLRNumber(effectiveCompanyId),
        buildDocument: buildLRDoc,
      })
    : await buildLRDoc(manualLrNo).save();

  // 9. Register containers into active ContainerRegister
  await registerContainersForLR({
    lrId: savedLR._id,
    lrNo: savedLR.lr_no,
    bookingId: booking._id,
    bookingNo: booking.booking_no,
    containers: savedLR.containers,
    plannedDate: savedLR.planned_date,
    departureDate: savedLR.departure_date,
    user: userId,
    allowSameBooking: allowSameBookingStage,
  });

  // 10. Synchronize Booking assigned containers counter & status + Financial Ledgers
  await syncBookingContainerAssignments(booking._id);
  await syncLRFinancialLedgers(savedLR, metaResolved.actorUser).catch((e) =>
    console.warn('Ledger sync warning on createLR:', e.message)
  );

  // Return populated record
  return await LR.findById(savedLR._id)
    .populate('booking')
    .populate('vehicle')
    .populate('driver')
    .populate('created_by', 'name email role');
};

/**
 * Update an existing LR
 * Rule (SRS Section 4.5 & 8):
 * - If locked (Closed) and user is not Admin: forbidden
 * - If containers or truck size modified, re-evaluates capacity and active register
 * - If trip dates changed, re-calculates retention window
 * - Financials automatically recalculate P&L on save
 *
 * @param {string|mongoose.Types.ObjectId} lrId
 * @param {object} updateData
 * @param {string} userRole
 * @param {string|mongoose.Types.ObjectId} userId
 * @returns {Promise<object>} Updated LR
 */
export const updateLR = async (lrId, updateData, userRole, userId) => {
  normalizeLRPayloadObjectIds(updateData);
  const lr = await LR.findById(lrId);
  if (!lr) {
    throw new ApiError(404, 'LR not found.', ERROR_CODES.LR_NOT_FOUND);
  }

  if (lr.status === LR_STATUS.CANCELLED) {
    throw new ApiError(400, 'Cancelled LRs cannot be updated.', ERROR_CODES.LR_CLOSED_LOCKED);
  }

  if (lr.is_locked && userRole !== ROLES.ADMIN) {
    throw new ApiError(
      403,
      'LR is locked because it is Closed. Only Admin can update a closed LR.',
      ERROR_CODES.LR_CLOSED_LOCKED
    );
  }

  // Support flat container fields update when sent from UI modal without containers array
  if (
    !updateData.containers &&
    (updateData.container_no !== undefined ||
      updateData.container_size !== undefined ||
      updateData.container_type !== undefined ||
      updateData.container_allocation_status !== undefined ||
      updateData.container_category !== undefined ||
      updateData.payload_capacity !== undefined ||
      updateData.tare_weight !== undefined ||
      updateData.seal_no !== undefined ||
      updateData.shipping_line_seal_no !== undefined ||
      updateData.e_seal_no !== undefined)
  ) {
    const existingList = Array.isArray(lr.containers) && lr.containers.length > 0 ? lr.containers.map((c) => c.toObject ? c.toObject() : { ...c }) : [{ container_no: '', allocation_status: 'Pending', container_size: lr.truck_size || '20 ft', container_type: 'Dry', container_category: 'IMP', payload_capacity: 0, tare_weight: 0, seal_no: '' }];
    const first = { ...existingList[0] };
    if (updateData.container_no !== undefined) {
      first.container_no = String(updateData.container_no).trim().toUpperCase();
      first.allocation_status = first.container_no ? 'Allocated' : (updateData.container_allocation_status || 'Pending');
    } else if (updateData.container_allocation_status !== undefined) {
      first.allocation_status = first.container_no ? 'Allocated' : updateData.container_allocation_status;
    }
    if (updateData.container_size !== undefined) {
      first.container_size = updateData.container_size;
    }
    if (updateData.container_type !== undefined) {
      first.container_type = updateData.container_type;
    }
    if (updateData.container_category !== undefined) {
      first.container_category = updateData.container_category;
    }
    if (updateData.payload_capacity !== undefined) {
      first.payload_capacity = parseFloat(updateData.payload_capacity) || 0;
    }
    if (updateData.tare_weight !== undefined) {
      first.tare_weight = parseFloat(updateData.tare_weight) || 0;
    }
    if (updateData.shipping_line_seal_no !== undefined) {
      first.seal_no = String(updateData.shipping_line_seal_no).trim().toUpperCase();
    } else if (updateData.seal_no !== undefined) {
      first.seal_no = String(updateData.seal_no).trim().toUpperCase();
    }
    if (updateData.e_seal_no !== undefined) {
      first.e_seal_no = String(updateData.e_seal_no).trim().toUpperCase();
    }
    if (updateData.actual_weight !== undefined) {
      first.cargo_weight = parseFloat(updateData.actual_weight) || null;
    }
    if (updateData.particulars !== undefined) {
      first.packages_description = updateData.particulars;
    }
    existingList[0] = first;
    updateData.containers = existingList;
  }

  // 1. Container or Truck Size Modification Check
  const effectiveTruckSize = updateData.truck_size || lr.truck_size;
  const effectiveContainers = updateData.containers || lr.containers;

  if (updateData.containers || updateData.truck_size) {
    assertTruckCapacity(effectiveTruckSize, effectiveContainers);
    assertNoDuplicateContainersOnLR(effectiveContainers);

    const nonEmptyNumbers = [];
    for (const c of effectiveContainers) {
      const isLoose = c.container_size === 'Loose' || String(updateData.book_type || lr.book_type || '').toLowerCase().includes('loose');
      const rawNo = isLoose ? '' : (c.container_no || '').trim().toUpperCase();
      const isPending = isLoose || (!rawNo && (c.allocation_status === 'Pending' || updateData.container_allocation_status === 'Pending'));
      if (rawNo) {
        const isoResult = validateIsoContainer(rawNo);
        if (!isoResult.isValid) {
          throw new ApiError(
            400,
            `Invalid container '${c.container_no}': ${isoResult.error}`,
            ERROR_CODES.INVALID_ISO_CONTAINER
          );
        }
        c.container_no = isoResult.containerNumber;
        c.allocation_status = 'Allocated';
        nonEmptyNumbers.push(isoResult.containerNumber);
      } else if (isPending) {
        c.container_no = '';
        c.allocation_status = isLoose ? 'Allocated' : 'Pending';
      } else {
        throw new ApiError(
          400,
          'Container number is required when allocation status is Allocated. Select Pending if container number is awaited.',
          ERROR_CODES.INVALID_ISO_CONTAINER
        );
      }
    }

    // Check availability in ContainerRegister excluding this LR
    const availability = await validateContainersAvailability(nonEmptyNumbers, lr._id);

    if (!availability.isAvailable) {
      throw new ApiError(
        409,
        `Container(s) already in use: ${availability.conflictingContainers.join(', ')}`,
        ERROR_CODES.CONTAINER_ALREADY_IN_USE
      );
    }

    // Refresh register entries if containers changed
    if (updateData.containers) {
      await releaseContainersForLR(lr._id, userId, 'Container lines updated on LR');
      await registerContainersForLR({
        lrId: lr._id,
        lrNo: lr.lr_no,
        bookingId: lr.booking,
        bookingNo: lr.booking_no,
        containers: updateData.containers,
        plannedDate: updateData.planned_date || lr.planned_date,
        departureDate: updateData.departure_date !== undefined ? updateData.departure_date : lr.departure_date,
        user: userId,
      });
      lr.containers = updateData.containers;
      delete updateData.containers;
    }
  }

  // 2. Retention Recalculation if dates changed
  const dateChanged =
    (updateData.planned_date && new Date(updateData.planned_date).getTime() !== new Date(lr.planned_date).getTime()) ||
    (updateData.departure_date &&
      (!lr.departure_date || new Date(updateData.departure_date).getTime() !== new Date(lr.departure_date).getTime()));

  if (dateChanged) {
    const planned = updateData.planned_date || lr.planned_date;
    const departure = updateData.departure_date !== undefined ? updateData.departure_date : lr.departure_date;
    await recalculateRetentionForLR(lr._id, { plannedDate: planned, departureDate: departure }, userId);
  }

  // 3. Capture before-snapshot for Revision History Diff + resolve Vehicle/Office metadata
  const beforeSnap = {};
  for (const [fKey] of LR_DIFF_TRACKED_FIELDS) {
    beforeSnap[fKey] = lr[fKey];
  }
  const beforeFuelJson = JSON.stringify(lr.fuel_entries || []);
  const beforeChargesJson = JSON.stringify(lr.charges_breakdown || []);
  const beforeContainersJson = JSON.stringify((lr.containers || []).map((c) => `${c.container_no || ''}:${c.container_size || ''}`));
  const beforeSalesJson = JSON.stringify(lr.sales_billing || {});

  const { actorUser, vehicleOwnershipMeta } = await resolveLRVehicleAndOfficeMeta(
    {
      vehicle: updateData.vehicle ?? lr.vehicle,
      vehicle_number: updateData.vehicle_number ?? lr.vehicle_number,
      vehicle_type: updateData.vehicle_type ?? lr.vehicle_type,
      vehicle_ownership_snapshot: updateData.vehicle_ownership_snapshot,
      transporter_name: updateData.transporter_name ?? lr.transporter_name,
      dispatch_office: updateData.dispatch_office !== undefined ? updateData.dispatch_office : lr.dispatch_office,
      dispatch_office_name: updateData.dispatch_office_name !== undefined ? updateData.dispatch_office_name : lr.dispatch_office_name,
    },
    userId
  );

  // Direct field assignments
  const directFields = [
    'vehicle_type',
    'vehicle_ownership_snapshot',
    'vehicle_owner_company',
    'vehicle_owner_company_name',
    'dispatch_office',
    'dispatch_office_name',
    'vehicle',
    'vehicle_number',
    'truck_size',
    'transporter_name',
    'driver',
    'driver_name',
    'driver_mobile',
    'driver_licence_number',
    'driver_licence_expiry',
    'driver_pilot_name',
    'driver_pilot_mobile',
    'lr_date',
    'loading_date',
    'lr_category',
    'lr_stage',
    'planned_date',
    'departure_date',
    'delivery_date',
    'empty_start_location',
    'empty_container_pickup_location',
    'loaded_pickup_location',
    'loaded_container_drop_location',
    'from_location',
    'pickup_locations',
    'via_stops',
    'drop_locations',
    'to_location',
    'destination',
    'port',
    'pod',
    'total_distance_km',
    'factory_unit_number',
    'factory_unit_name',
    'factory_area_name',
    'factory_area_code',
    'factory_unit_address',
    'consignor',
    'consignor_id',
    'consignor_address',
    'consignor_city',
    'consignor_state',
    'consignor_gstin',
    'consignor_mobile',
    'consignee',
    'consignee_id',
    'consignee_address',
    'consignee_city',
    'consignee_state',
    'consignee_gstin',
    'consignee_mobile',
    'billing_mode',
    'billing_party',
    'billing_party_name',
    'billing_party_gstin',
    'billing_party_pan',
    'billing_party_address',
    'billing_party_state_code',
    'freight_amount',
    'truck_freight',
    'kick_off_money',
    'driver_advance',
    'fuel_expense',
    'diesel_amount',
    'diesel_ltr',
    'diesel_rate',
    'fuel_pump',
    'diesel_slip_no',
    'fuel_entries',
    'balance_freight',
    'toll_expense',
    'maintenance_expense',
    'loading_unloading_expense',
    'loading_unloading_location',
    'hire_charge',
    'expense_paid_by',
    'expense_payment_modes',
    'expense_offices',
    'expense_yards',
    'expense_yard_ids',
    'sales_billing',
    'other_expenses',
    'detention_days',
    'detention_rate_per_day',
    'detention_charge',
    'extra_charge',
    'loading_charge',
    'handling_charge',
    'washing_charge',
    'weighment_charge',
    'repair_charge',
    'kb_amount',
    'voucher_slips',
    'charges_breakdown',
    'company_account',
    'financial_year',
    'book_type',
    'operation_type',
    'commercial_doc_type',
    'commercial_doc_no',
    'commercial_doc_date',
    'shipping_line_seal_no',
    'e_seal_no',
    'entry_no',
    'lr_entry_no',
    'booking_container_line_id',
    'job_no',
    'sailing_date',
    'particulars',
    'be_invoice_no',
    'declared_value',
    'container_status',
    'container_allocation_status',
    'container_category',
    'payload_capacity',
    'tare_weight',
    'actual_weight',
    'chargeable_weight',
    'pallets_count',
    'route_plan',
    'remarks',
  ];

  const mergedUpdate = { ...vehicleOwnershipMeta, ...updateData };
  if (updateData.vehicle || updateData.vehicle_number || updateData.vehicle_ownership_snapshot) {
    mergedUpdate.vehicle_type = vehicleOwnershipMeta.vehicle_type;
    mergedUpdate.vehicle_ownership_snapshot = vehicleOwnershipMeta.vehicle_ownership_snapshot;
    mergedUpdate.vehicle_owner_company = vehicleOwnershipMeta.vehicle_owner_company;
    mergedUpdate.vehicle_owner_company_name = vehicleOwnershipMeta.vehicle_owner_company_name;
  }

  for (const field of directFields) {
    if (mergedUpdate[field] !== undefined) {
      lr[field] = mergedUpdate[field];
    }
  }

  // Re-evaluate KYC compliance cleanly after edits
  const kycEval = await evaluateLrKycCompliance({
    vehicle: lr.vehicle,
    vehicle_number: lr.vehicle_number,
    transporter_name: lr.transporter_name,
    driver: lr.driver,
    driver_name: lr.driver_name,
    driver_mobile: lr.driver_mobile,
    driver_licence_number: lr.driver_licence_number,
    driver_licence_expiry: lr.driver_licence_expiry,
  });
  if (!lr.vehicle && kycEval.vehicleId) {
    lr.vehicle = kycEval.vehicleId;
  }
  lr.kyc_incomplete = kycEval.kyc_incomplete;
  lr.kyc_missing_items = kycEval.kyc_missing_items;

  lr.updated_by = userId;
  await lr.save();

  // Compute field diff for LR Revision Badge (RE) & History
  const diffChanges = [];
  for (const [fKey, fLabel] of LR_DIFF_TRACKED_FIELDS) {
    const oldVal = beforeSnap[fKey] ?? '';
    const newVal = lr[fKey] ?? '';
    if (String(oldVal) !== String(newVal)) {
      diffChanges.push({ field: fKey, label: fLabel, old_value: oldVal, new_value: newVal });
    }
  }
  if (JSON.stringify(lr.fuel_entries || []) !== beforeFuelJson) {
    diffChanges.push({ field: 'fuel_entries', label: 'Fuel Pump Entries', old_value: 'Updated', new_value: `${(lr.fuel_entries || []).length} slip(s) / ₹${lr.diesel_amount || 0}` });
  }
  if (JSON.stringify(lr.charges_breakdown || []) !== beforeChargesJson) {
    diffChanges.push({ field: 'charges_breakdown', label: 'Additional Charges Table', old_value: 'Updated', new_value: `${(lr.charges_breakdown || []).length} row(s)` });
  }
  if (JSON.stringify((lr.containers || []).map((c) => `${c.container_no || ''}:${c.container_size || ''}`)) !== beforeContainersJson) {
    diffChanges.push({ field: 'containers', label: 'Container Details', old_value: 'Modified', new_value: (lr.containers || []).map((c) => c.container_no || c.container_size).join(', ') });
  }
  if (JSON.stringify(lr.sales_billing || {}) !== beforeSalesJson) {
    diffChanges.push({ field: 'sales_billing', label: 'Customer Sales Rate / Billing', old_value: 'Modified', new_value: `₹${lr.sales_billing?.total_sales_billable || 0}` });
  }

  if (diffChanges.length > 0) {
    const nextRev = (Number(lr.revision_count) || 0) + 1;
    lr.revision_count = nextRev;
    lr.is_revised = true;
    lr.revision_history.push({
      revision_no: nextRev,
      edited_by: userId || null,
      edited_by_name: actorUser?.name || 'User',
      edited_by_role: actorUser?.role || userRole || 'EMPLOYEE',
      edited_at: new Date(),
      reason: String(updateData.revision_reason || 'LR Amended').trim(),
      changes: diffChanges,
    });
    await lr.save();

    await logAuditEvent({
      user: actorUser || { _id: userId, role: userRole },
      entity: 'LR',
      entity_id: lr._id,
      action: 'UPDATE',
      details: `LR #${lr.lr_no} Revised (RE-${nextRev}): ${diffChanges.map((d) => d.label).join(', ')}`,
    });
  }

  // 4. Synchronize Booking container counter & Office Cashbook / Yard PD ledgers
  await syncBookingContainerAssignments(lr.booking);
  await syncLRFinancialLedgers(lr, actorUser).catch((e) =>
    console.warn('Ledger sync warning on updateLR:', e.message)
  );

  return await LR.findById(lr._id)
    .populate('booking')
    .populate('vehicle')
    .populate('driver')
    .populate('updated_by', 'name email role');
};

/**
 * Update LR Lifecycle Status
 * Rule (SRS Section 4.6 & 8):
 * - Validates allowed status transitions via VALID_LR_TRANSITIONS matrix
 * - In Transit status enforces departure_date
 * - Delivered records delivery_date
 * - Closed sets is_locked = true
 * - Cancelled releases containers from ContainerRegister immediately
 *
 * @param {string|mongoose.Types.ObjectId} lrId
 * @param {string} nextStatus
 * @param {object} statusPayload { departure_date, delivery_date, cancellation_reason, notes }
 * @param {string} userRole
 * @param {string|mongoose.Types.ObjectId} userId
 * @returns {Promise<object>}
 */
export const updateLRStatus = async (lrId, nextStatus, statusPayload = {}, userRole, userId) => {
  const lr = await LR.findById(lrId);
  if (!lr) {
    throw new ApiError(404, 'LR not found.', ERROR_CODES.LR_NOT_FOUND);
  }

  if (lr.is_locked && userRole !== ROLES.ADMIN) {
    throw new ApiError(
      403,
      'LR is locked. Only Admin can update status of a locked LR.',
      ERROR_CODES.LR_CLOSED_LOCKED
    );
  }

  if (lr.status === nextStatus) {
    return lr;
  }

  // Validate state transition matrix
  if (!isValidLRTransition(lr.status, nextStatus)) {
    throw new ApiError(
      400,
      `Invalid status transition from '${lr.status}' to '${nextStatus}'.`,
      ERROR_CODES.INVALID_LR_STATUS_TRANSITION
    );
  }

  // In Transit transition check: departure_date mandatory
  if (nextStatus === LR_STATUS.IN_TRANSIT) {
    const depDate = statusPayload.departure_date || lr.departure_date;
    if (!depDate) {
      throw new ApiError(
        400,
        'Departure date is mandatory before changing status to In Transit.',
        ERROR_CODES.DEPARTURE_DATE_REQUIRED
      );
    }
    lr.departure_date = depDate;
    // Update effective date in active ContainerRegister
    await recalculateRetentionForLR(lr._id, { plannedDate: lr.planned_date, departureDate: depDate }, userId);
  }

  // Delivered transition check
  if (nextStatus === LR_STATUS.DELIVERED) {
    lr.delivery_date = statusPayload.delivery_date || lr.delivery_date || new Date();
  }

  // Closed transition: auto-locks LR
  if (nextStatus === LR_STATUS.CLOSED) {
    lr.is_locked = true;
  }

  // Cancelled transition: release containers immediately
  if (nextStatus === LR_STATUS.CANCELLED) {
    if (!statusPayload.cancellation_reason || statusPayload.cancellation_reason.trim().length < 5) {
      throw new ApiError(
        400,
        'Cancellation reason is mandatory (minimum 5 characters).',
        ERROR_CODES.VALIDATION_ERROR
      );
    }
    lr.cancellation_reason = statusPayload.cancellation_reason;
    lr.cancelled_by = userId;
    lr.is_locked = true;

    // Release containers immediately from ContainerRegister
    await releaseContainersForLR(lr._id, userId, statusPayload.cancellation_reason);
  }

  // Record status history
  lr.status = nextStatus;
  lr.status_history.push({
    status: nextStatus,
    changed_at: new Date(),
    changed_by: userId,
    notes: statusPayload.notes || '',
  });

  lr.updated_by = userId;
  await lr.save();

  // Sync booking assignment counters & status + Financial Ledgers (Cancelled LR releases Office Cash/Yard PD debits)
  await syncBookingContainerAssignments(lr.booking);
  await syncLRFinancialLedgers(lr).catch((e) =>
    console.warn('Ledger sync warning on updateLRStatus:', e.message)
  );

  return await LR.findById(lr._id)
    .populate('booking')
    .populate('vehicle')
    .populate('driver');
};

/**
 * Upload Proof of Delivery (POD) for an LR
 *
 * @param {string|mongoose.Types.ObjectId} lrId
 * @param {string} podUrl
 * @param {string} podRemarks
 * @param {string|mongoose.Types.ObjectId} userId
 * @returns {Promise<object>}
 */
export const uploadPOD = async (lrId, podUrl, podRemarks = '', userId) => {
  const lr = await LR.findById(lrId);
  if (!lr) {
    throw new ApiError(404, 'LR not found.', ERROR_CODES.LR_NOT_FOUND);
  }

  if (lr.status === LR_STATUS.CANCELLED) {
    throw new ApiError(400, 'Cannot upload POD for a cancelled LR.', ERROR_CODES.LR_CLOSED_LOCKED);
  }

  lr.pod_url = podUrl;
  lr.pod_uploaded_at = new Date();
  lr.pod_uploaded_by = userId;
  if (podRemarks) {
    lr.remarks = (lr.remarks ? `${lr.remarks} | POD: ` : 'POD: ') + podRemarks;
  }

  lr.updated_by = userId;
  await lr.save();

  return await LR.findById(lr._id).populate('pod_uploaded_by', 'name email');
};

/**
 * Admin Unlock LR
 *
 * @param {string|mongoose.Types.ObjectId} lrId
 * @param {string|mongoose.Types.ObjectId} userId
 * @param {string} reason
 * @returns {Promise<object>}
 */
export const adminUnlockLR = async (lrId, userId, reason = 'Admin corrections') => {
  const lr = await LR.findById(lrId);
  if (!lr) {
    throw new ApiError(404, 'LR not found.', ERROR_CODES.LR_NOT_FOUND);
  }

  lr.is_locked = false;
  lr.status_history.push({
    status: lr.status,
    changed_at: new Date(),
    changed_by: userId,
    notes: `Unlocked by Admin: ${reason}`,
  });

  lr.updated_by = userId;
  await lr.save();

  return lr;
};

/**
 * Admin Lock LR
 *
 * @param {string|mongoose.Types.ObjectId} lrId
 * @param {string|mongoose.Types.ObjectId} userId
 * @returns {Promise<object>}
 */
export const adminLockLR = async (lrId, userId) => {
  const lr = await LR.findById(lrId);
  if (!lr) {
    throw new ApiError(404, 'LR not found.', ERROR_CODES.LR_NOT_FOUND);
  }

  lr.is_locked = true;
  lr.updated_by = userId;
  await lr.save();

  return lr;
};

/**
 * Get LR by ID
 *
 * @param {string|mongoose.Types.ObjectId} lrId
 * @returns {Promise<object>}
 */
export const getLRById = async (lrId) => {
  const lr = await LR.findById(lrId)
    .populate('company')
    .populate('booking')
    .populate('customer')
    .populate('shipping_line')
    .populate('vehicle')
    .populate('driver')
    .populate('created_by', 'name email role')
    .populate('updated_by', 'name email role')
    .populate('cancelled_by', 'name email role')
    .populate('pod_uploaded_by', 'name email');

  if (!lr) {
    throw new ApiError(404, 'LR not found.', ERROR_CODES.LR_NOT_FOUND);
  }

  return lr;
};

/**
 * Get LRs with filtering, text search, and pagination
 *
 * @param {object} filters
 * @param {object} pagination
 * @returns {Promise<{ lrs: Array, total: number, page: number, totalPages: number }>}
 */
export const getLRs = async (filters = {}, pagination = {}) => {
  const page = Math.max(1, parseInt(pagination.page, 10) || 1);
  const limit = Math.max(1, Math.min(100, parseInt(pagination.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const query = {};

  if (filters.company && mongoose.Types.ObjectId.isValid(filters.company)) {
    query.company = new mongoose.Types.ObjectId(filters.company);
  }

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.financial_year && filters.financial_year !== 'ALL') {
    query.financial_year = String(filters.financial_year).trim();
  }

  if (filters.operation_type && filters.operation_type !== 'ALL') {
    query.operation_type = filters.operation_type;
  }

  if (filters.allocation_status && filters.allocation_status !== 'ALL') {
    query.container_allocation_status = filters.allocation_status;
  }

  if (filters.container_category && filters.container_category !== 'ALL') {
    query.container_category = filters.container_category;
  }

  if (filters.lr_category && filters.lr_category !== 'ALL') {
    query.lr_category = filters.lr_category;
  }

  if (filters.booking) {
    query.booking = filters.booking;
  }

  if (filters.customer) {
    query.customer = filters.customer;
  }

  if (filters.vehicle_type) {
    query.vehicle_type = filters.vehicle_type;
  }

  if (filters.vehicle_number) {
    query.vehicle_number = safeRegex(filters.vehicle_number);
  }

  if (filters.from_date || filters.to_date) {
    query.lr_date = {};
    if (filters.from_date) {
      query.lr_date.$gte = new Date(filters.from_date);
    }
    if (filters.to_date) {
      query.lr_date.$lte = new Date(filters.to_date);
    }
  }

  if (filters.search && filters.search.trim()) {
    const searchRegex = safeRegex(filters.search);
    query.$or = [
      { lr_no: searchRegex },
      { lr_entry_no: searchRegex },
      { entry_no: searchRegex },
      { booking_no: searchRegex },
      { job_no: searchRegex },
      { vehicle_number: searchRegex },
      { driver_name: searchRegex },
      { e_seal_no: searchRegex },
      { 'containers.container_no': searchRegex },
      { 'pickup_locations.location': searchRegex },
      { 'drop_locations.location': searchRegex },
    ];
  }

  const sortField = filters.sortBy || 'createdAt';
  const sortOrder = filters.sortOrder === 'asc' ? 1 : -1;

  const [lrs, total] = await Promise.all([
    LR.find(query)
      .populate('customer', 'name code')
      .populate('shipping_line', 'name code')
      .sort({ [sortField]: sortOrder })
      .skip(skip)
      .limit(limit),
    LR.countDocuments(query),
  ]);

  return {
    lrs,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
};

/**
 * Get LR Dashboard Stats & Financial Overview
 *
 * @returns {Promise<object>}
 */
export const getLRStats = async (companyId = null) => {
  const matchFilter = {};
  if (companyId && mongoose.Types.ObjectId.isValid(companyId)) {
    matchFilter.company = new mongoose.Types.ObjectId(companyId);
  }

  const pipeline = [];
  if (Object.keys(matchFilter).length > 0) {
    pipeline.push({ $match: matchFilter });
  }
  pipeline.push({
    $group: {
      _id: '$status',
      count: { $sum: 1 },
      totalFreight: { $sum: '$freight_amount' },
      totalExpenses: { $sum: '$total_expense' },
      totalProfit: { $sum: '$profit' },
    },
  });

  const stats = await LR.aggregate(pipeline);

  const summary = {
    total: 0,
    created: 0,
    loaded: 0,
    in_transit: 0,
    delivered: 0,
    closed: 0,
    cancelled: 0,
    financials: {
      totalRevenue: 0,
      totalExpenses: 0,
      netProfit: 0,
    },
  };

  for (const item of stats) {
    summary.total += item.count;
    if (item._id === LR_STATUS.CREATED) summary.created = item.count;
    else if (item._id === LR_STATUS.LOADED) summary.loaded = item.count;
    else if (item._id === LR_STATUS.IN_TRANSIT) summary.in_transit = item.count;
    else if (item._id === LR_STATUS.DELIVERED) summary.delivered = item.count;
    else if (item._id === LR_STATUS.CLOSED) summary.closed = item.count;
    else if (item._id === LR_STATUS.CANCELLED) summary.cancelled = item.count;

    // Only non-cancelled LRs contribute to financial summary
    if (item._id !== LR_STATUS.CANCELLED) {
      summary.financials.totalRevenue += item.totalFreight;
      summary.financials.totalExpenses += item.totalExpenses;
      summary.financials.netProfit += item.totalProfit;
    }
  }

  summary.financials.totalRevenue = Math.round(summary.financials.totalRevenue * 100) / 100;
  summary.financials.totalExpenses = Math.round(summary.financials.totalExpenses * 100) / 100;
  summary.financials.netProfit = Math.round(summary.financials.netProfit * 100) / 100;

  return summary;
};

export default {
  createLR,
  updateLR,
  updateLRStatus,
  uploadPOD,
  adminUnlockLR,
  adminLockLR,
  getLRById,
  getLRs,
  getLRStats,
};
