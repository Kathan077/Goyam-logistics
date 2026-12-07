import mongoose from 'mongoose';
import { Purchase } from '../models/Purchase.model.js';
import { ApiError } from '../utils/customError.js';
import { safeRegex } from '../utils/regexHelper.js';

export const createPurchase = async (data, userId) => {
  const purchase = await Purchase.create({
    purchase_date: data.purchase_date || new Date(),
    financial_year: data.financial_year?.trim() || '',
    company: data.company,
    vendor_name: data.vendor_name.trim(),
    vendor_gstin: data.vendor_gstin?.trim().toUpperCase() || '',
    vendor_phone: data.vendor_phone?.trim() || '',
    bill_no: data.bill_no?.trim().toUpperCase() || '',
    bill_date: data.bill_date || null,
    category: data.category || 'Spare Parts',
    vehicle_number: data.vehicle_number?.trim().toUpperCase() || '',
    items: Array.isArray(data.items) ? data.items : [],
    total_amount: parseFloat(data.total_amount) || 0,
    paid_amount: parseFloat(data.paid_amount) || 0,
    payment_status: data.payment_status || 'Pending',
    remarks: data.remarks?.trim() || '',
    created_by: userId || null,
  });

  return await Purchase.findById(purchase._id).populate('created_by', 'name email');
};

export const getPurchases = async (filters = {}, pagination = {}) => {
  const query = {};
  if (filters.company && mongoose.Types.ObjectId.isValid(filters.company)) {
    query.company = new mongoose.Types.ObjectId(filters.company);
  }
  if (filters.category && filters.category !== 'ALL') {
    query.category = filters.category;
  }
  if (filters.payment_status && filters.payment_status !== 'ALL') {
    query.payment_status = filters.payment_status;
  }
  if (filters.financial_year && filters.financial_year !== 'ALL') {
    query.financial_year = filters.financial_year;
  }

  if (filters.search && filters.search.trim()) {
    const regex = safeRegex(filters.search);
    query.$or = [
      { purchase_no: regex },
      { vendor_name: regex },
      { vendor_gstin: regex },
      { bill_no: regex },
      { vehicle_number: regex },
      { category: regex },
      { 'items.item_name': regex },
    ];
  }

  const page = Math.max(1, parseInt(pagination.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(pagination.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Purchase.find(query)
      .populate('created_by', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Purchase.countDocuments(query),
  ]);

  return {
    items,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  };
};

export const getPurchaseStats = async (companyId) => {
  const match = {};
  if (companyId && mongoose.Types.ObjectId.isValid(companyId)) {
    match.company = new mongoose.Types.ObjectId(companyId);
  }

  const [agg, pendingCount] = await Promise.all([
    Purchase.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalCount: { $sum: 1 },
          totalSpend: { $sum: '$total_amount' },
          paidTotal: { $sum: '$paid_amount' },
          pendingTotal: { $sum: '$balance_amount' },
        },
      },
    ]),
    Purchase.countDocuments({ ...match, payment_status: { $in: ['Pending', 'Partial'] } }),
  ]);

  const row = agg[0] || { totalCount: 0, totalSpend: 0, paidTotal: 0, pendingTotal: 0 };
  return {
    totalCount: row.totalCount || 0,
    totalSpend: Math.round((row.totalSpend || 0) * 100) / 100,
    paidTotal: Math.round((row.paidTotal || 0) * 100) / 100,
    pendingTotal: Math.round((row.pendingTotal || 0) * 100) / 100,
    pendingCount,
  };
};

export const getPurchaseById = async (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest('Invalid purchase ID format.');
  }
  const doc = await Purchase.findById(id).populate('created_by', 'name email');
  if (!doc) {
    throw ApiError.notFound('Purchase record not found.');
  }
  return doc;
};

export const updatePurchase = async (id, data) => {
  const purchase = await getPurchaseById(id);

  const directFields = [
    'purchase_date',
    'financial_year',
    'vendor_name',
    'vendor_gstin',
    'vendor_phone',
    'bill_no',
    'bill_date',
    'category',
    'vehicle_number',
    'items',
    'total_amount',
    'paid_amount',
    'payment_status',
    'remarks',
  ];

  for (const field of directFields) {
    if (data[field] !== undefined) {
      purchase[field] = data[field];
    }
  }

  await purchase.save();
  return await getPurchaseById(purchase._id);
};

export const deletePurchase = async (id) => {
  const purchase = await getPurchaseById(id);
  await Purchase.deleteOne({ _id: purchase._id });
  return { deletedId: purchase._id };
};

export default {
  createPurchase,
  getPurchases,
  getPurchaseStats,
  getPurchaseById,
  updatePurchase,
  deletePurchase,
};

