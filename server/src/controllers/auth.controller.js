import authService from '../services/auth.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { User } from '../models/User.model.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

/**
 * User login
 */
export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const result = await authService.loginUser({ email, password, req });
    return ApiResponse.success(res, result, 'Login successful');
  } catch (error) {
    next(error);
  }
};

/**
 * Get current authenticated user profile
 */
export const getProfile = async (req, res, next) => {
  try {
    const user = await authService.getUserProfile(req.user._id);
    return ApiResponse.success(res, user, 'Profile fetched successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Update authenticated user profile
 */
export const updateProfile = async (req, res, next) => {
  try {
    const updatedUser = await authService.updateProfile(req.user._id, req.body, req);
    return ApiResponse.success(res, updatedUser, 'Profile updated successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Change authenticated user password
 */
export const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const result = await authService.changePassword(req.user._id, { currentPassword, newPassword, req });
    return ApiResponse.success(res, result, 'Password changed successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: Create a new staff user account
 */
export const createUser = async (req, res, next) => {
  try {
    const newUser = await authService.createUser(req.body, req.user, req);
    return ApiResponse.created(res, newUser, 'User created successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: List staff users
 */
export const listUsers = async (req, res, next) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    return ApiResponse.success(res, users, 'Users fetched successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Admin: Toggle user activation status
 */
export const toggleUserStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = await User.findById(id);
    if (!user) {
      throw ApiError.notFound('User not found.', ERROR_CODES.USER_NOT_FOUND);
    }

    user.isActive = !user.isActive;
    await user.save();

    return ApiResponse.success(
      res,
      user.toJSON(),
      `User account ${user.isActive ? 'activated' : 'deactivated'} successfully`
    );
  } catch (error) {
    next(error);
  }
};

export default {
  login,
  getProfile,
  updateProfile,
  changePassword,
  createUser,
  listUsers,
  toggleUserStatus,
};
