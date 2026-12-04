import mongoose from 'mongoose';
import { Booking } from '../models/Booking.model.js';
import { LR } from '../models/LR.model.js';
import { Setting } from '../models/Setting.model.js';
import { ShippingLineMaster } from '../models/ShippingLineMaster.model.js';
import { CustomerMaster } from '../models/CustomerMaster.model.js';
import {
  BOOKING_STATUS,
  LR_STATUS,
  CONTAINER_SIZES,
  VALID_BOOKING_TRANSITIONS,
  VEHICLE_TYPES,
} from '../constants/statuses.js';
import { ROLES } from '../constants/roles.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { ApiError } from '../utils/customError.js';
import {
  getNextBookingNumber,
  getNextLRNumber,
  getNextEntryNumber,
  getDefaultFinYearString,
  isAutoSequenceInput,
  saveWithAutoSequenceRetry,
} from './numberSequence.service.js';
import { registerContainersForLR } from './containerRegister.service.js';
import { validateIsoContainer } from '../utils/isoContainerValidator.js';
import { normalizeMovementFields } from '../utils/routeMovementSync.js';

/**
 * Check for duplicate Shipping Line Booking Reference Number
 * Rule (SRS Section 3.4 Rule 2): Checked per shipping line.
 * Mode is governed by System Settings: BLOCK or WARN.
 *
 * @param {string|mongoose.Types.ObjectId} shippingLineId
 * @param {string} refNo
 * @param {string|mongoose.Types.ObjectId|null} excludeBookingId
 * @returns {Promise<{ isDuplicate: boolean, existingBooking: object|null, action: string }>}
 */
export const checkDuplicateShippingLineRef = async (
  shippingLineId,
  refNo,
  excludeBookingId = null,
  companyId = null
) => {
  if (!shippingLineId || !refNo || !mongoose.Types.ObjectId.isValid(String(shippingLineId))) {
    return { isDuplicate: false, existingBooking: null, action: 'NONE' };
  }

  const settings = await Setting.getSettings();
  const duplicateMode = settings.duplicate_ref_mode || 'BLOCK';

  const filter = {
    shipping_line: shippingLineId,
    shipping_line_booking_ref_no: refNo.trim().toUpperCase(),
    status: { $ne: BOOKING_STATUS.CANCELLED },
  };

  if (companyId && mongoose.Types.ObjectId.isValid(companyId)) {
    filter.company = new mongoose.Types.ObjectId(companyId);
  }

  if (excludeBookingId) {
    filter._id = { $ne: excludeBookingId };
  }

  const existingBooking = await Booking.findOne(filter).select('_id booking_no shipping_line_booking_ref_no status').lean();

  return {
    isDuplicate: Boolean(existingBooking),
    existingBooking: existingBooking || null,
    action: duplicateMode,
  };
};

/**
 * Create a new Booking
 * Rule (SRS 3.1 & 3.4): Auto-generates BK-YYYY-XXXXX, validates duplicate ref, creates Draft or Confirmed.
 *
 * @param {object} bookingData
 * @param {string|mongoose.Types.ObjectId} userId
 * @returns {Promise<{ booking: object, warning?: string }>}
 */
export const createBooking = async (bookingData, userId) => {
  // 0. Allow custom/Other manual Shipping Line or Customer names cleanly by resolving or creating Master record
  if (bookingData.shipping_line && !mongoose.Types.ObjectId.isValid(String(bookingData.shipping_line))) {
    const manualLineName = String(bookingData.shipping_line).trim();
    if (manualLineName) {
      let lineDoc = await ShippingLineMaster.findOne({
        name: new RegExp(`^${manualLineName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
      });
      if (!lineDoc) {
        const cleanCode = manualLineName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'SL';
        lineDoc = await ShippingLineMaster.create({
          name: manualLineName,
          code: `${cleanCode}-${Date.now().toString().slice(-3)}`,
          isActive: true,
        });
      }
      bookingData.shipping_line = lineDoc._id.toString();
      if (!bookingData.shipping_line_name) bookingData.shipping_line_name = lineDoc.name;
    }
  }

  if (bookingData.customer && !mongoose.Types.ObjectId.isValid(String(bookingData.customer)) && bookingData.company) {
    const manualCustName = String(bookingData.customer).trim();
    if (manualCustName) {
      let custDoc = await CustomerMaster.findOne({
        company: bookingData.company,
        name: new RegExp(`^${manualCustName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
      });
      if (!custDoc) {
        custDoc = await CustomerMaster.create({
          company: bookingData.company,
          name: manualCustName,
          code: `${manualCustName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'C'}${Date.now().toString().slice(-3)}`,
          isActive: true,
        });
      }
      bookingData.customer = custDoc._id.toString();
      if (!bookingData.customer_name) bookingData.customer_name = custDoc.name;
    }
  }

  // 1. Check duplicate shipping line reference number (company-isolated)
  const duplicateCheck = await checkDuplicateShippingLineRef(
    bookingData.shipping_line,
    bookingData.shipping_line_booking_ref_no,
    null,
    bookingData.company
  );

  let warning = null;
  if (duplicateCheck.isDuplicate) {
    if (duplicateCheck.action === 'BLOCK') {
      throw new ApiError(
        400,
        `Duplicate shipping line booking reference number '${bookingData.shipping_line_booking_ref_no}' already exists on booking ${duplicateCheck.existingBooking.booking_no}.`,
        ERROR_CODES.DUPLICATE_BOOKING_REF
      );
    } else {
      warning = `Warning: Reference number '${bookingData.shipping_line_booking_ref_no}' already exists on booking ${duplicateCheck.existingBooking.booking_no}.`;
    }
  }

  // Validate container number format (4 alphabets + 7 digits) if provided on booking creation
  if (bookingData.container_no && String(bookingData.container_no).trim()) {
    const cCheck = validateIsoContainer(bookingData.container_no);
    if (!cCheck.isValid) {
      throw new ApiError(
        400,
        `Invalid container '${bookingData.container_no}': ${cCheck.error}`,
        ERROR_CODES.INVALID_ISO_CONTAINER
      );
    }
    bookingData.container_no = cCheck.containerNumber;
  }

  // 2. Ensure container_lines array exists
  let container_lines = bookingData.container_lines;
  if (!Array.isArray(container_lines) || container_lines.length === 0) {
    container_lines = [
      {
        container_size: bookingData.container_size || '20 ft',
        container_type: bookingData.container_type || 'Dry',
        quantity: 1,
      },
    ];
  }

  // 3. Determine status and locking
  const requestedStatus = bookingData.status || BOOKING_STATUS.DRAFT;
  const is_locked = requestedStatus === BOOKING_STATUS.CONFIRMED;

  // 4. Generate atomic per-company Entry No if auto/blank (replaces race-prone countDocuments)
  const loadingRefDate = bookingData.loading_date ? new Date(bookingData.loading_date) : new Date();
  const finYear = bookingData.financial_year?.trim() || getDefaultFinYearString(loadingRefDate);
  const entry_no = isAutoSequenceInput(bookingData.entry_no)
    ? await getNextEntryNumber(bookingData.company, finYear)
    : bookingData.entry_no.trim().toUpperCase();

  // 5. Construct booking payload & save with atomic per-company Booking Number (+ collision retry guard)
  const normalizedRoute = normalizeMovementFields(bookingData);
  const isAutoBookingNo = isAutoSequenceInput(bookingData.booking_no);

  let savedBooking;
  if (isAutoBookingNo) {
    savedBooking = await saveWithAutoSequenceRetry({
      uniqueField: 'booking_no',
      generateNextFn: () => getNextBookingNumber(bookingData.company),
      buildDocument: (generatedBookingNo) =>
        new Booking({
          ...bookingData,
          ...normalizedRoute,
          booking_no: generatedBookingNo,
          entry_no,
          container_lines,
          mail_received_datetime: bookingData.mail_received_datetime || loadingRefDate,
          cutoff_datetime: bookingData.cutoff_datetime || new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
          shipping_line_booking_ref_no:
            bookingData.shipping_line_booking_ref_no?.trim()?.toUpperCase() ||
            `REF-${generatedBookingNo}`,
          status: requestedStatus,
          is_locked,
          created_by: userId,
          updated_by: userId,
        }),
    });
  } else {
    const manualBookingNo = bookingData.booking_no.trim().toUpperCase();
    const newBooking = new Booking({
      ...bookingData,
      ...normalizedRoute,
      booking_no: manualBookingNo,
      entry_no,
      container_lines,
      mail_received_datetime: bookingData.mail_received_datetime || loadingRefDate,
      cutoff_datetime: bookingData.cutoff_datetime || new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      shipping_line_booking_ref_no:
        bookingData.shipping_line_booking_ref_no?.trim()?.toUpperCase() ||
        `REF-${manualBookingNo}`,
      status: requestedStatus,
      is_locked,
      created_by: userId,
      updated_by: userId,
    });
    savedBooking = await newBooking.save();
  }

  // If initial LR/trip details provided, automatically create the linked LR document
  if (bookingData.lr_no || bookingData.vehicle_number || bookingData.container_no) {
    try {
      const containerNo = bookingData.container_no?.trim()?.toUpperCase() || '';
      const initAllocStatus = containerNo ? 'Allocated' : 'Pending';
      const containerSize = bookingData.container_size || '20 ft';
      const containerType = bookingData.container_type || 'Dry';
      const containerCategory = bookingData.container_category || 'IMP';
      const payloadCap = Number(bookingData.payload_capacity) || 0;
      const tareWt = Number(bookingData.tare_weight) || 0;

      const buildInitialLRDoc = (resolvedLrNo) =>
        new LR({
          lr_no: resolvedLrNo,
          lr_date: bookingData.lr_date ? new Date(bookingData.lr_date) : new Date(),
          loading_date: bookingData.loading_date ? new Date(bookingData.loading_date) : null,
          lr_category: bookingData.lr_category || 'Standard',
          financial_year: savedBooking.financial_year || bookingData.financial_year || '',
          book_type: savedBooking.book_type || bookingData.book_type || 'Container Export',
          operation_type: savedBooking.operation_type || bookingData.operation_type || 'Export',
          commercial_doc_type: savedBooking.commercial_doc_type || 'SB',
          commercial_doc_no: savedBooking.commercial_doc_no || savedBooking.be_invoice_no || '',
          commercial_doc_date: savedBooking.commercial_doc_date || null,
          shipping_line_seal_no: savedBooking.shipping_line_seal_no || bookingData.seal_no || '',
          e_seal_no: bookingData.e_seal_no?.trim()?.toUpperCase() || '',
          entry_no: savedBooking.entry_no || bookingData.entry_no || '',
          company: savedBooking.company || bookingData.company,
          booking: savedBooking._id,
          booking_no: savedBooking.booking_no,
          customer: savedBooking.customer,
          customer_name: bookingData.customer_name || 'Customer',
          shipping_line: savedBooking.shipping_line,
          shipping_line_name: bookingData.shipping_line_name || 'Shipping Line',
          consignor: bookingData.consignor?.trim() || savedBooking.consignor?.trim() || bookingData.customer_name || 'Shipper',
          consignee: bookingData.consignee?.trim() || savedBooking.consignee?.trim() || bookingData.customer_name || 'Consignee',

          vehicle_type: VEHICLE_TYPES.OWN,
          vehicle: bookingData.vehicle || null,
          vehicle_number: bookingData.vehicle_number?.trim()?.toUpperCase() || 'UNASSIGNED',
          truck_size: bookingData.truck_size || containerSize || '20 ft',
          transporter_name: bookingData.transporter_name || '',

          driver: bookingData.driver || null,
          driver_name: bookingData.driver_name?.trim() || 'Driver',
          driver_mobile: bookingData.driver_mobile?.trim() || '0000000000',
          driver_licence_number: bookingData.driver_license?.trim() || 'DL-PENDING',
          driver_licence_expiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),

          containers: [
            {
              container_no: containerNo,
              allocation_status: initAllocStatus,
              container_size: containerSize,
              container_type: containerType,
              container_category: containerCategory,
              payload_capacity: payloadCap,
              tare_weight: tareWt,
              seal_no: bookingData.shipping_line_seal_no?.trim()?.toUpperCase() || bookingData.seal_no?.trim() || '',
              cargo_weight: parseFloat(bookingData.actual_weight) || null,
              packages_description: bookingData.particulars || bookingData.commodity || '',
            },
          ],
          planned_date: bookingData.loading_date ? new Date(bookingData.loading_date) : new Date(),
          ...normalizedRoute,

          freight_amount: parseFloat(bookingData.truck_freight) || 0,
          truck_freight: parseFloat(bookingData.truck_freight) || 0,
          driver_advance: parseFloat(bookingData.driver_advance) || 0,
          fuel_expense: parseFloat(bookingData.diesel_amount) || 0,
          diesel_amount: parseFloat(bookingData.diesel_amount) || 0,
          diesel_ltr: parseFloat(bookingData.diesel_ltr) || 0,
          diesel_rate: parseFloat(bookingData.diesel_rate) || 0,
          fuel_pump: bookingData.fuel_pump || '',
          diesel_slip_no: bookingData.diesel_slip_no || '',
          balance_freight: parseFloat(bookingData.balance_freight) || 0,

          detention_charge: parseFloat(bookingData.detention_charge) || 0,
          extra_charge: parseFloat(bookingData.extra_charge) || 0,
          loading_charge: parseFloat(bookingData.loading_charge) || 0,
          handling_charge: parseFloat(bookingData.handling_charge) || 0,
          washing_charge: parseFloat(bookingData.washing_charge) || 0,
          weighment_charge: parseFloat(bookingData.weighment_charge) || 0,
          repair_charge: parseFloat(bookingData.repair_charge) || 0,
          kb_amount: parseFloat(bookingData.kb_amount) || 0,

          voucher_slips: bookingData.voucher_slips || {},
          charges_breakdown: bookingData.charges_breakdown || [],
          billing_party_name: bookingData.billing_party_name || '',
          company_account: bookingData.company_account || '',

          status: 'Created',
          created_by: userId,
        });

      const initialLR = isAutoSequenceInput(bookingData.lr_no)
        ? await saveWithAutoSequenceRetry({
            uniqueField: 'lr_no',
            generateNextFn: () => getNextLRNumber(savedBooking.company || bookingData.company),
            buildDocument: buildInitialLRDoc,
          })
        : await buildInitialLRDoc(bookingData.lr_no.trim().toUpperCase()).save();
      await syncBookingContainerAssignments(savedBooking._id);

      if (bookingData.container_no?.trim()) {
        try {
          await registerContainersForLR({
            lrId: initialLR._id,
            lrNo: initialLR.lr_no,
            bookingId: savedBooking._id,
            bookingNo: savedBooking.booking_no,
            containers: [bookingData.container_no.trim().toUpperCase()],
            plannedDate: initialLR.planned_date,
            departureDate: initialLR.departure_date,
            user: userId,
          });
        } catch (regErr) {
          console.warn('Could not register container for initial LR:', regErr.message);
        }
      }
    } catch (lrErr) {
      console.warn('Could not auto-create initial LR for booking:', lrErr.message);
    }
  }

  // Populate references for client response
  const populatedBooking = await Booking.findById(savedBooking._id)
    .populate('customer', 'name code contact_person phone email')
    .populate('shipping_line', 'name code')
    .populate('created_by', 'name email role');

  return {
    booking: populatedBooking,
    ...(warning && { warning }),
  };
};

/**
 * Confirm a Booking
 * Rule (SRS Section 3.1 Step 2 & 3.4 Rule 4):
 * Status transitions from Draft -> Confirmed.
 * Locks all fields except Remarks.
 *
 * @param {string|mongoose.Types.ObjectId} bookingId
 * @param {string|mongoose.Types.ObjectId} userId
 * @returns {Promise<object>} Confirmed Booking
 */
export const confirmBooking = async (bookingId, userId) => {
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new ApiError(404, 'Booking not found.', ERROR_CODES.BOOKING_NOT_FOUND);
  }

  if (booking.status === BOOKING_STATUS.CANCELLED) {
    throw new ApiError(400, 'Cannot confirm a cancelled booking.', ERROR_CODES.INVALID_BOOKING_STATUS_TRANSITION);
  }

  if (booking.status !== BOOKING_STATUS.DRAFT) {
    throw new ApiError(
      400,
      `Only Draft bookings can be confirmed. Current status is '${booking.status}'.`,
      ERROR_CODES.INVALID_BOOKING_STATUS_TRANSITION
    );
  }

  booking.status = BOOKING_STATUS.CONFIRMED;
  booking.is_locked = true;
  booking.updated_by = userId;

  await booking.save();

  return await Booking.findById(booking._id)
    .populate('customer', 'name code contact_person phone email')
    .populate('shipping_line', 'name code')
    .populate('updated_by', 'name email role');
};

/**
 * Update a Booking with field-lock protection and container quantity reduction validation
 * Rule (SRS Section 3.2 & Section 3.4 Rule 4 & 5):
 * - If locked and not Admin: only remarks can be modified.
 * - Admin can edit locked booking fields.
 * - Container lines: new quantity cannot be less than already assigned containers on active LRs.
 *
 * @param {string|mongoose.Types.ObjectId} bookingId
 * @param {object} updateData
 * @param {string} userRole
 * @param {string|mongoose.Types.ObjectId} userId
 * @returns {Promise<{ booking: object, warning?: string }>}
 */
export const updateBooking = async (bookingId, updateData, userRole, userId) => {
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new ApiError(404, 'Booking not found.', ERROR_CODES.BOOKING_NOT_FOUND);
  }

  if (booking.status === BOOKING_STATUS.CANCELLED) {
    throw new ApiError(400, 'Cancelled bookings cannot be modified.', ERROR_CODES.BOOKING_LOCKED);
  }

  const isAdmin = userRole === ROLES.ADMIN;

  // 1. Field locking check (SRS Section 3.2)
  if (booking.is_locked && !isAdmin) {
    // Only block if fields OTHER THAN remarks are ACTUALLY CHANGING
    const attemptedFields = Object.keys(updateData).filter((field) => {
      if (field === 'remarks' || field === '_id' || field === 'id' || field === 'updated_by' || field === 'company') {
        return false;
      }
      if (updateData[field] === undefined) return false;
      const currentVal = booking[field];
      const newVal = updateData[field];
      if (currentVal instanceof Date || newVal instanceof Date) {
        return new Date(currentVal).getTime() !== new Date(newVal).getTime();
      }
      if (typeof currentVal === 'object' && currentVal !== null) {
        return JSON.stringify(currentVal) !== JSON.stringify(newVal);
      }
      return String(currentVal ?? '') !== String(newVal ?? '');
    });

    if (attemptedFields.length > 0) {
      throw new ApiError(
        403,
        `Booking is locked upon confirmation. Only remarks can be edited. Admin privilege required to modify: ${attemptedFields.join(', ')}.`,
        ERROR_CODES.BOOKING_LOCKED
      );
    }
  }

  // 2. Duplicate reference check if shipping line or ref no is updated
  let warning = null;
  const newShippingLine = updateData.shipping_line || booking.shipping_line;
  const newRefNo = updateData.shipping_line_booking_ref_no || booking.shipping_line_booking_ref_no;

  if (
    (updateData.shipping_line && String(updateData.shipping_line) !== String(booking.shipping_line)) ||
    (updateData.shipping_line_booking_ref_no &&
      updateData.shipping_line_booking_ref_no.trim().toUpperCase() !== booking.shipping_line_booking_ref_no)
  ) {
    const duplicateCheck = await checkDuplicateShippingLineRef(newShippingLine, newRefNo, booking._id);
    if (duplicateCheck.isDuplicate) {
      if (duplicateCheck.action === 'BLOCK') {
        throw new ApiError(
          400,
          `Duplicate shipping line booking reference number '${newRefNo}' already exists on booking ${duplicateCheck.existingBooking.booking_no}.`,
          ERROR_CODES.DUPLICATE_BOOKING_REF
        );
      } else {
        warning = `Warning: Reference number '${newRefNo}' already exists on booking ${duplicateCheck.existingBooking.booking_no}.`;
      }
    }
  }

  // 3. Container quantity reduction rule (SRS Section 3.4 Rule 5)
  if (Array.isArray(updateData.container_lines)) {
    // Count active assigned containers on LRs for this booking
    const activeLRs = await LR.find({
      booking: booking._id,
      status: { $ne: LR_STATUS.CANCELLED },
    }).select('containers').lean();

    const assignedCountBySize = {
      [CONTAINER_SIZES.SIZE_20]: 0,
      [CONTAINER_SIZES.SIZE_40]: 0,
    };

    for (const lr of activeLRs) {
      if (Array.isArray(lr.containers)) {
        for (const c of lr.containers) {
          if (assignedCountBySize[c.container_size] !== undefined) {
            assignedCountBySize[c.container_size] += 1;
          }
        }
      }
    }

    // Calculate new total quantity per size in the requested container_lines
    const newQtyBySize = {
      [CONTAINER_SIZES.SIZE_20]: 0,
      [CONTAINER_SIZES.SIZE_40]: 0,
    };

    for (const line of updateData.container_lines) {
      if (newQtyBySize[line.container_size] !== undefined) {
        newQtyBySize[line.container_size] += Number(line.quantity) || 0;
      }
    }

    // Verify each size does not violate assigned count
    for (const size of Object.values(CONTAINER_SIZES)) {
      const assigned = assignedCountBySize[size] || 0;
      const requested = newQtyBySize[size] || 0;
      if (requested < assigned) {
        throw new ApiError(
          400,
          `Cannot reduce ${size} container quantity to ${requested}. There are already ${assigned} ${size} containers assigned to active LRs.`,
          ERROR_CODES.CONTAINER_QUANTITY_REDUCTION_BLOCKED
        );
      }
    }

    // Preserve existing assigned_quantity mapping into new container lines
    let remainingAssigned20 = assignedCountBySize[CONTAINER_SIZES.SIZE_20] || 0;
    let remainingAssigned40 = assignedCountBySize[CONTAINER_SIZES.SIZE_40] || 0;

    const mergedLines = updateData.container_lines.map((line) => {
      const size = line.container_size;
      const qty = Number(line.quantity) || 0;
      let assignedForLine = 0;

      if (size === CONTAINER_SIZES.SIZE_20) {
        assignedForLine = Math.min(qty, remainingAssigned20);
        remainingAssigned20 -= assignedForLine;
      } else if (size === CONTAINER_SIZES.SIZE_40) {
        assignedForLine = Math.min(qty, remainingAssigned40);
        remainingAssigned40 -= assignedForLine;
      }

      return {
        container_size: line.container_size,
        quantity: qty,
        container_type: line.container_type || 'Dry',
        container_category: line.container_category || 'IMP',
        payload_capacity: Number(line.payload_capacity) || 0,
        tare_weight: Number(line.tare_weight) || 0,
        assigned_quantity: assignedForLine,
      };
    });

    booking.container_lines = mergedLines;
    delete updateData.container_lines;
  }

  // Validate container number format (4 alphabets + 7 digits) if provided on update
  if (updateData.container_no !== undefined && String(updateData.container_no).trim() !== '') {
    const cCheck = validateIsoContainer(updateData.container_no);
    if (!cCheck.isValid) {
      throw new ApiError(
        400,
        `Invalid container '${updateData.container_no}': ${cCheck.error}`,
        ERROR_CODES.INVALID_ISO_CONTAINER
      );
    }
    updateData.container_no = cCheck.containerNumber;
  }

  // 4. Apply rest of editable fields
  const allowedDirectFields = [
    'booking_date',
    'booking_validation_date',
    'mail_received_datetime',
    'shipping_line',
    'shipping_line_booking_ref_no',
    'mail_attachment_url',
    'customer',
    'consignor',
    'consignee',
    'commodity',
    'estimated_weight_per_container',
    'pickup_location',
    'loading_location',
    'destination',
    'empty_start_location',
    'empty_container_pickup_location',
    'loaded_pickup_location',
    'loaded_container_drop_location',
    'pickup_locations',
    'drop_locations',
    'via_stops',
    'total_distance_km',
    'toll_expense',
    'route_plan',
    'cutoff_datetime',
    'vessel_name',
    'voyage_no',
    'remarks',
    'financial_year',
    'entry_no',
    'book_type',
    'operation_type',
    'commercial_doc_type',
    'commercial_doc_no',
    'commercial_doc_date',
    'sailing_date',
    'loading_date',
    'port',
    'pod',
    'billing_party',
    'billing_party_name',
    'company_account',
    'particulars',
    'be_invoice_no',
    'declared_value',
    'container_status',
    'container_allocation_status',
    'container_category',
    'payload_capacity',
    'tare_weight',
    'container_no',
    'container_size',
    'container_type',
    'seal_no',
    'shipping_line_seal_no',
    'vehicle_number',
    'transporter_name',
    'driver_name',
    'driver_mobile',
    'driver_license',
    'truck_freight',
    'driver_advance',
    'diesel_ltr',
    'diesel_rate',
    'diesel_amount',
    'balance_freight',
    'fuel_pump',
    'diesel_slip_no',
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
  ];

  for (const field of allowedDirectFields) {
    if (updateData[field] !== undefined) {
      booking[field] = updateData[field];
    }
  }

  booking.updated_by = userId;
  await booking.save();

  // If Booking was previously Pending container allocation and now has a valid container number,
  // auto-sync a single child LR whose container is still Pending (without overwriting already-allocated LRs)
  if (updateData.container_no && String(updateData.container_no).trim() !== '') {
    try {
      const pendingLRs = await LR.find({
        booking: booking._id,
        status: { $ne: 'Cancelled' },
        $or: [
          { 'containers.0.container_no': '' },
          { 'containers.0.container_no': null },
          { 'containers.0.allocation_status': 'Pending' },
        ],
      });
      if (pendingLRs.length === 1) {
        const targetLR = pendingLRs[0];
        if (targetLR.containers?.[0]) {
          targetLR.containers[0].container_no = String(updateData.container_no).trim().toUpperCase();
          targetLR.containers[0].allocation_status = 'Allocated';
        }
        targetLR.container_allocation_status = 'Allocated';
        await targetLR.save();
        await registerContainersForLR({
          lrId: targetLR._id,
          lrNo: targetLR.lr_no,
          bookingId: booking._id,
          bookingNo: booking.booking_no,
          containers: [String(updateData.container_no).trim().toUpperCase()],
          plannedDate: targetLR.planned_date,
          departureDate: targetLR.departure_date,
          user: userId,
        });
        await syncBookingContainerAssignments(booking._id);
      }
    } catch (syncErr) {
      console.warn('Pending container -> LR sync note:', syncErr.message);
    }
  }

  const updatedBooking = await Booking.findById(booking._id)
    .populate('customer', 'name code contact_person phone email')
    .populate('shipping_line', 'name code')
    .populate('updated_by', 'name email role');

  return {
    booking: updatedBooking,
    ...(warning && { warning }),
  };
};

/**
 * Admin Unlock Booking
 * Rule (SRS Section 3.2): Admin can unlock a confirmed booking to allow corrections.
 *
 * @param {string|mongoose.Types.ObjectId} bookingId
 * @param {string|mongoose.Types.ObjectId} userId
 * @returns {Promise<object>}
 */
export const adminUnlockBooking = async (bookingId, userId) => {
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new ApiError(404, 'Booking not found.', ERROR_CODES.BOOKING_NOT_FOUND);
  }

  if (booking.status === BOOKING_STATUS.CANCELLED) {
    throw new ApiError(400, 'Cancelled bookings cannot be unlocked.', ERROR_CODES.BOOKING_LOCKED);
  }

  booking.is_locked = false;
  booking.updated_by = userId;
  await booking.save();

  return await Booking.findById(booking._id)
    .populate('customer', 'name code')
    .populate('shipping_line', 'name code');
};

/**
 * Admin Lock Booking
 * Manually relock a booking after modifications.
 *
 * @param {string|mongoose.Types.ObjectId} bookingId
 * @param {string|mongoose.Types.ObjectId} userId
 * @returns {Promise<object>}
 */
export const adminLockBooking = async (bookingId, userId) => {
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new ApiError(404, 'Booking not found.', ERROR_CODES.BOOKING_NOT_FOUND);
  }

  booking.is_locked = true;
  booking.updated_by = userId;
  await booking.save();

  return await Booking.findById(booking._id)
    .populate('customer', 'name code')
    .populate('shipping_line', 'name code');
};

/**
 * Cancel a Booking
 * Rule (SRS Section 3.1 & Section 3.4 Rule 7):
 * - Admin only.
 * - Cancellation reason is mandatory (min 5 chars).
 * - Allowed ONLY if there are NO active LRs. Cancelled LRs are ignored.
 *
 * @param {string|mongoose.Types.ObjectId} bookingId
 * @param {string} cancellationReason
 * @param {string} userRole
 * @param {string|mongoose.Types.ObjectId} userId
 * @returns {Promise<object>} Cancelled booking
 */
export const cancelBooking = async (bookingId, cancellationReason, userRole, userId) => {
  if (userRole !== ROLES.ADMIN) {
    throw new ApiError(
      403,
      'Only Administrators can cancel a booking.',
      ERROR_CODES.FORBIDDEN
    );
  }

  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new ApiError(404, 'Booking not found.', ERROR_CODES.BOOKING_NOT_FOUND);
  }

  if (booking.status === BOOKING_STATUS.CANCELLED) {
    throw new ApiError(400, 'Booking is already cancelled.', ERROR_CODES.INVALID_BOOKING_STATUS_TRANSITION);
  }

  // Check for active LRs (SRS Section 3.4 Rule 7: Any status other than Cancelled counts as active)
  const activeLRCount = await LR.countDocuments({
    booking: booking._id,
    status: { $ne: LR_STATUS.CANCELLED },
  });

  if (activeLRCount > 0) {
    throw new ApiError(
      400,
      `Cannot cancel booking: ${activeLRCount} active LR(s) are linked to this booking. Cancel or unlink all LRs first.`,
      ERROR_CODES.BOOKING_HAS_ACTIVE_LRS
    );
  }

  booking.status = BOOKING_STATUS.CANCELLED;
  booking.is_locked = true;
  booking.cancellation_reason = cancellationReason;
  booking.cancelled_by = userId;
  booking.updated_by = userId;

  await booking.save();

  return await Booking.findById(booking._id)
    .populate('customer', 'name code')
    .populate('shipping_line', 'name code')
    .populate('cancelled_by', 'name email role');
};

/**
 * Synchronize Booking Container Assignments & Status
 * Called by LR service on LR create, update, or cancel.
 * Recalculates:
 * 1. Assigned quantity per container size.
 * 2. Booking status:
 *    - In Progress: if any containers are assigned.
 *    - Completed: if all containers are assigned AND all linked LRs are Closed.
 *    - Confirmed: if 0 containers assigned (e.g., after an LR is cancelled).
 *
 * @param {string|mongoose.Types.ObjectId} bookingId
 * @returns {Promise<object|null>} Updated booking
 */
export const syncBookingContainerAssignments = async (bookingId) => {
  const booking = await Booking.findById(bookingId);
  if (!booking || booking.status === BOOKING_STATUS.CANCELLED) {
    return booking;
  }

  // Fetch all active LRs linked to this booking
  const activeLRs = await LR.find({
    booking: booking._id,
    status: { $ne: LR_STATUS.CANCELLED },
  }).select('status lr_stage containers');

  if (booking.status === BOOKING_STATUS.DRAFT && activeLRs.length === 0) {
    return booking;
  }

  // Count assigned containers by size across active LRs without double-counting Repositioning LR + Final LR pairs
  const assignedBySize = {
    [CONTAINER_SIZES.SIZE_20]: 0,
    [CONTAINER_SIZES.SIZE_40]: 0,
    '40 ft HC': 0,
  };

  const primaryLRs = activeLRs.filter((lr) => lr.lr_stage !== 'Repositioning LR');
  const repoLRs = activeLRs.filter((lr) => lr.lr_stage === 'Repositioning LR');

  const countContainersFor = (lrList) => {
    for (const lr of lrList) {
      if (Array.isArray(lr.containers)) {
        for (const c of lr.containers) {
          const sz = c.container_size;
          if (assignedBySize[sz] !== undefined) {
            assignedBySize[sz] += 1;
          } else if (sz === CONTAINER_SIZES.SIZE_40 || sz === '40 ft HC') {
            assignedBySize[CONTAINER_SIZES.SIZE_40] += 1;
          }
        }
      }
    }
  };

  if (primaryLRs.length > 0) {
    countContainersFor(primaryLRs);
    // Only include Repositioning LR containers that don't yet have a Final/Full LR for the same container_no
    const primaryContNos = new Set(
      primaryLRs.flatMap((lr) => (lr.containers || []).map((c) => String(c.container_no || '').trim().toUpperCase()).filter(Boolean))
    );
    const unmatchedRepoLRs = repoLRs
      .map((lr) => ({
        ...lr.toObject?.() || lr,
        containers: (lr.containers || []).filter((c) => {
          const cn = String(c.container_no || '').trim().toUpperCase();
          return cn && !primaryContNos.has(cn);
        }),
      }));
    countContainersFor(unmatchedRepoLRs);
  } else {
    countContainersFor(repoLRs);
  }

  // Distribute assigned quantities into container_lines
  let remaining20 = assignedBySize[CONTAINER_SIZES.SIZE_20] || 0;
  let remaining40 = (assignedBySize[CONTAINER_SIZES.SIZE_40] || 0) + (assignedBySize['40 ft HC'] || 0);

  let totalBookedQty = 0;
  let totalAssignedQty = 0;

  for (const line of booking.container_lines) {
    const qty = Number(line.quantity) || 0;
    totalBookedQty += qty;

    if (line.container_size === CONTAINER_SIZES.SIZE_20) {
      line.assigned_quantity = Math.min(qty, remaining20);
      remaining20 -= line.assigned_quantity;
    } else if (line.container_size === CONTAINER_SIZES.SIZE_40 || line.container_size === '40 ft HC') {
      line.assigned_quantity = Math.min(qty, remaining40);
      remaining40 -= line.assigned_quantity;
    }
    totalAssignedQty += (line.assigned_quantity || 0);
  }

  // Update status based on assignment and LR lifecycle
  // Rule (SRS 3.5):
  // - Completed: All planned movements completed and all LRs closed.
  // - In Progress: One or more LRs created.
  // - Confirmed: Validated but no active LRs assigned yet.
  if (totalAssignedQty === 0) {
    booking.status = BOOKING_STATUS.CONFIRMED;
  } else if (totalAssignedQty >= totalBookedQty) {
    const allLRsClosed = activeLRs.length > 0 && activeLRs.every((lr) => lr.status === LR_STATUS.CLOSED);
    booking.status = allLRsClosed ? BOOKING_STATUS.COMPLETED : BOOKING_STATUS.IN_PROGRESS;
  } else {
    booking.status = BOOKING_STATUS.IN_PROGRESS;
  }

  if (totalAssignedQty > 0) {
    booking.is_locked = true;
  }

  // Atomic update avoids Mongoose __v VersionError when multiple LRs sync concurrently
  return await Booking.findByIdAndUpdate(
    booking._id,
    {
      $set: {
        container_lines: booking.container_lines,
        status: booking.status,
        is_locked: booking.is_locked,
      },
    },
    { new: true }
  );
};

/**
 * Get Booking by ID with full details and virtual counters
 *
 * @param {string|mongoose.Types.ObjectId} bookingId
 * @returns {Promise<object>}
 */
export const getBookingById = async (bookingId) => {
  const booking = await Booking.findById(bookingId)
    .populate('customer', 'name code contact_person phone email address city gstin')
    .populate('shipping_line', 'name code')
    .populate('created_by', 'name email role')
    .populate('updated_by', 'name email role')
    .populate('cancelled_by', 'name email role');

  if (!booking) {
    throw new ApiError(404, 'Booking not found.', ERROR_CODES.BOOKING_NOT_FOUND);
  }

  return booking;
};

/**
 * Get Bookings with search, filtering, and pagination
 *
 * @param {object} filters
 * @param {object} pagination
 * @returns {Promise<{ bookings: Array, total: number, page: number, totalPages: number }>}
 */
export const getBookings = async (filters = {}, pagination = {}) => {
  const page = Math.max(1, parseInt(pagination.page, 10) || 1);
  const limit = Math.max(1, Math.min(100, parseInt(pagination.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const query = {};

  // Filter by company (Multi-tenancy isolation)
  if (filters.company && mongoose.Types.ObjectId.isValid(filters.company)) {
    query.company = filters.company;
  }

  // Filter by status (case-insensitive and handles underscores e.g. IN_PROGRESS -> In Progress)
  if (filters.status && filters.status !== 'ALL') {
    const normalizedStatus = String(filters.status).replace(/_/g, ' ');
    query.status = new RegExp(`^${normalizedStatus}$`, 'i');
  }

  // Filter by customer
  if (filters.customer && mongoose.Types.ObjectId.isValid(filters.customer)) {
    query.customer = filters.customer;
  }

  // Filter by shipping line
  if (filters.shipping_line && mongoose.Types.ObjectId.isValid(filters.shipping_line)) {
    query.shipping_line = filters.shipping_line;
  }

  // Filter by manual Financial Year
  if (filters.financial_year && filters.financial_year !== 'ALL') {
    query.financial_year = String(filters.financial_year).trim();
  }

  // Filter by Operation Type (Import / Export)
  if (filters.operation_type && filters.operation_type !== 'ALL') {
    query.operation_type = filters.operation_type;
  }

  // Filter by Container Allocation Status (Pending / Allocated) & Category (EX / IMP)
  if (filters.allocation_status && filters.allocation_status !== 'ALL') {
    query.container_allocation_status = filters.allocation_status;
  }
  if (filters.container_category && filters.container_category !== 'ALL') {
    query.container_category = filters.container_category;
  }

  // Filter by Booking Validation Date Status (valid / expired)
  if (filters.validity && filters.validity !== 'ALL') {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    if (String(filters.validity).toLowerCase() === 'valid') {
      query.booking_validation_date = { $gte: startOfToday };
    } else if (String(filters.validity).toLowerCase() === 'expired') {
      query.booking_validation_date = { $lt: startOfToday, $ne: null };
    }
  }

  // Date range filter on booking_date
  if (filters.from_date || filters.to_date) {
    query.booking_date = {};
    if (filters.from_date) {
      query.booking_date.$gte = new Date(filters.from_date);
    }
    if (filters.to_date) {
      query.booking_date.$lte = new Date(filters.to_date);
    }
  }

  // Exact / partial filters for transport search dock
  if (filters.transporter_name && filters.transporter_name.trim()) {
    query.transporter_name = new RegExp(filters.transporter_name.trim(), 'i');
  }
  if (filters.vehicle_number && filters.vehicle_number.trim()) {
    query.vehicle_number = new RegExp(filters.vehicle_number.trim(), 'i');
  }
  if (filters.container_no && filters.container_no.trim()) {
    query.container_no = new RegExp(filters.container_no.trim(), 'i');
  }
  if (filters.lr_no && filters.lr_no.trim()) {
    query.lr_no = new RegExp(filters.lr_no.trim(), 'i');
  }
  if (filters.fuel_pump && filters.fuel_pump.trim()) {
    query.fuel_pump = new RegExp(filters.fuel_pump.trim(), 'i');
  }

  // Search keyword across all key identifiers
  if (filters.search && filters.search.trim()) {
    const searchRegex = new RegExp(filters.search.trim(), 'i');

    // Also look up any booking IDs that have a matching linked LR
    const lrMatchedBookings = await LR.find({
      $or: [
        { lr_no: searchRegex },
        { vehicle_number: searchRegex },
        { 'containers.container_no': searchRegex },
      ],
    }).distinct('booking');

    query.$or = [
      ...(lrMatchedBookings.length > 0 ? [{ _id: { $in: lrMatchedBookings } }] : []),
      { booking_no: searchRegex },
      { entry_no: searchRegex },
      { lr_no: searchRegex },
      { vehicle_number: searchRegex },
      { transporter_name: searchRegex },
      { container_no: searchRegex },
      { shipping_line_booking_ref_no: searchRegex },
      { consignor: searchRegex },
      { consignee: searchRegex },
      { destination: searchRegex },
      { particulars: searchRegex },
    ];
  }

  const sortField = filters.sortBy || 'createdAt';
  const sortOrder = filters.sortOrder === 'asc' ? 1 : -1;

  const [bookings, total] = await Promise.all([
    Booking.find(query)
      .populate('customer', 'name code city')
      .populate('shipping_line', 'name code')
      .sort({ [sortField]: sortOrder })
      .skip(skip)
      .limit(limit),
    Booking.countDocuments(query),
  ]);

  // Query all active and linked LRs for this batch of bookings
  const bookingIds = bookings.map((b) => b._id);
  const lrs = await LR.find({ booking: { $in: bookingIds } })
    .select('lr_no lr_date booking vehicle_number driver_name driver_mobile status freight_amount truck_freight driver_advance diesel_amount diesel_ltr total_expense profit net_balance_payable containers voucher_slips is_locked')
    .sort({ createdAt: 1 })
    .lean();

  const lrsByBooking = {};
  for (const lr of lrs) {
    const bId = lr.booking ? lr.booking.toString() : '';
    if (bId) {
      if (!lrsByBooking[bId]) lrsByBooking[bId] = [];
      lrsByBooking[bId].push(lr);
    }
  }

  const enrichedBookings = bookings.map((b) => {
    const bObj = b.toObject();
    bObj.lrs = lrsByBooking[b._id.toString()] || [];
    return bObj;
  });

  return {
    bookings: enrichedBookings,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
};

/**
 * Get Booking Dashboard / High-Level Statistics
 *
 * @returns {Promise<object>} Aggregate statistics
 */
export const getBookingStats = async (companyId = null) => {
  const matchFilter = {};
  if (companyId && mongoose.Types.ObjectId.isValid(companyId)) {
    matchFilter.company = new mongoose.Types.ObjectId(companyId);
  }

  const pipeline = [];
  if (Object.keys(matchFilter).length > 0) {
    pipeline.push({ $match: matchFilter });
  }
  pipeline.push({
    $project: {
      status: 1,
      total_containers: {
        $sum: {
          $map: {
            input: { $ifNull: ['$container_lines', []] },
            as: 'line',
            in: { $ifNull: ['$$line.quantity', 0] },
          },
        },
      },
      assigned_containers: {
        $sum: {
          $map: {
            input: { $ifNull: ['$container_lines', []] },
            as: 'line',
            in: { $ifNull: ['$$line.assigned_quantity', 0] },
          },
        },
      },
    },
  });
  pipeline.push({
    $group: {
      _id: '$status',
      count: { $sum: 1 },
      total_containers: { $sum: '$total_containers' },
      assigned_containers: { $sum: '$assigned_containers' },
    },
  });

  const stats = await Booking.aggregate(pipeline);

  const summary = {
    total: 0,
    draft: 0,
    confirmed: 0,
    in_progress: 0,
    completed: 0,
    cancelled: 0,
    totalContainers: 0,
    assignedContainers: 0,
    pendingContainers: 0,
  };

  for (const item of stats) {
    summary.total += item.count;
    summary.totalContainers += (item.total_containers || 0);
    summary.assignedContainers += (item.assigned_containers || 0);
    if (item._id === BOOKING_STATUS.DRAFT) summary.draft = item.count;
    else if (item._id === BOOKING_STATUS.CONFIRMED) summary.confirmed = item.count;
    else if (item._id === BOOKING_STATUS.IN_PROGRESS) summary.in_progress = item.count;
    else if (item._id === BOOKING_STATUS.COMPLETED) summary.completed = item.count;
    else if (item._id === BOOKING_STATUS.CANCELLED) summary.cancelled = item.count;
  }

  summary.pendingContainers = Math.max(0, summary.totalContainers - summary.assignedContainers);

  // Pending cutoffs approaching within 24 hours
  const now = new Date();
  const next24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const urgentCutoffs = await Booking.countDocuments({
    ...matchFilter,
    status: { $in: [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.IN_PROGRESS] },
    cutoff_datetime: { $gte: now, $lte: next24h },
  });

  return {
    ...summary,
    urgent_cutoffs_24h: urgentCutoffs,
  };
};

/**
 * Add a new LR / Trip to an existing Booking
 * @param {string} bookingId
 * @param {object} lrData
 * @param {string} userId
 */
export const addLRToBooking = async (bookingId, lrData, userId) => {
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new ApiError(404, 'Booking not found.', ERROR_CODES.BOOKING_NOT_FOUND);
  }

  // 1. Validate manual override upfront or defer to atomic per-company generator
  const isAutoLR = isAutoSequenceInput(lrData.lr_no);
  const manualLrNo = isAutoLR ? '' : lrData.lr_no.trim().toUpperCase();
  if (!isAutoLR) {
    const existingLR = await LR.findOne({ lr_no: manualLrNo }).select('_id').lean();
    if (existingLR) {
      throw new ApiError(400, `LR number '${manualLrNo}' already exists in system.`);
    }
  }

  // 2. Prepare & validate container object (Supports Pending without number OR strict 4A+7N Allocated)
  const rawContainerNo = (lrData.container_no || lrData.containers?.[0]?.container_no || '').trim().toUpperCase();
  const requestedAllocStatus = lrData.container_allocation_status || lrData.containers?.[0]?.allocation_status;
  const isPendingAllocation = !rawContainerNo && requestedAllocStatus === 'Pending';

  let containerNo = '';
  let allocationStatus = 'Allocated';

  if (rawContainerNo) {
    const containerValidation = validateIsoContainer(rawContainerNo);
    if (!containerValidation.isValid) {
      throw new ApiError(
        400,
        `Invalid container '${rawContainerNo}': ${containerValidation.error}`,
        ERROR_CODES.INVALID_ISO_CONTAINER
      );
    }
    containerNo = containerValidation.containerNumber;
    allocationStatus = 'Allocated';
  } else if (isPendingAllocation) {
    containerNo = '';
    allocationStatus = 'Pending';
  } else {
    throw new ApiError(
      400,
      'Container number is required (4 English letters + 7 digits, e.g. ABCD1234567). Mark status as Pending if container number is awaited.',
      ERROR_CODES.INVALID_ISO_CONTAINER
    );
  }

  const containerSize = lrData.container_size || lrData.containers?.[0]?.container_size || '20 ft';
  const containerType = lrData.container_type || lrData.containers?.[0]?.container_type || 'Dry';
  const containerCategory =
    lrData.container_category ||
    lrData.containers?.[0]?.container_category ||
    (String(lrData.container_status || '').toLowerCase() === 'empty' ? 'EX' : 'IMP');
  const payloadCap = Number(lrData.payload_capacity ?? lrData.containers?.[0]?.payload_capacity) || 0;
  const tareWt = Number(lrData.tare_weight ?? lrData.containers?.[0]?.tare_weight) || 0;

  const normalizedRoute = normalizeMovementFields(lrData, booking);
  const eSealVal = (lrData.e_seal_no || lrData.containers?.[0]?.e_seal_no || '').trim().toUpperCase();

  const containerItem = {
    container_no: containerNo,
    allocation_status: allocationStatus,
    container_size: containerSize,
    container_type: containerType,
    container_category: containerCategory,
    payload_capacity: payloadCap,
    tare_weight: tareWt,
    seal_no: (lrData.shipping_line_seal_no || lrData.seal_no || lrData.containers?.[0]?.seal_no || booking.shipping_line_seal_no || booking.seal_no || '').trim().toUpperCase(),
    e_seal_no: eSealVal,
    cargo_weight: parseFloat(lrData.actual_weight) || null,
    packages_description: lrData.particulars || lrData.commodity || '',
  };

  const vehicleNumber = lrData.vehicle_number?.trim()?.toUpperCase() || 'UNASSIGNED';
  const driverName = lrData.driver_name?.trim() || 'Assigned Driver';
  const driverMobile = lrData.driver_mobile?.trim() || '0000000000';

  let driverLicense = (lrData.driver_licence_number || lrData.driver_license || '').trim();
  let driverExpiry = lrData.driver_licence_expiry ? new Date(lrData.driver_licence_expiry) : null;
  if (lrData.driver) {
    const driverDoc = await mongoose.model('DriverMaster').findById(lrData.driver).select('licence_number licence_expiry');
    if (driverDoc) {
      if (!driverLicense && driverDoc.licence_number) {
        driverLicense = driverDoc.licence_number;
      }
      if (!driverExpiry && driverDoc.licence_expiry) {
        driverExpiry = driverDoc.licence_expiry;
      }
    }
  }
  if (!driverLicense) {
    driverLicense = 'DL-PENDING';
  }
  if (!driverExpiry || isNaN(driverExpiry.getTime())) {
    driverExpiry = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
  }

  const explicitLRDate = lrData.lr_date ? new Date(lrData.lr_date) : new Date();
  const explicitLoadingDate = lrData.loading_date ? new Date(lrData.loading_date) : explicitLRDate;

  // 3. Create LR document in MongoDB (atomic per-company LR sequence when auto)
  const effectiveCompanyId = booking.company || lrData.company || null;
  const buildLRDocument = (resolvedLrNo) =>
    new LR({
      lr_no: resolvedLrNo,
      lr_date: explicitLRDate,
      loading_date: explicitLoadingDate,
      lr_category: lrData.lr_category || 'Standard',
      lr_stage: lrData.lr_stage || 'Full Round Trip',
      financial_year: lrData.financial_year?.trim() || booking.financial_year || '',
      book_type: lrData.book_type || booking.book_type || 'Container Export',
      operation_type: lrData.operation_type || booking.operation_type || 'Export',
      commercial_doc_type: (lrData.operation_type || booking.operation_type) === 'Import' ? 'BE' : 'SB',
      commercial_doc_no: lrData.commercial_doc_no || lrData.be_invoice_no || booking.commercial_doc_no || booking.be_invoice_no || '',
      commercial_doc_date: lrData.commercial_doc_date || booking.commercial_doc_date || null,
      shipping_line_seal_no: lrData.shipping_line_seal_no || lrData.seal_no || booking.shipping_line_seal_no || booking.seal_no || '',
      e_seal_no: eSealVal,
      entry_no: lrData.entry_no || booking.entry_no || '',
      sailing_date: lrData.sailing_date || booking.sailing_date || null,
      be_invoice_no: lrData.be_invoice_no || booking.be_invoice_no || '',
      declared_value: parseFloat(lrData.declared_value) || booking.declared_value || 0,
      particulars: lrData.particulars || lrData.commodity || booking.particulars || '',
      container_status: containerCategory === 'EX' ? 'Empty' : (lrData.container_status || 'Loaded'),
      container_allocation_status: allocationStatus,
      container_category: containerCategory,
      payload_capacity: payloadCap,
      tare_weight: tareWt,
      company: effectiveCompanyId,
      booking: booking._id,
      booking_no: booking.booking_no,
      customer: booking.customer,
      customer_name: lrData.customer_name || 'Customer',
      shipping_line: booking.shipping_line,
      shipping_line_name: lrData.shipping_line_name || 'Shipping Line',
      consignor: lrData.consignor || booking.consignor || lrData.customer_name || 'Shipper',
      consignee: lrData.consignee || booking.consignee || lrData.customer_name || 'Self',

      vehicle_type: (lrData.vehicle_type?.toLowerCase() === 'market' || (lrData.transporter_name && !lrData.transporter_name.toLowerCase().includes('own'))) ? VEHICLE_TYPES.MARKET : VEHICLE_TYPES.OWN,
      vehicle: lrData.vehicle || null,
      vehicle_number: vehicleNumber,
      truck_size: lrData.truck_size || containerSize || '20 ft',
      transporter_name: lrData.transporter_name || booking.transporter_name || '',

      driver: lrData.driver || null,
      driver_name: driverName,
      driver_mobile: driverMobile,
      driver_licence_number: driverLicense,
      driver_licence_expiry: driverExpiry,

      containers: [containerItem],
      planned_date: lrData.planned_date ? new Date(lrData.planned_date) : (lrData.loading_date ? new Date(lrData.loading_date) : (lrData.lr_date ? new Date(lrData.lr_date) : new Date())),
      empty_start_location: normalizedRoute.empty_start_location,
      empty_container_pickup_location: normalizedRoute.empty_container_pickup_location,
      loaded_pickup_location: normalizedRoute.loaded_pickup_location,
      loaded_container_drop_location: normalizedRoute.loaded_container_drop_location,
      pickup_locations: normalizedRoute.pickup_locations,
      drop_locations: normalizedRoute.drop_locations,
      from_location: normalizedRoute.from_location,
      to_location: normalizedRoute.to_location,
      via_stops: Array.isArray(lrData.via_stops) && lrData.via_stops.length > 0
        ? lrData.via_stops
        : (Array.isArray(booking.via_stops) ? booking.via_stops : []),
      total_distance_km:
        parseFloat(lrData.total_distance_km) ||
        parseFloat(lrData.route_plan?.total_distance_km) ||
        parseFloat(booking.total_distance_km) ||
        parseFloat(booking.route_plan?.total_distance_km) ||
        0,
      toll_expense:
        lrData.toll_expense !== undefined && lrData.toll_expense !== ''
          ? parseFloat(lrData.toll_expense) || 0
          : (parseFloat(lrData.route_plan?.estimated_toll_inr) || parseFloat(booking.toll_expense) || parseFloat(booking.route_plan?.estimated_toll_inr) || 0),
      route_plan: lrData.route_plan || booking.route_plan || undefined,
      port: lrData.port || booking.port || '',
      pod: lrData.pod || booking.pod || '',
      destination: normalizedRoute.destination,

      freight_amount: parseFloat(lrData.truck_freight) || 0,
      truck_freight: parseFloat(lrData.truck_freight) || 0,
      driver_advance: parseFloat(lrData.driver_advance) || 0,
      fuel_expense: parseFloat(lrData.diesel_amount) || 0,
      diesel_amount: parseFloat(lrData.diesel_amount) || 0,
      diesel_ltr: parseFloat(lrData.diesel_ltr) || 0,
      diesel_rate: parseFloat(lrData.diesel_rate) || 0,
      fuel_pump: lrData.fuel_pump || '',
      diesel_slip_no: lrData.diesel_slip_no || '',
      balance_freight: parseFloat(lrData.balance_freight) || 0,

      detention_charge: parseFloat(lrData.detention_charge) || 0,
      extra_charge: parseFloat(lrData.extra_charge) || 0,
      loading_charge: parseFloat(lrData.loading_charge) || 0,
      handling_charge: parseFloat(lrData.handling_charge) || 0,
      washing_charge: parseFloat(lrData.washing_charge) || 0,
      weighment_charge: parseFloat(lrData.weighment_charge) || 0,
      repair_charge: parseFloat(lrData.repair_charge) || 0,
      kb_amount: parseFloat(lrData.kb_amount) || 0,

      voucher_slips: lrData.voucher_slips || {},
      charges_breakdown: lrData.charges_breakdown || [],
      billing_party_name: lrData.billing_party_name || booking.billing_party_name || '',
      company_account: lrData.company_account || booking.company_account || '',

      status: lrData.status || 'Created',
      created_by: userId,
    });

  const savedLR = isAutoLR
    ? await saveWithAutoSequenceRetry({
        uniqueField: 'lr_no',
        generateNextFn: () => getNextLRNumber(effectiveCompanyId),
        buildDocument: buildLRDocument,
      })
    : await buildLRDocument(manualLrNo).save();

  // Atomically sync first LR snapshot onto booking (no __v VersionError under parallel LRs)
  const bookingSnapshotPatch = {};
  if (!booking.lr_no) bookingSnapshotPatch.lr_no = savedLR.lr_no;
  if (!booking.vehicle_number) bookingSnapshotPatch.vehicle_number = vehicleNumber;
  if (!booking.container_no && containerNo) bookingSnapshotPatch.container_no = containerNo;
  if (booking.status === BOOKING_STATUS.DRAFT) {
    bookingSnapshotPatch.status = BOOKING_STATUS.IN_PROGRESS;
    bookingSnapshotPatch.is_locked = true;
  }
  if (Object.keys(bookingSnapshotPatch).length > 0) {
    await Booking.findByIdAndUpdate(booking._id, { $set: bookingSnapshotPatch });
  }

  // Sync container line assignments
  await syncBookingContainerAssignments(booking._id);

  if (containerNo) {
    try {
      await registerContainersForLR({
        lrId: savedLR._id,
        lrNo: savedLR.lr_no,
        bookingId: booking._id,
        bookingNo: booking.booking_no,
        containers: [containerNo],
        plannedDate: savedLR.planned_date,
        departureDate: savedLR.departure_date,
        user: userId,
        allowSameBooking: Boolean(savedLR.lr_stage && savedLR.lr_stage !== 'Full Round Trip'),
      });
    } catch (regErr) {
      console.warn('Could not register container for new LR:', regErr.message);
    }
  }

  const updatedBooking = await Booking.findById(booking._id)
    .populate('customer', 'name code city')
    .populate('shipping_line', 'name code');

  return { lr: savedLR, booking: updatedBooking };
};

/**
 * Fetch all LRs for a specific booking
 * @param {string} bookingId
 */
export const getBookingLRs = async (bookingId) => {
  return await LR.find({ booking: bookingId })
    .populate('vehicle')
    .populate('driver')
    .sort({ createdAt: 1 });
};

export default {
  checkDuplicateShippingLineRef,
  createBooking,
  confirmBooking,
  updateBooking,
  adminUnlockBooking,
  adminLockBooking,
  cancelBooking,
  syncBookingContainerAssignments,
  getBookingById,
  getBookings,
  getBookingStats,
  addLRToBooking,
  getBookingLRs,
};
