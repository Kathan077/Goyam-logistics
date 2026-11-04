import mongoose from 'mongoose';

/**
 * Expense Head Master Schema based on SRS Section 4.5 & Section 7
 */
const expenseHeadMasterSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Expense head name is required.'],
      unique: true,
      trim: true,
      minlength: [2, 'Expense head name must be at least 2 characters long.'],
      maxlength: [100, 'Expense head name cannot exceed 100 characters.'],
      index: true,
    },
    code: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    category: {
      type: String,
      enum: {
        values: ['DIRECT_TRIP', 'DRIVER_ADVANCE', 'MAINTENANCE', 'MARKET_HIRE', 'OTHER'],
        message: '{VALUE} is not a valid expense category.',
      },
      default: 'DIRECT_TRIP',
      index: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Text index for search
expenseHeadMasterSchema.index({ name: 'text', code: 'text' });

export const ExpenseHeadMaster = mongoose.model('ExpenseHeadMaster', expenseHeadMasterSchema);
export default ExpenseHeadMaster;
