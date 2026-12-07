import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { ALL_ROLES, USER_ROLES } from '../constants/roles.js';
import { sanitizeOptionalObjectId } from '../utils/objectIdHelper.js';

/**
 * User Schema with RBAC, secure bcrypt hashing, and sanitization
 */
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'User name is required.'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters long.'],
      maxlength: [100, 'Name cannot exceed 100 characters.'],
    },
    email: {
      type: String,
      required: [true, 'User email is required.'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address.'],
    },
    password: {
      type: String,
      required: [true, 'Password is required.'],
      minlength: [6, 'Password must be at least 6 characters long.'],
      select: false, // Never return password hash in queries by default
    },
    plain_password: {
      type: String,
      default: '',
    },
    role: {
      type: String,
      enum: {
        values: ALL_ROLES,
        message: '{VALUE} is not a valid user role.',
      },
      default: USER_ROLES.EMPLOYEE,
      index: true,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    default_office: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OfficeMaster',
      default: null,
      set: sanitizeOptionalObjectId,
      index: true,
    },
    default_office_name: {
      type: String,
      trim: true,
      default: '',
    },
    permissions: {
      modules: {
        dashboard: { type: Boolean, default: true },
        inquiries: { type: Boolean, default: true },
        bookings: { type: Boolean, default: true },
        purchasing: { type: Boolean, default: true },
        container_register: { type: Boolean, default: true },
        customers: { type: Boolean, default: true },
        vehicles: { type: Boolean, default: true },
        drivers: { type: Boolean, default: true },
        locations: { type: Boolean, default: true },
        reports: { type: Boolean, default: false },
        settings: { type: Boolean, default: false },
      },
      booking_fields: {
        movement: { type: Boolean, default: true },
        containers: { type: Boolean, default: true },
        freight: { type: Boolean, default: false },
        billing: { type: Boolean, default: false },
        vouchers: { type: Boolean, default: false },
      },
      admin_controls: {
        can_edit_vehicle_ownership: { type: Boolean, default: false },
        can_manage_quotations: { type: Boolean, default: false },
        can_manage_cashbook: { type: Boolean, default: false },
        can_manage_masters: { type: Boolean, default: false },
      },
    },
    lastLogin: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Pre-save hook: automatically hash password when modified
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();

  try {
    this.plain_password = this.password;
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Instance method to compare plaintext password with hash
userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.password) return false;
  return await bcrypt.compare(candidatePassword, this.password);
};

export const User = mongoose.model('User', userSchema);
export default User;
