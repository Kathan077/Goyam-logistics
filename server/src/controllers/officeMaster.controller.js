import mongoose from 'mongoose';
import { OfficeMaster, ensureDefaultOffices } from '../models/OfficeMaster.model.js';
import { OfficeCashTransaction } from '../models/OfficeCashTransaction.model.js';
import { recordOfficeCashTopUp } from '../services/ledgerSync.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { safeRegex } from '../utils/regexHelper.js';

export const getOffices = async (req, res, next) => {
  try {
    await ensureDefaultOffices();
    const query = {};
    if (req.query.isActive !== undefined && req.query.isActive !== 'ALL') {
      query.isActive = req.query.isActive === 'true' || req.query.isActive === true;
    }
    if (req.query.search && req.query.search.trim()) {
      const rx = safeRegex(req.query.search);
      query.$or = [{ name: rx }, { code: rx }, { city: rx }];
    }
    const offices = await OfficeMaster.find(query).sort({ name: 1 }).lean();
    return ApiResponse.success(res, offices, 'Offices fetched successfully');
  } catch (error) {
    next(error);
  }
};

export const getOfficeById = async (req, res, next) => {
  try {
    const office = await OfficeMaster.findById(req.params.id);
    if (!office) {
      throw ApiError.notFound('Office not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    return ApiResponse.success(res, office, 'Office fetched successfully');
  } catch (error) {
    next(error);
  }
};

export const createOffice = async (req, res, next) => {
  try {
    await ensureDefaultOffices();
    const name = String(req.body.name || '').trim();
    const rawCode = String(req.body.code || '').trim().toUpperCase();
    const dupQuery = [{ name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }];
    if (rawCode) dupQuery.push({ code: rawCode });

    const existing = await OfficeMaster.findOne({ $or: dupQuery });
    if (existing) {
      throw ApiError.conflict('Office with this name or code already exists.', ERROR_CODES.DUPLICATE_MASTER_ENTRY);
    }

    const payload = {
      name,
      city: String(req.body.city || '').trim(),
      address: String(req.body.address || '').trim(),
      cash_opening_balance: Number(req.body.cash_opening_balance) || 0,
      low_cash_threshold: Number(req.body.low_cash_threshold) || 5000,
      isActive: req.body.isActive !== false,
    };
    if (rawCode) payload.code = rawCode;

    const office = await OfficeMaster.create(payload);
    return ApiResponse.created(res, office, 'Office created successfully');
  } catch (error) {
    next(error);
  }
};

export const updateOffice = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      throw ApiError.badRequest('Invalid office ID.');
    }
    const office = await OfficeMaster.findById(req.params.id);
    if (!office) {
      throw ApiError.notFound('Office not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    const payload = { ...req.body };
    if (payload.name) payload.name = String(payload.name).trim();
    if (payload.code !== undefined) {
      const c = String(payload.code || '').trim().toUpperCase();
      if (c) {
        payload.code = c;
      } else {
        delete payload.code;
      }
    }
    const updated = await OfficeMaster.findByIdAndUpdate(req.params.id, payload, {
      new: true,
      runValidators: true,
    });
    return ApiResponse.success(res, updated, 'Office updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteOffice = async (req, res, next) => {
  try {
    const office = await OfficeMaster.findById(req.params.id);
    if (!office) {
      throw ApiError.notFound('Office not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    office.isActive = !office.isActive;
    await office.save();
    return ApiResponse.success(res, office, `Office ${office.isActive ? 'activated' : 'deactivated'} successfully`);
  } catch (error) {
    next(error);
  }
};

export const topUpOfficeCash = async (req, res, next) => {
  try {
    const { amount, txn_date, company, company_name, payment_ref, remarks } = req.body;
    const txn = await recordOfficeCashTopUp({
      officeId: req.params.id,
      amount,
      txnDate: txn_date,
      companyId: company,
      companyName: company_name,
      paymentRef: payment_ref,
      remarks,
      user: req.user,
    });
    return ApiResponse.created(res, txn, 'Office petty cash top-up recorded successfully');
  } catch (error) {
    next(error);
  }
};

export const getOfficeCashbook = async (req, res, next) => {
  try {
    await ensureDefaultOffices();
    const office = await OfficeMaster.findById(req.params.id).lean();
    if (!office) {
      throw ApiError.notFound('Office not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    const query = { office: office._id };
    if (req.query.company && mongoose.Types.ObjectId.isValid(String(req.query.company))) {
      query.company = req.query.company;
    }
    if (req.query.from || req.query.to) {
      query.txn_date = {};
      if (req.query.from) query.txn_date.$gte = new Date(req.query.from);
      if (req.query.to) {
        const end = new Date(req.query.to);
        end.setHours(23, 59, 59, 999);
        query.txn_date.$lte = end;
      }
    }

    const txns = await OfficeCashTransaction.find(query)
      .sort({ txn_date: -1, createdAt: -1 })
      .limit(500)
      .lean();

    let totalCredits = 0;
    let totalDebits = 0;
    for (const t of txns) {
      if (t.txn_type === 'CREDIT') totalCredits += Number(t.amount) || 0;
      else totalDebits += Number(t.amount) || 0;
    }
    const closingBalance =
      Math.round(((Number(office.cash_opening_balance) || 0) + totalCredits - totalDebits) * 100) / 100;

    return ApiResponse.success(
      res,
      {
        office,
        summary: {
          opening_balance: Number(office.cash_opening_balance) || 0,
          total_cash_issued: Math.round(totalCredits * 100) / 100,
          total_cash_spent: Math.round(totalDebits * 100) / 100,
          closing_cash_in_hand: closingBalance,
        },
        transactions: txns,
      },
      'Office cashbook fetched successfully'
    );
  } catch (error) {
    next(error);
  }
};

export default {
  getOffices,
  getOfficeById,
  createOffice,
  updateOffice,
  deleteOffice,
  topUpOfficeCash,
  getOfficeCashbook,
};
