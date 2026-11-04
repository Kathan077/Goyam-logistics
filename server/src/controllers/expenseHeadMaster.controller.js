import { ExpenseHeadMaster } from '../models/ExpenseHeadMaster.model.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

export const createExpenseHead = async (req, res, next) => {
  try {
    const existing = await ExpenseHeadMaster.findOne({
      $or: [{ name: req.body.name }, { code: req.body.code }],
    });
    if (existing) {
      throw ApiError.conflict('Expense head with this code or name already exists.', ERROR_CODES.DUPLICATE_MASTER_ENTRY);
    }

    const expenseHead = await ExpenseHeadMaster.create(req.body);
    return ApiResponse.created(res, expenseHead, 'Expense head created successfully');
  } catch (error) {
    next(error);
  }
};

export const getExpenseHeads = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const query = {};
    if (req.query.isActive !== undefined) {
      query.isActive = req.query.isActive === 'true' || req.query.isActive === true;
    }

    if (req.query.search && req.query.search.trim()) {
      const searchRegex = new RegExp(req.query.search.trim(), 'i');
      query.$or = [{ name: searchRegex }, { code: searchRegex }];
    }

    const [expenseHeads, total] = await Promise.all([
      ExpenseHeadMaster.find(query).sort({ name: 1 }).skip(skip).limit(limit),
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
