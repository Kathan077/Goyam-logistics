import { ExpenseHeadMaster } from '../models/ExpenseHeadMaster.model.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { safeRegex } from '../utils/regexHelper.js';

export const createExpenseHead = async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const rawCode = String(req.body.code || '').trim().toUpperCase();
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const dupQuery = [{ name: new RegExp(`^${esc}$`, 'i') }];
    if (rawCode) dupQuery.push({ code: rawCode });

    const existing = await ExpenseHeadMaster.findOne({ $or: dupQuery });
    if (existing) {
      throw ApiError.conflict('Expense head with this code or name already exists.', ERROR_CODES.DUPLICATE_MASTER_ENTRY);
    }

    const payload = { ...req.body, name, code: rawCode };
    const expenseHead = await ExpenseHeadMaster.create(payload);
    return ApiResponse.created(res, expenseHead, 'Charge head created successfully');
  } catch (error) {
    next(error);
  }
};

export const getExpenseHeads = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(2000, parseInt(req.query.limit, 10) || 100));
    const skip = (page - 1) * limit;

    const query = {};
    if (req.query.isActive !== undefined && req.query.isActive !== 'ALL') {
      query.isActive = req.query.isActive === 'true' || req.query.isActive === true;
    }
    if (req.query.target_module && req.query.target_module !== 'ALL') {
      query.target_module = { $in: [req.query.target_module, 'ALL'] };
    }
    if (req.query.charge_category && req.query.charge_category !== 'ALL') {
      query.charge_category = req.query.charge_category;
    }

    if (req.query.search && req.query.search.trim()) {
      const searchRegex = safeRegex(req.query.search);
      query.$or = [{ name: searchRegex }, { code: searchRegex }, { charge_category: searchRegex }, { target_section: searchRegex }];
    }

    const [expenseHeads, total] = await Promise.all([
      ExpenseHeadMaster.find(query).sort({ charge_category: 1, name: 1 }).skip(skip).limit(limit),
      ExpenseHeadMaster.countDocuments(query),
    ]);

    return ApiResponse.paginated(res, expenseHeads, { page, limit, total, totalPages: Math.ceil(total / limit) });
  } catch (error) {
    next(error);
  }
};

export const getExpenseHeadById = async (req, res, next) => {
  try {
    const expenseHead = await ExpenseHeadMaster.findById(req.params.id);
    if (!expenseHead) {
      throw ApiError.notFound('Expense head not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    return ApiResponse.success(res, expenseHead, 'Expense head fetched successfully');
  } catch (error) {
    next(error);
  }
};

export const updateExpenseHead = async (req, res, next) => {
  try {
    const expenseHead = await ExpenseHeadMaster.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!expenseHead) {
      throw ApiError.notFound('Expense head not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    return ApiResponse.success(res, expenseHead, 'Expense head updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteExpenseHead = async (req, res, next) => {
  try {
    const expenseHead = await ExpenseHeadMaster.findById(req.params.id);
    if (!expenseHead) {
      throw ApiError.notFound('Expense head not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    expenseHead.isActive = !expenseHead.isActive;
    await expenseHead.save();
    return ApiResponse.success(res, expenseHead, `Expense head ${expenseHead.isActive ? 'activated' : 'deactivated'} successfully`);
  } catch (error) {
    next(error);
  }
};

export default {
  createExpenseHead,
  getExpenseHeads,
  getExpenseHeadById,
  updateExpenseHead,
  deleteExpenseHead,
};
