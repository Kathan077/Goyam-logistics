import mongoose from 'mongoose';
import { Booking } from '../models/Booking.model.js';
import { LR } from '../models/LR.model.js';
import { Setting } from '../models/Setting.model.js';
import { ShippingLineMaster } from '../models/ShippingLineMaster.model.js';
import { CustomerMaster } from '../models/CustomerMaster.model.js';
import { ConsignorConsigneeMaster } from '../models/ConsignorConsigneeMaster.model.js';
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
  getNextLREntryNumber,
  getDefaultFinYearString,
  isAutoSequenceInput,
  saveWithAutoSequenceRetry,
} from './numberSequence.service.js';
import { registerContainersForLR } from './containerRegister.service.js';
import { validateIsoContainer } from '../utils/isoContainerValidator.js';
import { normalizeMovementFields } from '../utils/routeMovementSync.js';
import { normalizeObjectIdFields, sanitizeOptionalObjectId } from '../utils/objectIdHelper.js';
import { safeRegex } from '../utils/regexHelper.js';
import { evaluateLrKycCompliance } from './fleetLinkSync.service.js';

const BOOKING_OPTIONAL_OBJECT_IDS = [
  'shipping_line',
  'consignor_id',
  'consignee_id',
  'billing_party',
  'vehicle',
  'driver',
  'dispatch_office',
];
import { resolveLRVehicleAndOfficeMeta } from './lr.service.js';
import { syncLRFinancialLedgers } from './ledgerSync.service.js';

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
 * Validate Booking date consistency, duplicate container numbers within the same booking,
 * and weight sanity (Cargo Weight vs Max Gross Weight).
 */
const assertBookingIntegrityRules = ({ bookingDate, validationDate, containerLines = [] }) => {
  if (bookingDate && validationDate) {
    const bDt = new Date(bookingDate);
    const vDt = new Date(validationDate);
    if (!isNaN(bDt.getTime()) && !isNaN(vDt.getTime())) {
      const bDay = new Date(bDt.getFullYear(), bDt.getMonth(), bDt.getDate()).getTime();
      const vDay = new Date(vDt.getFullYear(), vDt.getMonth(), vDt.getDate()).getTime();
      if (vDay < bDay) {
        throw new ApiError(
          400,
          'Booking Validation Date cannot be earlier than the Liner Booking Date.',
          ERROR_CODES.VALIDATION_ERROR
        );
      }
    }
  }

  const seenContainers = new Set();
  for (let i = 0; i < (containerLines || []).length; i += 1) {
    const line = containerLines[i] || {};
    const cNo = String(line.container_no || '').trim().toUpperCase();
    const isLoose = String(line.container_size || '').trim().toLowerCase() === 'loose';
    if (!isLoose && cNo) {
      if (seenContainers.has(cNo)) {
        throw new ApiError(
          409,
          `Duplicate container number '${cNo}' found on multiple rows within the same Booking.`,
          ERROR_CODES.CONTAINER_ALREADY_IN_USE
        );
      }
      seenContainers.add(cNo);
    }

    const maxGrossMt = Number(line.max_gross_weight) || 0;
    const rawCargoWt = Number(line.cargo_weight) || 0;
    const cargoMt = line.cargo_weight_unit === 'KG' ? rawCargoWt / 1000 : rawCargoWt;
    if (maxGrossMt > 0 && cargoMt > maxGrossMt) {
      throw new ApiError(
        400,
        `Container Row #${i + 1}: Cargo weight (${cargoMt.toFixed(2)} MT) cannot exceed Max Gross Weight (${maxGrossMt} MT).`,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
  }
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
  normalizeObjectIdFields(bookingData, BOOKING_OPTIONAL_OBJECT_IDS);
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

  // Enrich factory unit & default Billing Party from linked CustomerMaster if not overridden
  if (bookingData.customer && mongoose.Types.ObjectId.isValid(String(bookingData.customer))) {
    const custFull = await CustomerMaster.findById(bookingData.customer)
      .select(
        'name gstin pan_no address city state state_code phone contact_no factory_addresses billing_mode billing_party billing_party_name billing_party_gstin billing_party_pan billing_party_address billing_party_state_code party_link_rules'
      )
      .lean();
    if (custFull) {
      // Apply Operation-Aware 4-Way Party Link Rule if present and caller didn't explicitly supply
      if (Array.isArray(custFull.party_link_rules) && custFull.party_link_rules.length > 0) {
        const targetOp = bookingData.operation_type || 'Export';
        const matchedRule =
          custFull.party_link_rules.find((r) => r.operation_type === targetOp && r.is_default) ||
          custFull.party_link_rules.find((r) => r.operation_type === targetOp) ||
          custFull.party_link_rules.find((r) => r.operation_type === 'All' && r.is_default) ||
          custFull.party_link_rules.find((r) => r.operation_type === 'All');
        if (matchedRule) {
          if (!bookingData.consignor && !bookingData.consignor_id && (matchedRule.consignor_id || matchedRule.consignor_name)) {
            bookingData.consignor_id = matchedRule.consignor_id || null;
            bookingData.consignor = matchedRule.consignor_name || '';
          }
          if (!bookingData.consignee && !bookingData.consignee_id && (matchedRule.consignee_id || matchedRule.consignee_name)) {
            bookingData.consignee_id = matchedRule.consignee_id || null;
            bookingData.consignee = matchedRule.consignee_name || '';
          }
          if (!bookingData.billing_party_name && !bookingData.billing_party && (matchedRule.billing_party_id || matchedRule.billing_party_name)) {
            bookingData.billing_party = matchedRule.billing_party_id || null;
            bookingData.billing_party_name = matchedRule.billing_party_name || '';
            if (matchedRule.billing_party_id) {
              const bpDoc = await CustomerMaster.findById(matchedRule.billing_party_id)
                .select('name gstin pan_no address city state state_code')
                .lean();
              if (bpDoc) {
                bookingData.billing_mode =
                  bookingData.billing_mode || (bpDoc._id.toString() === custFull._id.toString() ? 'DIRECT' : 'CUSTOM_BILLING_PARTY');
                bookingData.billing_party_name = bpDoc.name;
                bookingData.billing_party_gstin = bpDoc.gstin || '';
                bookingData.billing_party_pan = bpDoc.pan_no || '';
                bookingData.billing_party_address = [bpDoc.address, bpDoc.city, bpDoc.state].filter(Boolean).join(', ');
                bookingData.billing_party_state_code = bpDoc.state_code || '';
              }
            }
          }
          if (!bookingData.factory_unit_number && matchedRule.factory_unit_number) {
            bookingData.factory_unit_number = matchedRule.factory_unit_number;
          }
        }
      }
      if (bookingData.factory_unit_number && !bookingData.factory_unit_address && Array.isArray(custFull.factory_addresses)) {
        const matchedUnit = custFull.factory_addresses.find(
          (fa) =>
            String(fa.unit_number || '').toLowerCase() === String(bookingData.factory_unit_number).toLowerCase()
        );
        if (matchedUnit) {
          bookingData.factory_unit_name = bookingData.factory_unit_name || matchedUnit.unit_name || '';
          bookingData.factory_area_name = bookingData.factory_area_name || matchedUnit.area_name || '';
          bookingData.factory_area_code = bookingData.factory_area_code || matchedUnit.area_code || '';
          bookingData.factory_unit_address = [matchedUnit.address, matchedUnit.city, matchedUnit.state, matchedUnit.pincode]
            .filter(Boolean)
            .join(', ');
        }
      }
      if (!bookingData.billing_party_name) {
        bookingData.billing_mode = bookingData.billing_mode || custFull.billing_mode || 'DIRECT';
        bookingData.billing_party = bookingData.billing_party || custFull.billing_party || null;
        bookingData.billing_party_name = custFull.billing_party_name || custFull.name || '';
        bookingData.billing_party_gstin = custFull.billing_party_gstin || custFull.gstin || '';
        bookingData.billing_party_pan = custFull.billing_party_pan || custFull.pan_no || '';
        bookingData.billing_party_address = custFull.billing_party_address || custFull.address || '';
        bookingData.billing_party_state_code = custFull.billing_party_state_code || custFull.state_code || '';
      }
    }
  }

  // Enrich Consignor & Consignee full address/GSTIN from Unified CustomerMaster OR ConsignorConsigneeMaster
  const enrichConsignorOrConsignee = async (prefix) => {
    const idKey = `${prefix}_id`;
    const rawId = bookingData[idKey];
    const rawName = String(bookingData[prefix] || '').trim();
    let masterDoc = null;
    if (rawId && mongoose.Types.ObjectId.isValid(String(rawId))) {
      masterDoc =
        (await CustomerMaster.findById(rawId).lean()) ||
        (await ConsignorConsigneeMaster.findById(rawId).lean());
    } else if (rawName && bookingData.company) {
      const esc = rawName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(`^${esc}$`, 'i');
      masterDoc =
        (await CustomerMaster.findOne({ company: bookingData.company, name: rx, isActive: true }).lean()) ||
        (await ConsignorConsigneeMaster.findOne({ company: bookingData.company, name: rx, isActive: true }).lean());
    }
    if (masterDoc) {
      const formattedAddr = [masterDoc.address, masterDoc.city, masterDoc.state, masterDoc.pincode].filter(Boolean).join(', ');
      bookingData[idKey] = masterDoc._id;
      bookingData[prefix] = rawName || masterDoc.name;
      if (!bookingData[`${prefix}_address`]) bookingData[`${prefix}_address`] = formattedAddr;
      if (!bookingData[`${prefix}_city`]) bookingData[`${prefix}_city`] = masterDoc.city || '';
      if (!bookingData[`${prefix}_state`]) bookingData[`${prefix}_state`] = masterDoc.state || '';
      if (!bookingData[`${prefix}_gstin`]) bookingData[`${prefix}_gstin`] = masterDoc.gstin || '';
      if (!bookingData[`${prefix}_mobile`]) bookingData[`${prefix}_mobile`] = masterDoc.mobile || masterDoc.phone || masterDoc.contact_no || '';
    } else if (rawId === '') {
      bookingData[idKey] = null;
    }
  };
  await Promise.all([enrichConsignorOrConsignee('consignor'), enrichConsignorOrConsignee('consignee')]);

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

  // 2. Ensure container_lines array exists & normalize per-container rows
  const resolveDefaultCategory = (opType, bType) => {
    const lowBook = String(bType || '').toLowerCase();
    if (opType === 'Import') return 'IMP';
    if (opType === 'Export' || lowBook.includes('export') || lowBook.includes('repositioning')) return 'EX';
    return 'IMP';
  };
  const resolvedBookingCategory =
    bookingData.container_category || resolveDefaultCategory(bookingData.operation_type, bookingData.book_type);

  const normalizeContainerRow = (line = {}) => {
    const isLoose = String(line.container_size || '').trim().toLowerCase() === 'loose';
    const rawCNo = isLoose ? '' : String(line.container_no || '').trim().toUpperCase();
    if (rawCNo) {
      const cCheck = validateIsoContainer(rawCNo);
      if (!cCheck.isValid) {
        throw new ApiError(400, `Invalid container '${rawCNo}': ${cCheck.error}`, ERROR_CODES.INVALID_ISO_CONTAINER);
      }
    }
    return {
      container_no: rawCNo,
      vehicle: line.vehicle || null,
      vehicle_number: String(line.vehicle_number || '').trim().toUpperCase(),
      container_size: line.container_size || bookingData.container_size || '20 ft',
      container_type: line.container_type || bookingData.container_type || 'Dry',
      max_gross_weight: Number(line.max_gross_weight) || 0,
      cargo_weight: Number(line.cargo_weight) || 0,
      cargo_weight_unit: line.cargo_weight_unit === 'KG' ? 'KG' : 'MT',
      allocation_status: 'Pending',
      allocated_lr: null,
      allocated_lr_no: '',
      repositioning_lr: null,
      repositioning_lr_no: '',
      container_validity_date: line.container_validity_date || bookingData.booking_validation_date || null,
      container_location: String(line.container_location || bookingData.container_location || '').trim(),
      loose_length: line.loose_length !== '' && line.loose_length !== undefined && line.loose_length !== null ? Number(line.loose_length) : null,
      loose_width: line.loose_width !== '' && line.loose_width !== undefined && line.loose_width !== null ? Number(line.loose_width) : null,
      loose_height: line.loose_height !== '' && line.loose_height !== undefined && line.loose_height !== null ? Number(line.loose_height) : null,
      loose_dim_unit: ['cm', 'ft', 'm', 'in'].includes(line.loose_dim_unit) ? line.loose_dim_unit : 'ft',
      quantity: Math.max(1, parseInt(line.quantity, 10) || 1),
      container_category: line.container_category || resolvedBookingCategory,
      payload_capacity: Number(line.payload_capacity) || 0,
      tare_weight: Number(line.tare_weight) || 0,
      assigned_quantity: 0,
    };
  };

  let container_lines = Array.isArray(bookingData.container_lines) && bookingData.container_lines.length > 0
    ? bookingData.container_lines.map(normalizeContainerRow)
    : [normalizeContainerRow({ container_no: bookingData.container_no || '', vehicle_number: bookingData.vehicle_number || '' })];

  // 2b. Validate Booking dates, duplicate container numbers in same booking & Cargo <= Max Gross Weight
  const loadingRefDate = bookingData.loading_date ? new Date(bookingData.loading_date) : new Date();
  assertBookingIntegrityRules({
    bookingDate: bookingData.booking_date || loadingRefDate,
    validationDate: bookingData.booking_validation_date || null,
    containerLines: container_lines,
  });

  // 3. Determine status and locking
  const requestedStatus = bookingData.status || BOOKING_STATUS.DRAFT;
  const is_locked = requestedStatus === BOOKING_STATUS.CONFIRMED;

  // 4. Generate atomic per-company Entry No if auto/blank (or check duplicate manual entry_no)
  const finYear = bookingData.financial_year?.trim() || getDefaultFinYearString(loadingRefDate);
  const isAutoEntryNo = isAutoSequenceInput(bookingData.entry_no);
  const entry_no = isAutoEntryNo
    ? await getNextEntryNumber(bookingData.company, finYear)
    : bookingData.entry_no.trim().toUpperCase();

  if (!isAutoEntryNo && bookingData.company) {
    const dupEntry = await Booking.findOne({ company: bookingData.company, entry_no }).select('_id booking_no').lean();
    if (dupEntry) {
      throw new ApiError(
        409,
        `Booking Entry No '${entry_no}' already exists on Booking ${dupEntry.booking_no}.`,
        ERROR_CODES.DUPLICATE_BOOKING_REF
      );
    }
  }

  // 5. Construct booking payload & save with atomic per-company Booking Number (+ collision retry guard)
  const normalizedRoute = normalizeMovementFields(bookingData);
  const isAutoBookingNo = isAutoSequenceInput(bookingData.booking_no);

  if (!isAutoBookingNo) {
    const cleanManualBk = bookingData.booking_no.trim().toUpperCase();
    const dupBk = await Booking.findOne({ booking_no: cleanManualBk }).select('_id booking_no').lean();
    if (dupBk) {
      throw new ApiError(
        409,
        `Booking Number '${cleanManualBk}' already exists in the system.`,
        ERROR_CODES.DUPLICATE_BOOKING_REF
      );
    }
  }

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
          entry_date: bookingData.entry_date || new Date(),
          booking_date: bookingData.booking_date || loadingRefDate,
          container_category: resolvedBookingCategory,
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
      entry_date: bookingData.entry_date || new Date(),
      booking_date: bookingData.booking_date || loadingRefDate,
      container_category: resolvedBookingCategory,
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
          e_seal_no: bookingData.e_seal_no?.trim()?.toUpperCase() || savedBooking.e_seal_no || '',
          entry_no: savedBooking.entry_no || bookingData.entry_no || '',
          job_no: savedBooking.job_no || bookingData.job_no || '',
          company: savedBooking.company || bookingData.company,
          booking: savedBooking._id,
          booking_no: savedBooking.booking_no,
          customer: savedBooking.customer,
          customer_name: bookingData.customer_name || 'Customer',
          shipping_line: savedBooking.shipping_line || null,
          shipping_line_name: bookingData.shipping_line_name || '',
          consignor: bookingData.consignor?.trim() || savedBooking.consignor?.trim() || bookingData.customer_name || 'Shipper',
          consignor_id: savedBooking.consignor_id || null,
          consignor_address: savedBooking.consignor_address || '',
          consignor_city: savedBooking.consignor_city || '',
          consignor_state: savedBooking.consignor_state || '',
          consignor_gstin: savedBooking.consignor_gstin || '',
          consignor_mobile: savedBooking.consignor_mobile || '',
          consignee: bookingData.consignee?.trim() || savedBooking.consignee?.trim() || bookingData.customer_name || 'Consignee',
          consignee_id: savedBooking.consignee_id || null,
          consignee_address: savedBooking.consignee_address || '',
          consignee_city: savedBooking.consignee_city || '',
          consignee_state: savedBooking.consignee_state || '',
          consignee_gstin: savedBooking.consignee_gstin || '',
          consignee_mobile: savedBooking.consignee_mobile || '',
          factory_unit_number: savedBooking.factory_unit_number || '',
          factory_unit_name: savedBooking.factory_unit_name || '',
          factory_area_name: savedBooking.factory_area_name || '',
          factory_area_code: savedBooking.factory_area_code || '',
          factory_unit_address: savedBooking.factory_unit_address || '',
          billing_mode: savedBooking.billing_mode || 'DIRECT',
          billing_party: sanitizeOptionalObjectId(savedBooking.billing_party) || null,
          billing_party_name: savedBooking.billing_party_name || '',
          billing_party_gstin: savedBooking.billing_party_gstin || '',
          billing_party_pan: savedBooking.billing_party_pan || '',
          billing_party_address: savedBooking.billing_party_address || '',
          billing_party_state_code: savedBooking.billing_party_state_code || '',

          vehicle_type: VEHICLE_TYPES.OWN,
          vehicle: sanitizeOptionalObjectId(bookingData.vehicle) || null,
          vehicle_number: bookingData.vehicle_number?.trim()?.toUpperCase() || 'UNASSIGNED',
          truck_size: bookingData.truck_size || containerSize || '20 ft',
          transporter_name: bookingData.transporter_name || '',

          driver: sanitizeOptionalObjectId(bookingData.driver) || null,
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
export const updateBooking = async (bookingId, updateData, userRole, userId, userName = 'User') => {
  normalizeObjectIdFields(updateData, BOOKING_OPTIONAL_OBJECT_IDS);
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new ApiError(404, 'Booking not found.', ERROR_CODES.BOOKING_NOT_FOUND);
  }

  if (booking.status === BOOKING_STATUS.CANCELLED) {
    throw new ApiError(400, 'Cancelled bookings cannot be modified.', ERROR_CODES.BOOKING_LOCKED);
  }

  const isAdmin = userRole === ROLES.ADMIN;

  // Snapshot before mutation for Amendment History audit trail
  const prevSnapshot = {
    ref: booking.shipping_line_booking_ref_no || '',
    job_no: booking.job_no || '',
    validity: booking.booking_validation_date ? new Date(booking.booking_validation_date).toISOString().split('T')[0] : '',
    port: booking.port || '',
    pod: booking.pod || '',
    seal: booking.shipping_line_seal_no || '',
    e_seal: booking.e_seal_no || '',
    consignor: booking.consignor || '',
    consignee: booking.consignee || '',
    rows: (booking.container_lines || []).map((l) => `${l.container_no || '-'}:${l.vehicle_number || '-'}:${l.container_size}`).join('|'),
  };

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
    const duplicateCheck = await checkDuplicateShippingLineRef(newShippingLine, newRefNo, booking._id, booking.company);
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

  // 3. Per-container & quantity reduction safety check + merge preserving LR allocations
  if (Array.isArray(updateData.container_lines)) {
    const activeLRs = await LR.find({
      booking: booking._id,
      status: { $ne: LR_STATUS.CANCELLED },
    }).select('_id lr_no booking_container_line_id containers').lean();

    const assignedCountBySize = {};
    for (const lr of activeLRs) {
      if (Array.isArray(lr.containers)) {
        for (const c of lr.containers) {
          const sz = c.container_size || '20 ft';
          assignedCountBySize[sz] = (assignedCountBySize[sz] || 0) + 1;
        }
      }
    }

    const newQtyBySize = {};
    for (const line of updateData.container_lines) {
      const sz = line.container_size || '20 ft';
      newQtyBySize[sz] = (newQtyBySize[sz] || 0) + (Number(line.quantity) || 1);
    }

    for (const [sz, assigned] of Object.entries(assignedCountBySize)) {
      const requested = newQtyBySize[sz] || 0;
      if (requested < assigned) {
        throw new ApiError(
          400,
          `Cannot reduce ${sz} container count to ${requested}. There are already ${assigned} ${sz} containers dispatched on active LRs.`,
          ERROR_CODES.CONTAINER_QUANTITY_REDUCTION_BLOCKED
        );
      }
    }

    const existingLineMap = new Map(
      (booking.container_lines || []).map((l) => [String(l._id), l])
    );

    // Protect explicitly allocated container rows from deletion
    const incomingIds = new Set(
      updateData.container_lines.map((l) => (l._id ? String(l._id) : null)).filter(Boolean)
    );
    for (const [oldId, oldLine] of existingLineMap.entries()) {
      const hasLinkedLR = oldLine.allocated_lr && activeLRs.some((lr) => String(lr._id) === String(oldLine.allocated_lr));
      if (hasLinkedLR && !incomingIds.has(oldId)) {
        throw new ApiError(
          400,
          `Container ${oldLine.container_no || ''} is already dispatched on LR #${oldLine.allocated_lr_no || ''}. Cancel the LR before deleting this row.`,
          ERROR_CODES.CONTAINER_QUANTITY_REDUCTION_BLOCKED
        );
      }
    }

    const remainingAssignedBySize = { ...assignedCountBySize };
    const mergedLines = updateData.container_lines.map((line) => {
      const isLoose = String(line.container_size || '').trim().toLowerCase() === 'loose';
      const rawCNo = isLoose ? '' : String(line.container_no || '').trim().toUpperCase();
      if (rawCNo) {
        const cCheck = validateIsoContainer(rawCNo);
        if (!cCheck.isValid) {
          throw new ApiError(400, `Invalid container '${rawCNo}': ${cCheck.error}`, ERROR_CODES.INVALID_ISO_CONTAINER);
        }
      }

      const prevLine = line._id ? existingLineMap.get(String(line._id)) : null;
      const sz = line.container_size || '20 ft';
      const qty = Math.max(1, Number(line.quantity) || 1);
      const isExplicitlyAllocated = Boolean(prevLine?.allocated_lr);
      let assignedForLine = prevLine?.assigned_quantity || 0;
      if (isExplicitlyAllocated) {
        assignedForLine = qty;
        if (remainingAssignedBySize[sz] > 0) remainingAssignedBySize[sz] = Math.max(0, remainingAssignedBySize[sz] - qty);
      } else {
        assignedForLine = Math.min(qty, remainingAssignedBySize[sz] || 0);
        remainingAssignedBySize[sz] = Math.max(0, (remainingAssignedBySize[sz] || 0) - assignedForLine);
      }

      return {
        ...(prevLine?._id ? { _id: prevLine._id } : {}),
        container_no: rawCNo,
        vehicle: line.vehicle || prevLine?.vehicle || null,
        vehicle_number: String(line.vehicle_number || '').trim().toUpperCase(),
        container_size: sz,
        container_type: line.container_type || 'Dry',
        max_gross_weight: Number(line.max_gross_weight) || 0,
        cargo_weight: Number(line.cargo_weight) || 0,
        cargo_weight_unit: line.cargo_weight_unit === 'KG' ? 'KG' : 'MT',
        allocation_status: isExplicitlyAllocated || assignedForLine >= qty ? 'Allocated' : 'Pending',
        allocated_lr: prevLine?.allocated_lr || null,
        allocated_lr_no: prevLine?.allocated_lr_no || '',
        repositioning_lr: prevLine?.repositioning_lr || null,
        repositioning_lr_no: prevLine?.repositioning_lr_no || '',
        container_validity_date: line.container_validity_date || booking.booking_validation_date || null,
        container_location: String(line.container_location ?? prevLine?.container_location ?? updateData.container_location ?? '').trim(),
        loose_length: line.loose_length !== '' && line.loose_length !== undefined && line.loose_length !== null ? Number(line.loose_length) : null,
        loose_width: line.loose_width !== '' && line.loose_width !== undefined && line.loose_width !== null ? Number(line.loose_width) : null,
        loose_height: line.loose_height !== '' && line.loose_height !== undefined && line.loose_height !== null ? Number(line.loose_height) : null,
        loose_dim_unit: ['cm', 'ft', 'm', 'in'].includes(line.loose_dim_unit) ? line.loose_dim_unit : 'ft',
        quantity: qty,
        container_category:
          line.container_category ||
          updateData.container_category ||
          (booking.operation_type === 'Export' || String(booking.book_type || '').toLowerCase().includes('repositioning') ? 'EX' : 'IMP'),
        payload_capacity: Number(line.payload_capacity) || 0,
        tare_weight: Number(line.tare_weight) || 0,
        assigned_quantity: assignedForLine,
      };
    });

    booking.container_lines = mergedLines;
    delete updateData.container_lines;
  }

  assertBookingIntegrityRules({
    bookingDate: updateData.booking_date !== undefined ? updateData.booking_date : booking.booking_date,
    validationDate: updateData.booking_validation_date !== undefined ? updateData.booking_validation_date : booking.booking_validation_date,
    containerLines: booking.container_lines,
  });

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
    'entry_date',
    'booking_date',
    'booking_validation_date',
    'mail_received_datetime',
    'shipping_line',
    'shipping_line_booking_ref_no',
    'mail_attachment_url',
    'customer',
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
    'job_no',
    'book_type',
    'operation_type',
    'commercial_doc_type',
    'commercial_doc_no',
    'commercial_doc_date',
    'sailing_date',
    'loading_date',
    'port',
    'pod',
    'particulars',
    'be_invoice_no',
    'declared_value',
    'container_status',
    'container_allocation_status',
    'container_category',
    'payload_capacity',
    'tare_weight',
    'container_no',
    'container_location',
    'container_size',
    'container_type',
    'seal_no',
    'shipping_line_seal_no',
    'e_seal_no',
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
    'factory_unit_number',
    'factory_unit_name',
    'factory_area_name',
    'factory_area_code',
    'factory_unit_address',
    'billing_mode',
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
    'billing_party',
    'billing_party_name',
    'billing_party_gstin',
    'billing_party_pan',
    'billing_party_address',
    'billing_party_state_code',
  ];

  for (const field of allowedDirectFields) {
    if (updateData[field] !== undefined) {
      booking[field] = updateData[field];
    }
  }

  booking.updated_by = userId;

  // Record amendment audit entry summarizing concrete changes
  const changedLabels = [];
  if (prevSnapshot.ref !== (booking.shipping_line_booking_ref_no || '')) changedLabels.push('Booking No');
  if (prevSnapshot.job_no !== (booking.job_no || '')) changedLabels.push('Job No');
  const nextValDate = booking.booking_validation_date ? new Date(booking.booking_validation_date).toISOString().split('T')[0] : '';
  if (prevSnapshot.validity !== nextValDate) changedLabels.push('Validity Date');
  if (prevSnapshot.port !== (booking.port || '')) changedLabels.push('POL');
  if (prevSnapshot.pod !== (booking.pod || '')) changedLabels.push('POD');
  if (prevSnapshot.seal !== (booking.shipping_line_seal_no || '')) changedLabels.push('Line Seal');
  if (prevSnapshot.e_seal !== (booking.e_seal_no || '')) changedLabels.push('E-Seal');
  if (prevSnapshot.consignor !== (booking.consignor || '')) changedLabels.push('Consignor');
  if (prevSnapshot.consignee !== (booking.consignee || '')) changedLabels.push('Consignee');
  const nextRows = (booking.container_lines || []).map((l) => `${l.container_no || '-'}:${l.vehicle_number || '-'}:${l.container_size}`).join('|');
  if (prevSnapshot.rows !== nextRows) changedLabels.push(`Containers (${(booking.container_lines || []).length})`);
  if (changedLabels.length > 0) {
    booking.amendment_history = [
      ...(Array.isArray(booking.amendment_history) ? booking.amendment_history : []),
      {
        edited_by: userId || null,
        edited_by_name: userName || 'User',
        edited_at: new Date(),
        summary: `Updated ${changedLabels.join(', ')}`,
      },
    ];
  }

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
  }).select('_id lr_no status lr_stage booking_container_line_id vehicle vehicle_number containers');

  if (booking.status === BOOKING_STATUS.DRAFT && activeLRs.length === 0) {
    return booking;
  }

  const primaryLRs = activeLRs.filter((lr) => lr.lr_stage !== 'Repositioning LR');
  const repoLRs = activeLRs.filter((lr) => lr.lr_stage === 'Repositioning LR');

  // Map explicit booking_container_line_id separately for Repositioning LR (Leg-1) and Final/Primary LR (Leg-2 / Full)
  const primaryLrByLineId = new Map();
  const repoLrByLineId = new Map();
  for (const lr of activeLRs) {
    if (!lr.booking_container_line_id) continue;
    const k = String(lr.booking_container_line_id);
    if (lr.lr_stage === 'Repositioning LR') {
      repoLrByLineId.set(k, lr);
    } else {
      primaryLrByLineId.set(k, lr);
    }
  }

  // Count unassigned/legacy LR containers by size (excluding explicitly line-linked LRs)
  const assignedBySize = {};

  const countContainersFor = (lrList) => {
    for (const lr of lrList) {
      if (lr.booking_container_line_id) continue; // handled explicitly above
      if (Array.isArray(lr.containers)) {
        for (const c of lr.containers) {
          const sz = c.container_size || '20 ft';
          assignedBySize[sz] = (assignedBySize[sz] || 0) + 1;
        }
      }
    }
  };

  if (primaryLRs.length > 0) {
    countContainersFor(primaryLRs);
    const primaryContNos = new Set(
      primaryLRs.flatMap((lr) => (lr.containers || []).map((c) => String(c.container_no || '').trim().toUpperCase()).filter(Boolean))
    );
    const unmatchedRepoLRs = repoLRs
      .filter((lr) => !lr.booking_container_line_id)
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

  const remainingBySize = { ...assignedBySize };
  let totalBookedQty = 0;
  let totalAssignedQty = 0;

  for (const line of booking.container_lines) {
    const qty = Number(line.quantity) || 1;
    totalBookedQty += qty;

    const lineKey = String(line._id);
    const explicitPrimaryLR = primaryLrByLineId.get(lineKey) || null;
    const explicitRepoLR = repoLrByLineId.get(lineKey) || null;

    if (explicitRepoLR) {
      line.repositioning_lr = explicitRepoLR._id;
      line.repositioning_lr_no = explicitRepoLR.lr_no || '';
    } else {
      line.repositioning_lr = null;
      line.repositioning_lr_no = '';
    }

    const explicitLR =
      explicitPrimaryLR ||
      (booking.book_type !== 'Empty Repositioning' ? explicitRepoLR : null);

    if (explicitLR) {
      line.allocation_status = 'Allocated';
      line.allocated_lr = explicitLR._id;
      line.allocated_lr_no = explicitLR.lr_no || '';
      line.assigned_quantity = qty;
      if (explicitLR.vehicle_number) {
        line.vehicle_number = explicitLR.vehicle_number;
      }
      if (explicitLR.vehicle) {
        line.vehicle = explicitLR.vehicle;
      }
      const c0 = explicitLR.containers?.[0];
      if (c0?.container_no && !line.container_no) {
        line.container_no = c0.container_no;
      }
    } else {
      const sz = line.container_size || '20 ft';
      const take = Math.min(qty, remainingBySize[sz] || 0);
      line.assigned_quantity = take;
      remainingBySize[sz] = Math.max(0, (remainingBySize[sz] || 0) - take);
      line.allocation_status = take >= qty ? 'Allocated' : 'Pending';
      if (line.allocation_status === 'Pending') {
        line.allocated_lr = null;
        line.allocated_lr_no = '';
        if (explicitRepoLR) {
          if (explicitRepoLR.vehicle_number && !line.vehicle_number) {
            line.vehicle_number = explicitRepoLR.vehicle_number;
          }
          if (explicitRepoLR.vehicle && !line.vehicle) {
            line.vehicle = explicitRepoLR.vehicle;
          }
          const c0 = explicitRepoLR.containers?.[0];
          if (c0?.container_no && !line.container_no) {
            line.container_no = c0.container_no;
          }
        }
      }
    }
    totalAssignedQty += (line.assigned_quantity || 0);
  }

  // Update status based on assignment and LR lifecycle
  // Rule (SRS 3.5):
  // - Completed: All planned movements completed and all LRs closed.
  // - In Progress: One or more LRs created (including standalone Repositioning Leg-1).
  // - Confirmed: Validated but no active LRs assigned yet.
  if (totalAssignedQty === 0 && repoLRs.length === 0) {
    booking.status = BOOKING_STATUS.CONFIRMED;
  } else if (totalAssignedQty >= totalBookedQty) {
    const allLRsClosed = activeLRs.length > 0 && activeLRs.every((lr) => lr.status === LR_STATUS.CLOSED);
    booking.status = allLRsClosed ? BOOKING_STATUS.COMPLETED : BOOKING_STATUS.IN_PROGRESS;
  } else {
    booking.status = BOOKING_STATUS.IN_PROGRESS;
  }

  if (totalAssignedQty > 0 || repoLRs.length > 0) {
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
    .populate({
      path: 'customer',
      select: 'name common_name customer_category code contact_person phone contact_no email address city state pincode gstin pan_no state_code tds opening_balance_db opening_balance_cr factory_addresses billing_mode billing_party billing_party_name billing_party_gstin billing_party_pan billing_party_address billing_party_state_code referred_by ref_company_name ref_person_name ref_type route_rules vehicle_owners',
      populate: [
        { path: 'referred_by', select: 'name code city gstin pan_no address state_code' },
        { path: 'billing_party', select: 'name code city gstin pan_no address state_code' },
      ],
    })
    .populate('billing_party', 'name code city gstin pan_no address state_code')
    .populate('consignor_id', 'name city state address gstin mobile factory_addresses billing_party billing_party_name')
    .populate('consignee_id', 'name city state address gstin mobile factory_addresses billing_party billing_party_name')
    .populate('shipping_line', 'name code')
    .populate('container_lines.vehicle', 'vehicle_number truck_size type ownership_mode owner_company owner_company_name transporter_name owner_customer owner_customer_name assigned_driver assigned_driver_name assigned_driver_mobile')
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
  const limit = Math.max(1, Math.min(1000, parseInt(pagination.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const query = {};

  // Filter by company (Multi-tenancy isolation)
  if (filters.company && mongoose.Types.ObjectId.isValid(filters.company)) {
    query.company = filters.company;
  }

  // Filter by status (case-insensitive and handles underscores e.g. IN_PROGRESS -> In Progress)
  if (filters.status && filters.status !== 'ALL') {
    const normalizedStatus = String(filters.status).replace(/_/g, ' ');
    query.status = safeRegex(normalizedStatus, 'i', { exact: true });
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
    query.transporter_name = safeRegex(filters.transporter_name);
  }
  if (filters.vehicle_number && filters.vehicle_number.trim()) {
    query.vehicle_number = safeRegex(filters.vehicle_number);
  }
  if (filters.container_no && filters.container_no.trim()) {
    query.container_no = safeRegex(filters.container_no);
  }
  if (filters.lr_no && filters.lr_no.trim()) {
    query.lr_no = safeRegex(filters.lr_no);
  }
  if (filters.fuel_pump && filters.fuel_pump.trim()) {
    query.fuel_pump = safeRegex(filters.fuel_pump);
  }

  // Search keyword across all key identifiers
  if (filters.search && filters.search.trim()) {
    const searchRegex = safeRegex(filters.search);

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
      { job_no: searchRegex },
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
      .populate({
        path: 'customer',
        select: 'name common_name customer_category code contact_person phone contact_no email address city state pincode gstin pan_no state_code tds opening_balance_db opening_balance_cr factory_addresses billing_mode billing_party billing_party_name billing_party_gstin billing_party_pan billing_party_address billing_party_state_code referred_by ref_company_name ref_person_name ref_type route_rules vehicle_owners',
        populate: [
          { path: 'referred_by', select: 'name code city gstin pan_no address state_code' },
          { path: 'billing_party', select: 'name code city gstin pan_no address state_code' },
        ],
      })
      .populate('billing_party', 'name code city gstin pan_no address state_code')
      .populate('consignor_id', 'name city state address gstin mobile factory_addresses billing_party billing_party_name')
      .populate('consignee_id', 'name city state address gstin mobile factory_addresses billing_party billing_party_name')
      .populate('shipping_line', 'name code')
      .populate('container_lines.vehicle', 'vehicle_number truck_size type ownership_mode owner_company owner_company_name transporter_name owner_customer owner_customer_name assigned_driver assigned_driver_name assigned_driver_mobile')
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
  normalizeObjectIdFields(lrData, [
    ...BOOKING_OPTIONAL_OBJECT_IDS,
    'customer',
    'booking_container_line_id',
    'vehicle_owner_company',
  ]);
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

  // 2. Prepare & validate container object (Supports Loose, Pending without number OR strict 4A+7N Allocated)
  const containerSize = lrData.container_size || lrData.containers?.[0]?.container_size || '20 ft';
  const isLooseCargo = containerSize === 'Loose' || String(lrData.book_type || booking.book_type || '').toLowerCase().includes('loose');
  const rawContainerNo = isLooseCargo ? '' : (lrData.container_no || lrData.containers?.[0]?.container_no || '').trim().toUpperCase();
  const requestedAllocStatus = lrData.container_allocation_status || lrData.containers?.[0]?.allocation_status;
  const isPendingAllocation = isLooseCargo || (!rawContainerNo && requestedAllocStatus === 'Pending');

  let containerNo = '';
  let allocationStatus = isLooseCargo ? 'Allocated' : 'Allocated';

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
    allocationStatus = isLooseCargo ? 'Allocated' : 'Pending';
  } else {
    throw new ApiError(
      400,
      'Container number is required (4 English letters + 7 digits, e.g. ABCD1234567). Mark status as Pending if container number is awaited.',
      ERROR_CODES.INVALID_ISO_CONTAINER
    );
  }

  // 2b. Duplicate allocation check against explicit Booking container row
  let resolvedLineId = lrData.booking_container_line_id || null;
  if (!resolvedLineId && containerNo && Array.isArray(booking.container_lines)) {
    const matchedLine = booking.container_lines.find(
      (l) =>
        String(l.container_no || '').trim().toUpperCase() === containerNo &&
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
        `This Booking container row is already dispatched on active LR #${existingLineLr.lr_no}. Select another Pending container.`,
        ERROR_CODES.CONTAINER_ALREADY_IN_USE
      );
    }
  }
  const containerType = lrData.container_type || lrData.containers?.[0]?.container_type || 'Dry';
  const containerCategory =
    lrData.container_category ||
    lrData.containers?.[0]?.container_category ||
    (String(lrData.container_status || '').toLowerCase() === 'empty' ? 'EX' : 'IMP');
  const payloadCap = Number(lrData.payload_capacity ?? lrData.containers?.[0]?.payload_capacity) || 0;
  const tareWt = Number(lrData.tare_weight ?? lrData.containers?.[0]?.tare_weight) || 0;
  const maxGrossWt = Number(lrData.max_gross_weight ?? lrData.containers?.[0]?.max_gross_weight) || 0;
  const cargoWtUnit = lrData.cargo_weight_unit || lrData.containers?.[0]?.cargo_weight_unit || 'MT';
  const looseLen = lrData.loose_length ?? lrData.containers?.[0]?.loose_length ?? null;
  const looseWid = lrData.loose_width ?? lrData.containers?.[0]?.loose_width ?? null;
  const looseHgt = lrData.loose_height ?? lrData.containers?.[0]?.loose_height ?? null;
  const looseDimUnit = lrData.loose_dim_unit || lrData.containers?.[0]?.loose_dim_unit || 'ft';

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
    max_gross_weight: maxGrossWt,
    seal_no: (lrData.shipping_line_seal_no || lrData.seal_no || lrData.containers?.[0]?.seal_no || booking.shipping_line_seal_no || booking.seal_no || '').trim().toUpperCase(),
    e_seal_no: eSealVal,
    cargo_weight: parseFloat(lrData.actual_weight) || null,
    cargo_weight_unit: cargoWtUnit,
    loose_length: looseLen !== '' && looseLen !== null && looseLen !== undefined ? Number(looseLen) : null,
    loose_width: looseWid !== '' && looseWid !== null && looseWid !== undefined ? Number(looseWid) : null,
    loose_height: looseHgt !== '' && looseHgt !== null && looseHgt !== undefined ? Number(looseHgt) : null,
    loose_dim_unit: looseDimUnit,
    packages_description: lrData.particulars || lrData.commodity || '',
  };

  const vehicleNumber = lrData.vehicle_number?.trim()?.toUpperCase() || 'UNASSIGNED';
  const driverName = lrData.driver_name?.trim() || '';
  const driverMobile = lrData.driver_mobile?.trim() || '';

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
  if (driverExpiry && isNaN(driverExpiry.getTime())) {
    driverExpiry = null;
  }

  // Evaluate non-blocking Vehicle / Owner / Driver KYC compliance + Vehicle Ownership / Dispatch Office snapshot
  const [kycEval, metaResolved] = await Promise.all([
    evaluateLrKycCompliance({
      vehicle: lrData.vehicle || null,
      vehicle_number: vehicleNumber,
      transporter_name: lrData.transporter_name || booking.transporter_name || '',
      driver: lrData.driver || null,
      driver_name: driverName,
      driver_mobile: driverMobile,
      driver_licence_number: driverLicense,
      driver_licence_expiry: driverExpiry,
    }),
    resolveLRVehicleAndOfficeMeta(lrData, userId),
  ]);

  const explicitLRDate = lrData.lr_date ? new Date(lrData.lr_date) : new Date();
  const explicitLoadingDate = lrData.loading_date ? new Date(lrData.loading_date) : explicitLRDate;

  // 3. Create LR document in MongoDB (atomic per-company LR sequence & independent LR Entry No when auto)
  const effectiveCompanyId = booking.company || lrData.company || null;
  const lrFinYear = lrData.financial_year?.trim() || booking.financial_year || getDefaultFinYearString();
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

  let resolvedCustomerId = booking.customer;
  let resolvedCustomerName = lrData.customer_name || 'Customer';
  if (lrData.customer && mongoose.Types.ObjectId.isValid(String(lrData.customer))) {
    const lrCustDoc = await CustomerMaster.findById(lrData.customer).select('_id name').lean();
    if (lrCustDoc) {
      resolvedCustomerId = lrCustDoc._id;
      resolvedCustomerName = lrCustDoc.name;
    }
  } else if (booking.customer && mongoose.Types.ObjectId.isValid(String(booking.customer)) && !lrData.customer_name) {
    const bkCustDoc = await CustomerMaster.findById(booking.customer).select('name').lean();
    if (bkCustDoc?.name) resolvedCustomerName = bkCustDoc.name;
  }

  const buildLRDocument = (resolvedLrNo) =>
    new LR({
      lr_no: resolvedLrNo,
      lr_entry_no,
      booking_container_line_id: resolvedLineId || null,
      job_no: (lrData.job_no !== undefined ? lrData.job_no : booking.job_no || '').trim().toUpperCase(),
      lr_date: explicitLRDate,
      loading_date: explicitLoadingDate,
      lr_category: lrData.lr_category || 'Standard',
      lr_stage: lrData.lr_stage || 'Full Round Trip',
      financial_year: lrData.financial_year?.trim() || booking.financial_year || '',
      book_type: lrData.book_type || booking.book_type || 'Container Export',
      operation_type: lrData.operation_type || booking.operation_type || 'Export',
      commercial_doc_type:
        (lrData.operation_type || booking.operation_type) === 'Import'
          ? 'BE'
          : (lrData.operation_type || booking.operation_type) === 'Domestic'
            ? 'DOM'
            : 'SB',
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
      max_gross_weight: maxGrossWt,
      loose_length: looseLen !== '' && looseLen !== null && looseLen !== undefined ? Number(looseLen) : null,
      loose_width: looseWid !== '' && looseWid !== null && looseWid !== undefined ? Number(looseWid) : null,
      loose_height: looseHgt !== '' && looseHgt !== null && looseHgt !== undefined ? Number(looseHgt) : null,
      loose_dim_unit: looseDimUnit,
      company: effectiveCompanyId,
      booking: booking._id,
      booking_no: booking.booking_no,
      customer: resolvedCustomerId,
      customer_name: resolvedCustomerName,
      shipping_line: booking.shipping_line || null,
      shipping_line_name: lrData.shipping_line_name || '',
      consignor: lrData.consignor || booking.consignor || lrData.customer_name || 'Shipper',
      consignor_id: lrData.consignor_id || booking.consignor_id || null,
      consignor_address: lrData.consignor_address ?? booking.consignor_address ?? '',
      consignor_city: lrData.consignor_city ?? booking.consignor_city ?? '',
      consignor_state: lrData.consignor_state ?? booking.consignor_state ?? '',
      consignor_gstin: lrData.consignor_gstin ?? booking.consignor_gstin ?? '',
      consignor_mobile: lrData.consignor_mobile ?? booking.consignor_mobile ?? '',
      consignee: lrData.consignee || booking.consignee || lrData.customer_name || 'Self',
      consignee_id: lrData.consignee_id || booking.consignee_id || null,
      consignee_address: lrData.consignee_address ?? booking.consignee_address ?? '',
      consignee_city: lrData.consignee_city ?? booking.consignee_city ?? '',
      consignee_state: lrData.consignee_state ?? booking.consignee_state ?? '',
      consignee_gstin: lrData.consignee_gstin ?? booking.consignee_gstin ?? '',
      consignee_mobile: lrData.consignee_mobile ?? booking.consignee_mobile ?? '',
      factory_unit_number: lrData.factory_unit_number ?? booking.factory_unit_number ?? '',
      factory_unit_name: lrData.factory_unit_name ?? booking.factory_unit_name ?? '',
      factory_area_name: lrData.factory_area_name ?? booking.factory_area_name ?? '',
      factory_area_code: lrData.factory_area_code ?? booking.factory_area_code ?? '',
      factory_unit_address: lrData.factory_unit_address ?? booking.factory_unit_address ?? '',
      billing_mode: lrData.billing_mode || booking.billing_mode || 'DIRECT',
      billing_party: lrData.billing_party !== undefined ? (lrData.billing_party || null) : (booking.billing_party || null),
      billing_party_name: lrData.billing_party_name ?? booking.billing_party_name ?? '',
      billing_party_gstin: lrData.billing_party_gstin ?? booking.billing_party_gstin ?? '',
      billing_party_pan: lrData.billing_party_pan ?? booking.billing_party_pan ?? '',
      billing_party_address: lrData.billing_party_address ?? booking.billing_party_address ?? '',
      billing_party_state_code: lrData.billing_party_state_code ?? booking.billing_party_state_code ?? '',

      vehicle_type: metaResolved.vehicleOwnershipMeta.vehicle_type,
      vehicle_ownership_snapshot: metaResolved.vehicleOwnershipMeta.vehicle_ownership_snapshot,
      vehicle_owner_company: metaResolved.vehicleOwnershipMeta.vehicle_owner_company,
      vehicle_owner_company_name: metaResolved.vehicleOwnershipMeta.vehicle_owner_company_name,
      dispatch_office: metaResolved.vehicleOwnershipMeta.dispatch_office,
      dispatch_office_name: metaResolved.vehicleOwnershipMeta.dispatch_office_name,
      vehicle: lrData.vehicle || kycEval.vehicleId || null,
      vehicle_number: vehicleNumber,
      truck_size: lrData.truck_size || containerSize || '20 ft',
      transporter_name: lrData.transporter_name || booking.transporter_name || '',

      driver: lrData.driver || null,
      driver_name: driverName,
      driver_mobile: driverMobile,
      driver_licence_number: driverLicense,
      driver_licence_expiry: driverExpiry,
      driver_pilot_name: String(lrData.driver_pilot_name || '').trim(),
      driver_pilot_mobile: String(lrData.driver_pilot_mobile || '').trim(),
      kyc_incomplete: kycEval.kyc_incomplete,
      kyc_missing_items: kycEval.kyc_missing_items,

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
      fuel_entries: Array.isArray(lrData.fuel_entries) ? lrData.fuel_entries : [],
      balance_freight: parseFloat(lrData.balance_freight) || 0,

      detention_days: parseFloat(lrData.detention_days) || 0,
      detention_rate_per_day: parseFloat(lrData.detention_rate_per_day) || 0,
      detention_charge: parseFloat(lrData.detention_charge) || 0,
      extra_charge: parseFloat(lrData.extra_charge) || 0,
      loading_charge: parseFloat(lrData.loading_charge) || 0,
      loading_unloading_location: String(lrData.loading_unloading_location || '').trim(),
      handling_charge: parseFloat(lrData.handling_charge) || 0,
      washing_charge: parseFloat(lrData.washing_charge) || 0,
      weighment_charge: parseFloat(lrData.weighment_charge) || 0,
      repair_charge: parseFloat(lrData.repair_charge) || 0,
      kb_amount: parseFloat(lrData.kb_amount) || 0,
      hire_charge: parseFloat(lrData.hire_charge) || 0,
      expense_paid_by: lrData.expense_paid_by || undefined,
      expense_payment_modes: lrData.expense_payment_modes || undefined,
      expense_offices: lrData.expense_offices || undefined,
      expense_yards: lrData.expense_yards || undefined,
      expense_yard_ids: lrData.expense_yard_ids || undefined,
      sales_billing: lrData.sales_billing || undefined,
      other_expenses: Array.isArray(lrData.other_expenses) ? lrData.other_expenses : [],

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

  // Sync container line assignments & Financial Ledgers (Office Cashbook / Yard PD)
  await syncBookingContainerAssignments(booking._id);
  await syncLRFinancialLedgers(savedLR, metaResolved.actorUser).catch((e) =>
    console.warn('Ledger sync warning on addLRToBooking:', e.message)
  );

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
