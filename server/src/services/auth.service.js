import jwt from 'jsonwebtoken';
import { User } from '../models/User.model.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import envConfig from '../config/env.js';
import { logAuditEvent } from '../middlewares/auditLogger.middleware.js';

/**
 * Service handling user authentication, session issuance, and profile security
 */
export const loginUser = async ({ email, password, req = null }) => {
  const cleanEmail = email.trim().toLowerCase();

  // Find user and explicitly select password field
  const user = await User.findOne({ email: cleanEmail })
    .populate('default_office', 'name code city')
    .select('+password');

  if (!user || !(await user.comparePassword(password))) {
    throw ApiError.unauthorized('Invalid email or password.', ERROR_CODES.INVALID_CREDENTIALS);
  }

  if (!user.isActive) {
    throw ApiError.forbidden(
      'Your account has been deactivated. Please contact an Administrator.',
      ERROR_CODES.USER_INACTIVE
    );
  }

  // Generate signed JWT token with user ID and active role
  const token = jwt.sign(
    { id: user._id, role: user.role },
    envConfig.jwt.secret,
    { expiresIn: envConfig.jwt.expiresIn }
  );

  // Update last login timestamp
  user.lastLogin = new Date();
  await user.save();

  // Record audit log
  await logAuditEvent({
    user,
    entity: 'User',
    entity_id: user._id,
    action: 'STATUS_CHANGE',
    details: `User logged in successfully: ${user.email} (${user.role})`,
    req,
  });

  return {
    user: user.toJSON(),
    token,
  };
};

/**
 * Service to change authenticated user password
 */
export const changePassword = async (userId, { currentPassword, newPassword, req = null }) => {
  const user = await User.findById(userId).select('+password');

  if (!user) {
    throw ApiError.notFound('User not found.', ERROR_CODES.USER_NOT_FOUND);
  }

  const isCurrentValid = await user.comparePassword(currentPassword);
  if (!isCurrentValid) {
    throw ApiError.badRequest('Current password provided is incorrect.', ERROR_CODES.INVALID_CREDENTIALS);
  }

  // Update password (triggers bcrypt pre-save hook)
  user.password = newPassword;
  await user.save();

  await logAuditEvent({
    user,
    entity: 'User',
    entity_id: user._id,
    action: 'UPDATE',
    field: 'password',
    details: 'User password changed successfully.',
    req,
  });

  return { message: 'Password changed successfully.' };
};

/**
 * Service to register a new user account (Admin only)
 */
export const createUser = async (userData, adminUser = null, req = null) => {
  const cleanEmail = userData.email.trim().toLowerCase();

  const existing = await User.findOne({ email: cleanEmail });
  if (existing) {
    throw ApiError.conflict('A user with this email address already exists.', ERROR_CODES.DUPLICATE_MASTER_ENTRY);
  }

  const user = await User.create({
    name: userData.name.trim(),
    email: cleanEmail,
    password: userData.password,
    role: userData.role,
    phone: userData.phone || '',
  });

  await logAuditEvent({
    user: adminUser,
    entity: 'User',
    entity_id: user._id,
    action: 'CREATE',
    details: `Staff user account created: ${user.email} with role: ${user.role}`,
    req,
  });

  return user.toJSON();
};

/**
 * Fetch authenticated user profile
 */
export const getUserProfile = async (userId) => {
  const user = await User.findById(userId).populate('default_office', 'name code city');
  if (!user) {
    throw ApiError.notFound('User profile not found.', ERROR_CODES.USER_NOT_FOUND);
  }
  return user.toJSON();
};

/**
 * Update user self-profile
 */
export const updateProfile = async (userId, updateData, req = null) => {
  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.notFound('User profile not found.', ERROR_CODES.USER_NOT_FOUND);
  }

  if (updateData.name) user.name = updateData.name.trim();
  if (updateData.phone !== undefined) user.phone = updateData.phone.trim();

  await user.save();

  await logAuditEvent({
    user,
    entity: 'User',
    entity_id: user._id,
    action: 'UPDATE',
    details: 'User updated profile details.',
    req,
  });

  return user.toJSON();
};

export default {
  loginUser,
  changePassword,
  createUser,
  getUserProfile,
  updateProfile,
};
