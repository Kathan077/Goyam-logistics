import mongoose from 'mongoose';
import { Inquiry } from '../models/Inquiry.model.js';
import { CustomerMaster } from '../models/CustomerMaster.model.js';
import bookingService from './booking.service.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { INQUIRY_STATUSES } from '../constants/statuses.js';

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

export const createInquiry = async (data, userId) => {
  const { customer, customer_name } = await resolveCustomerSnapshot(
    data.customer,
    data.customer_name,
    data.company
  );

  if (!customer_name) {
    throw ApiError.badRequest('Customer / Client name is required.', ERROR_CODES.VALIDATION_ERROR);
  }

  const inquiry = await Inquiry.create({
    inquiry_no: data.inquiry_no ? String(data.inquiry_no).trim().toUpperCase() : undefined,
    inquiry_date: data.inquiry_date || new Date(),
    financial_year: data.financial_year?.trim() || '',
    company: data.company,
    inquiry_source: data.inquiry_source,
    source_name: data.source_name?.trim() || '',
    source_contact: data.source_contact?.trim() || '',
    customer,
    customer_name,
    operation_type: data.operation_type || 'Export',
    container_size: data.container_size || '20 ft',
    container_type: data.container_type || 'Dry',
    container_category: data.container_category || 'IMP',
    container_quantity: Number(data.container_quantity) || 1,
    pickup_location: data.pickup_location?.trim() || '',
    drop_location: data.drop_location?.trim() || '',
    commodity: data.commodity?.trim() || '',
    rate_quoted: parseFloat(data.rate_quoted) || 0,
    status: data.status || INQUIRY_STATUSES.OPEN,
    remarks: data.remarks?.trim() || '',
    created_by: userId || null,
  });

  return await Inquiry.findById(inquiry._id)
    .populate('customer', 'name code city phone')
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

  if (filters.search && filters.search.trim()) {
    const regex = new RegExp(filters.search.trim(), 'i');
    query.$or = [
      { inquiry_no: regex },
      { customer_name: regex },
      { source_name: regex },
      { source_contact: regex },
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

  const [total, open, quoted, converted, closed, chaCount, forwarderCount] = await Promise.all([
    Inquiry.countDocuments(match),
    Inquiry.countDocuments({ ...match, status: INQUIRY_STATUSES.OPEN }),
    Inquiry.countDocuments({ ...match, status: INQUIRY_STATUSES.QUOTED }),
    Inquiry.countDocuments({ ...match, status: INQUIRY_STATUSES.CONVERTED }),
    Inquiry.countDocuments({ ...match, status: INQUIRY_STATUSES.CLOSED }),
    Inquiry.countDocuments({ ...match, inquiry_source: 'CHA' }),
    Inquiry.countDocuments({ ...match, inquiry_source: 'Forwarder' }),
  ]);

  return { total, open, quoted, converted, closed, chaCount, forwarderCount };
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
    'inquiry_date',
    'financial_year',
    'inquiry_source',
    'source_name',
    'source_contact',
    'operation_type',
    'container_size',
    'container_type',
    'container_category',
    'container_quantity',
    'pickup_location',
    'drop_location',
    'commodity',
    'rate_quoted',
    'status',
    'remarks',
  ];

  for (const field of directFields) {
    if (data[field] !== undefined) {
      inquiry[field] = data[field];
    }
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
  const shippingLineId = extraData.shipping_line;
  if (!shippingLineId) {
    throw ApiError.badRequest('Please select a Shipping Line before converting this inquiry to a Booking.');
  }

  const opType = extraData.operation_type || inquiry.operation_type || 'Export';
  const bookingPayload = {
    company: inquiry.company,
    customer: customerId.toString(),
    shipping_line: shippingLineId.toString(),
    financial_year: extraData.financial_year || inquiry.financial_year || '',
    operation_type: opType,
    commercial_doc_type: opType === 'Import' ? 'BE' : 'SB',
    container_allocation_status: 'Pending',
    container_category: inquiry.container_category || 'IMP',
    pickup_location: extraData.pickup_location || inquiry.pickup_location || 'Mundra Port CFS',
    loading_location: extraData.loading_location || inquiry.drop_location || 'Customer Destination',
    destination: extraData.destination || inquiry.drop_location || 'Destination Yard',
    commodity: extraData.commodity || inquiry.commodity || '',
    truck_freight: parseFloat(extraData.truck_freight) || inquiry.rate_quoted || 0,
    remarks: `[Converted from ${inquiry.inquiry_no} | Source: ${inquiry.inquiry_source}${inquiry.source_name ? ` (${inquiry.source_name})` : ''}] ${extraData.remarks || inquiry.remarks || ''}`.trim(),
    status: extraData.status || 'Confirmed',
    container_lines: [
      {
        container_size: inquiry.container_size || '20 ft',
        container_type: inquiry.container_type || 'Dry',
        quantity: Number(inquiry.container_quantity) || 1,
        container_category: inquiry.container_category || 'IMP',
      },
    ],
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

export default {
  createInquiry,
  getInquiries,
  getInquiryStats,
  getInquiryById,
  updateInquiry,
  deleteInquiry,
  convertToBooking,
};

