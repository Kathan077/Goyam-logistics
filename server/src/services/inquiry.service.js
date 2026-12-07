import mongoose from 'mongoose';
import { Inquiry } from '../models/Inquiry.model.js';
import { CustomerMaster } from '../models/CustomerMaster.model.js';
import { Company } from '../models/Company.model.js';
import bookingService from './booking.service.js';
import {
  getNextQuotationNumber,
  peekNextQuotationNumber,
  isAutoSequenceInput,
  saveWithAutoSequenceRetry,
} from './numberSequence.service.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { INQUIRY_STATUSES } from '../constants/statuses.js';
import { safeRegex } from '../utils/regexHelper.js';

const normalizeContainerLines = (lines = [], fallback = {}) => {
  if (!Array.isArray(lines) || lines.length === 0) {
    const rawSize = fallback.container_size || '20 ft';
    const isLoose = Boolean(fallback.is_loose || rawSize === 'Loose');
    return [
      {
        container_size: rawSize,
        custom_size: fallback.custom_size || '',
        container_type: fallback.container_type || 'Dry',
        container_category: fallback.container_category || 'IMP',
        quantity: Number(fallback.container_quantity) || 1,
        is_loose: isLoose,
        length: Number(fallback.cargo_length) || 0,
        width: Number(fallback.cargo_width) || 0,
        height: Number(fallback.cargo_height) || 0,
        dimension_unit: fallback.dimension_unit || 'ft',
        weight_mt: Number(fallback.cargo_weight_mt) || 0,
        cargo_description: fallback.commodity || '',
      },
    ];
  }
  return lines.map((r) => {
    const size = String(r.container_size || '20 ft').trim();
    const isLoose = Boolean(r.is_loose || size.toLowerCase() === 'loose');
    return {
      container_size: size,
      custom_size: String(r.custom_size || '').trim(),
      container_type: String(r.container_type || 'Dry').trim(),
      container_category: r.container_category || 'IMP',
      quantity: Math.max(1, parseInt(r.quantity, 10) || 1),
      is_loose: isLoose,
      length: Number(r.length) || 0,
      width: Number(r.width) || 0,
      height: Number(r.height) || 0,
      dimension_unit: r.dimension_unit || fallback.dimension_unit || 'ft',
      weight_mt: Number(r.weight_mt) || 0,
      cargo_description: String(r.cargo_description || '').trim(),
    };
  });
};

const normalizeCharges = (charges = []) => {
  if (!Array.isArray(charges)) return [];
  return charges
    .map((c) => {
      const chargeType = String(c.charge_type || '').trim();
      const customLabel = String(c.custom_charge_label || '').trim();
      const amt = Number(c.amount) || 0;
      const qty = Number(c.quantity) || 1;
      const rate = Number(c.rate) || amt;
      const resolvedAmt = amt > 0 ? amt : Math.round(qty * rate * 100) / 100;
      return {
        charge_type: chargeType || 'Basic Freight / Transportation',
        custom_charge_label: customLabel,
        charge_basis: String(c.charge_basis || 'Per Trip').trim(),
        quantity: qty,
        rate,
        amount: resolvedAmt,
        remarks: String(c.remarks || '').trim(),
      };
    })
    .filter((c) => c.charge_type || c.custom_charge_label || c.amount > 0);
};

const resolveRouteObjectId = (val) =>
  val && mongoose.Types.ObjectId.isValid(String(val)) ? new mongoose.Types.ObjectId(String(val)) : null;

const resolveCustomerSnapshot = async (customerId, fallbackName, companyId) => {
  if (!customerId || !mongoose.Types.ObjectId.isValid(String(customerId))) {
    return {
      customer: null,
      customer_name: (fallbackName || '').trim(),
    };
  }
  const cust = await CustomerMaster.findById(customerId).select('_id name company').lean();
  if (!cust) {
    throw ApiError.badRequest('Selected customer record was not found.', ERROR_CODES.MASTER_NOT_FOUND);
  }
  if (companyId && cust.company.toString() !== companyId.toString()) {
    throw ApiError.badRequest('Selected customer does not belong to the active company.', ERROR_CODES.VALIDATION_ERROR);
  }
  return {
    customer: cust._id,
    customer_name: (fallbackName || '').trim() || cust.name,
  };
};

export const getNextQuotationPreview = async (companyId = null) => {
  const next_quotation_no = await peekNextQuotationNumber(companyId);
  return { next_quotation_no };
};

export const createInquiry = async (data, userId) => {
  const { customer, customer_name } = await resolveCustomerSnapshot(
    data.customer,
    data.customer_name || data.source_name,
    data.company
  );

  if (!customer_name) {
    throw ApiError.badRequest('Customer / Client or Party name is required.', ERROR_CODES.VALIDATION_ERROR);
  }

  const normalizedLines = normalizeContainerLines(data.container_lines, data);
  const normalizedCharges = normalizeCharges(data.charges);
  const sumCharges = normalizedCharges.reduce((s, c) => s + (Number(c.amount) || 0), 0);
  const effectiveQuote = normalizedCharges.length > 0 ? Math.round(sumCharges * 100) / 100 : parseFloat(data.rate_quoted) || 0;

  const manualCode = !isAutoSequenceInput(data.quotation_no || data.inquiry_no)
    ? String(data.quotation_no || data.inquiry_no).trim().toUpperCase()
    : '';

  if (manualCode) {
    const existing = await Inquiry.findOne({ $or: [{ quotation_no: manualCode }, { inquiry_no: manualCode }] })
      .select('_id')
      .lean();
    if (existing) {
      throw ApiError.conflict(`Quotation number '${manualCode}' already exists.`);
    }
  }

  const emptyStart = String(data.empty_start_location || '').trim();
  const emptyPickup = String(data.empty_container_pickup_location || '').trim();
  const loadedPickup = String(data.loaded_pickup_location || data.pickup_location || '').trim();
  const loadedDrop = String(data.loaded_container_drop_location || data.drop_location || '').trim();

  const buildDoc = (resolvedCode) =>
    new Inquiry({
      quotation_no: resolvedCode,
      inquiry_no: resolvedCode,
      inquiry_date: data.inquiry_date || new Date(),
      financial_year: data.financial_year?.trim() || '',
      company: data.company,
      inquiry_source: data.inquiry_source,
      source_entity_type: data.source_entity_type?.trim() || '',
      source_name: data.source_name?.trim() || '',
      source_mobile: data.source_mobile?.trim() || data.source_contact?.trim() || '',
      source_contact: data.source_contact?.trim() || data.source_mobile?.trim() || '',
      source_state: data.source_state?.trim() || '',
      source_city: data.source_city?.trim() || '',
      customer,
      customer_name,
      customer_mobile: data.customer_mobile?.trim() || '',
      customer_state: data.customer_state?.trim() || '',
      customer_city: data.customer_city?.trim() || '',
      operation_type: data.operation_type || 'Export',
      gauge_type: data.gauge_type || 'In-Gauge',
      container_lines: normalizedLines,
      dimension_unit: data.dimension_unit || normalizedLines[0]?.dimension_unit || 'ft',
      cargo_length: Number(data.cargo_length) || normalizedLines[0]?.length || 0,
      cargo_width: Number(data.cargo_width) || normalizedLines[0]?.width || 0,
      cargo_height: Number(data.cargo_height) || normalizedLines[0]?.height || 0,
      cargo_weight_mt: Number(data.cargo_weight_mt) || normalizedLines.reduce((s, r) => s + (Number(r.weight_mt) || 0), 0),
      selected_route_id: resolveRouteObjectId(data.selected_route_id),
      empty_start_location: emptyStart,
      empty_container_pickup_location: emptyPickup,
      loaded_pickup_location: loadedPickup,
      loaded_container_drop_location: loadedDrop,
      pickup_locations: Array.isArray(data.pickup_locations) ? data.pickup_locations : [],
      drop_locations: Array.isArray(data.drop_locations) ? data.drop_locations : [],
      pickup_location: loadedPickup || emptyPickup || emptyStart || '',
      drop_location: loadedDrop || '',
      total_distance_km: Number(data.total_distance_km) || 0,
      toll_expense: Number(data.toll_expense) || 0,
      commodity: data.commodity?.trim() || '',
      charges: normalizedCharges,
      total_charges: effectiveQuote,
      rate_quoted: effectiveQuote,
      status: data.status || INQUIRY_STATUSES.OPEN,
      remarks: data.remarks?.trim() || '',
      created_by: userId || null,
    });

  const saved = manualCode
    ? await buildDoc(manualCode).save()
    : await saveWithAutoSequenceRetry({
        buildDocument: buildDoc,
        generateNextFn: () => getNextQuotationNumber(data.company),
        uniqueField: 'quotation_no',
      });

  return await Inquiry.findById(saved._id)
    .populate('customer', 'name common_name code city state phone contact_no gstin')
    .populate('created_by', 'name email');
};

export const getInquiries = async (filters = {}, pagination = {}) => {
  const query = {};
  if (filters.company && mongoose.Types.ObjectId.isValid(filters.company)) {
    query.company = new mongoose.Types.ObjectId(filters.company);
  }
  if (filters.inquiry_source && filters.inquiry_source !== 'ALL') {
    query.inquiry_source = filters.inquiry_source;
  }
  if (filters.status && filters.status !== 'ALL') {
    query.status = filters.status;
  }
  if (filters.operation_type && filters.operation_type !== 'ALL') {
    query.operation_type = filters.operation_type;
  }
  if (filters.financial_year && filters.financial_year !== 'ALL') {
    query.financial_year = filters.financial_year;
  }

  if (filters.gauge_type && filters.gauge_type !== 'ALL') {
    query.gauge_type = filters.gauge_type;
  }

  if (filters.search && filters.search.trim()) {
    const regex = safeRegex(filters.search);
    query.$or = [
      { quotation_no: regex },
      { inquiry_no: regex },
      { customer_name: regex },
      { customer_mobile: regex },
      { source_name: regex },
      { source_mobile: regex },
      { source_contact: regex },
      { source_state: regex },
      { empty_start_location: regex },
      { empty_container_pickup_location: regex },
      { loaded_pickup_location: regex },
      { loaded_container_drop_location: regex },
      { pickup_location: regex },
      { drop_location: regex },
      { commodity: regex },
      { linked_booking_no: regex },
    ];
  }

  const page = Math.max(1, parseInt(pagination.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(pagination.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Inquiry.find(query)
      .populate('customer', 'name code city phone')
      .populate('linked_booking', 'booking_no status')
      .populate('created_by', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Inquiry.countDocuments(query),
  ]);

  return {
    items,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  };
};

export const getInquiryStats = async (companyId) => {
  const match = {};
  if (companyId && mongoose.Types.ObjectId.isValid(companyId)) {
    match.company = new mongoose.Types.ObjectId(companyId);
  }

  const [total, open, quoted, converted, closed, chaCount, forwarderCount, directCount, otherCount] = await Promise.all([
    Inquiry.countDocuments(match),
    Inquiry.countDocuments({ ...match, status: INQUIRY_STATUSES.OPEN }),
    Inquiry.countDocuments({ ...match, status: INQUIRY_STATUSES.QUOTED }),
    Inquiry.countDocuments({ ...match, status: INQUIRY_STATUSES.CONVERTED }),
    Inquiry.countDocuments({ ...match, status: INQUIRY_STATUSES.CLOSED }),
    Inquiry.countDocuments({ ...match, inquiry_source: 'CHA' }),
    Inquiry.countDocuments({ ...match, inquiry_source: 'Forwarder' }),
    Inquiry.countDocuments({ ...match, inquiry_source: 'Direct Customer' }),
    Inquiry.countDocuments({ ...match, inquiry_source: 'Other Entity' }),
  ]);

  return { total, open, quoted, converted, closed, chaCount, forwarderCount, directCount, otherCount };
};

export const getInquiryById = async (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest('Invalid inquiry ID format.');
  }
  const doc = await Inquiry.findById(id)
    .populate('customer', 'name code city phone email')
    .populate('linked_booking', 'booking_no status operation_type financial_year')
    .populate('created_by', 'name email');
  if (!doc) {
    throw ApiError.notFound('Inquiry record not found.');
  }
  return doc;
};

export const updateInquiry = async (id, data) => {
  const inquiry = await getInquiryById(id);

  if (data.customer !== undefined || data.customer_name !== undefined) {
    const resolved = await resolveCustomerSnapshot(
      data.customer !== undefined ? data.customer : inquiry.customer?._id || inquiry.customer,
      data.customer_name !== undefined ? data.customer_name : inquiry.customer_name,
      inquiry.company
    );
    inquiry.customer = resolved.customer;
    if (resolved.customer_name) {
      inquiry.customer_name = resolved.customer_name;
    }
  }

  const directFields = [
    'quotation_no',
    'inquiry_date',
    'financial_year',
    'inquiry_source',
    'source_entity_type',
    'source_name',
    'source_mobile',
    'source_contact',
    'source_state',
    'source_city',
    'customer_mobile',
    'customer_state',
    'customer_city',
    'operation_type',
    'gauge_type',
    'container_size',
    'container_type',
    'container_category',
    'container_quantity',
    'is_loose',
    'dimension_unit',
    'cargo_length',
    'cargo_width',
    'cargo_height',
    'cargo_weight_mt',
    'empty_start_location',
    'empty_container_pickup_location',
    'loaded_pickup_location',
    'loaded_container_drop_location',
    'pickup_locations',
    'drop_locations',
    'pickup_location',
    'drop_location',
    'total_distance_km',
    'toll_expense',
    'commodity',
    'rate_quoted',
    'rate_valid_from',
    'rate_valid_to',
    'is_active_rate_card',
    'rate_revision_reason',
    'status',
    'remarks',
  ];

  for (const field of directFields) {
    if (data[field] !== undefined) {
      inquiry[field] = data[field];
    }
  }
  if (data.selected_route_id !== undefined) {
    inquiry.selected_route_id = resolveRouteObjectId(data.selected_route_id);
  }
  if (data.container_lines !== undefined) {
    inquiry.container_lines = normalizeContainerLines(data.container_lines, data);
  }
  if (data.charges !== undefined) {
    inquiry.charges = normalizeCharges(data.charges);
  }
  if (data.loaded_pickup_location || data.empty_container_pickup_location || data.empty_start_location) {
    inquiry.pickup_location = data.loaded_pickup_location || data.empty_container_pickup_location || data.empty_start_location || inquiry.pickup_location;
  }
  if (data.loaded_container_drop_location) {
    inquiry.drop_location = data.loaded_container_drop_location;
  }

  await inquiry.save();
  return await getInquiryById(inquiry._id);
};

export const deleteInquiry = async (id) => {
  const inquiry = await getInquiryById(id);
  if (inquiry.status === INQUIRY_STATUSES.CONVERTED && inquiry.linked_booking) {
    throw ApiError.badRequest('Converted inquiry linked to a Booking cannot be deleted.');
  }
  await Inquiry.deleteOne({ _id: inquiry._id });
  return { deletedId: inquiry._id };
};

export const convertToBooking = async (id, extraData = {}, userId) => {
  const inquiry = await getInquiryById(id);
  if (inquiry.status === INQUIRY_STATUSES.CONVERTED && inquiry.linked_booking) {
    throw ApiError.conflict(`Inquiry ${inquiry.inquiry_no} is already converted to Booking ${inquiry.linked_booking_no}.`);
  }

  const customerId = extraData.customer || inquiry.customer?._id || inquiry.customer;
  if (!customerId) {
    throw ApiError.badRequest('Please select a Customer Master account before converting this inquiry to a Booking.');
  }
  const opType = extraData.operation_type || inquiry.operation_type || 'Export';
  const shippingLineId = extraData.shipping_line || null;
  if (opType !== 'Domestic' && !shippingLineId) {
    throw ApiError.badRequest('Please select a Shipping Line before converting this EXIM inquiry to a Booking.');
  }
  const mappedContainerLines =
    Array.isArray(inquiry.container_lines) && inquiry.container_lines.length > 0
      ? inquiry.container_lines.map((line) => ({
          container_size: line.container_size === 'Other' && line.custom_size ? line.custom_size : (line.container_size || '20 ft'),
          container_type: line.container_type || 'Dry',
          quantity: Number(line.quantity) || 1,
          container_category: line.container_category || inquiry.container_category || 'IMP',
        }))
      : [
          {
            container_size: inquiry.container_size || '20 ft',
            container_type: inquiry.container_type || 'Dry',
            quantity: Number(inquiry.container_quantity) || 1,
            container_category: inquiry.container_category || 'IMP',
          },
        ];

  const mappedChargesBreakdown =
    Array.isArray(inquiry.charges) && inquiry.charges.length > 0
      ? inquiry.charges.map((c) => ({
          expense_head:
            c.charge_type === 'Other' && c.custom_charge_label
              ? c.custom_charge_label
              : c.charge_type || 'Freight Charge',
          amount: Number(c.amount) || 0,
          remarks: c.remarks || c.charge_basis || '',
        }))
      : [];

  const dimText =
    (Number(inquiry.cargo_length) || 0) > 0 || (Number(inquiry.cargo_width) || 0) > 0 || (Number(inquiry.cargo_height) || 0) > 0
      ? ` | Dim: ${inquiry.cargo_length || 0}×${inquiry.cargo_width || 0}×${inquiry.cargo_height || 0} ${inquiry.dimension_unit || 'ft'}`
      : '';

  const bookingPayload = {
    company: inquiry.company,
    customer: customerId.toString(),
    shipping_line: shippingLineId ? shippingLineId.toString() : null,
    financial_year: extraData.financial_year || inquiry.financial_year || '',
    operation_type: opType,
    commercial_doc_type: opType === 'Import' ? 'BE' : opType === 'Domestic' ? 'DOM' : 'SB',
    container_allocation_status: 'Pending',
    container_category: inquiry.container_category || 'IMP',
    selected_route_id: inquiry.selected_route_id || null,
    empty_start_location: extraData.empty_start_location || inquiry.empty_start_location || inquiry.pickup_location || 'Yard',
    empty_container_pickup_location: extraData.empty_container_pickup_location || inquiry.empty_container_pickup_location || inquiry.pickup_location || 'Yard',
    loaded_pickup_location: extraData.loaded_pickup_location || inquiry.loaded_pickup_location || inquiry.pickup_location || 'Factory',
    loaded_container_drop_location: extraData.loaded_container_drop_location || inquiry.loaded_container_drop_location || inquiry.drop_location || 'Port Terminal',
    pickup_locations: inquiry.pickup_locations || [],
    drop_locations: inquiry.drop_locations || [],
    pickup_location: extraData.pickup_location || inquiry.loaded_pickup_location || inquiry.pickup_location || 'Mundra Port CFS',
    loading_location: extraData.loading_location || inquiry.loaded_pickup_location || inquiry.drop_location || 'Customer Destination',
    destination: extraData.destination || inquiry.loaded_container_drop_location || inquiry.drop_location || 'Destination Yard',
    total_distance_km: Number(inquiry.total_distance_km) || 0,
    toll_expense: Number(inquiry.toll_expense) || 0,
    commodity: extraData.commodity || inquiry.commodity || '',
    truck_freight: parseFloat(extraData.truck_freight) || inquiry.total_charges || inquiry.rate_quoted || 0,
    charges_breakdown: mappedChargesBreakdown,
    remarks: `[Converted from ${inquiry.quotation_no || inquiry.inquiry_no} | Source: ${inquiry.inquiry_source}${inquiry.source_name ? ` (${inquiry.source_name})` : ''} | ${inquiry.gauge_type || 'In-Gauge'}${dimText}] ${extraData.remarks || inquiry.remarks || ''}`.trim(),
    status: extraData.status || 'Confirmed',
    container_lines: mappedContainerLines,
  };

  const { booking } = await bookingService.createBooking(bookingPayload, userId);

  inquiry.status = INQUIRY_STATUSES.CONVERTED;
  inquiry.linked_booking = booking._id;
  inquiry.linked_booking_no = booking.booking_no;
  if (booking.customer) {
    inquiry.customer = booking.customer._id || booking.customer;
  }
  await inquiry.save();

  const updatedInquiry = await getInquiryById(inquiry._id);
  return { inquiry: updatedInquiry, booking };
};

export const getInquiryCompanyDoc = async (companyId) => {
  if (!companyId || !mongoose.Types.ObjectId.isValid(String(companyId))) return null;
  return await Company.findById(companyId).lean();
};

export default {
  getNextQuotationPreview,
  getInquiryCompanyDoc,
  createInquiry,
  getInquiries,
  getInquiryStats,
  getInquiryById,
  updateInquiry,
  deleteInquiry,
  convertToBooking,
};

