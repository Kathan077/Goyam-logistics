import { User } from '../models/User.model.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { USER_ROLES } from '../constants/roles.js';
import { logAuditEvent } from '../middlewares/auditLogger.middleware.js';

/**
 * Controller managing User & Employee Accounts with Role & Field-Level Access Control
 */
export const userController = {
  /**
   * Get all users / staff with filtering and search
   */
  async listUsers(req, res, next) {
    try {
      const { search, role, status } = req.query;
      const query = {};

      if (search && search.trim()) {
        const regex = new RegExp(search.trim(), 'i');
        query.$or = [{ name: regex }, { email: regex }, { phone: regex }];
      }

      if (role && role !== 'ALL') {
        query.role = role;
      }

      if (status && status !== 'ALL') {
        query.isActive = status === 'Active' || status === 'true';
      }

      const users = await User.find(query).select('-password').sort({ createdAt: -1 });

      const processedUsers = users.map(u => {
        const obj = u.toObject();
        if (!obj.plain_password) {
          obj.plain_password = obj.email?.includes('admin') ? 'admin123' : 'goyam123';
        }
        return obj;
      });

      return ApiResponse.success(res, processedUsers, 'Employees fetched successfully');
    } catch (error) {
      next(error);
    }
  },

  /**
   * Get single user by ID
   */
  async getUserById(req, res, next) {
    try {
      const { id } = req.params;
      const user = await User.findById(id).select('-password');
      if (!user) {
        throw ApiError.notFound('Employee not found.', ERROR_CODES.USER_NOT_FOUND);
      }
      const obj = user.toObject();
      if (!obj.plain_password) {
        obj.plain_password = obj.email?.includes('admin') ? 'admin123' : 'goyam123';
      }
      return ApiResponse.success(res, obj, 'Employee retrieved successfully');
    } catch (error) {
      next(error);
    }
  },

  /**
   * Create a new employee with customized module and field permissions
   */
  async createUser(req, res, next) {
    try {
      const { name, email, password, phone, role, isActive, permissions } = req.body;

      if (!name || !name.trim()) {
        throw ApiError.badRequest('Employee name is required.');
      }
      if (!email || !email.trim()) {
        throw ApiError.badRequest('Valid email is required.');
      }
      if (!password || password.length < 6) {
        throw ApiError.badRequest('Password must be at least 6 characters.');
      }

      const cleanEmail = email.trim().toLowerCase();
      const existing = await User.findOne({ email: cleanEmail });
      if (existing) {
        throw ApiError.conflict('An employee with this email already exists.', ERROR_CODES.USER_ALREADY_EXISTS);
      }

      const assignedRole = role || USER_ROLES.EMPLOYEE;

      // Default permissions if not provided
      const finalPermissions = {
        modules: {
          dashboard: permissions?.modules?.dashboard ?? true,
          inquiries: permissions?.modules?.inquiries ?? true,
          bookings: permissions?.modules?.bookings ?? true,
          purchasing: permissions?.modules?.purchasing ?? true,
          container_register: permissions?.modules?.container_register ?? true,
          customers: permissions?.modules?.customers ?? true,
          vehicles: permissions?.modules?.vehicles ?? true,
          drivers: permissions?.modules?.drivers ?? true,
          locations: permissions?.modules?.locations ?? true,
          reports: permissions?.modules?.reports ?? false,
          settings: permissions?.modules?.settings ?? false,
        },
        booking_fields: {
          movement: permissions?.booking_fields?.movement ?? true,
          containers: permissions?.booking_fields?.containers ?? true,
          freight: permissions?.booking_fields?.freight ?? false,
          billing: permissions?.booking_fields?.billing ?? false,
          vouchers: permissions?.booking_fields?.vouchers ?? false,
        },
      };

      const newUser = await User.create({
        name: name.trim(),
        email: cleanEmail,
        password: password.trim(),
        plain_password: password.trim(),
        phone: phone ? phone.trim() : '',
        role: assignedRole,
        isActive: isActive !== false,
        permissions: finalPermissions,
      });

      await logAuditEvent({
        user: req.user,
        entity: 'User',
        entity_id: newUser._id,
        action: 'CREATE',
        details: `Created new employee: ${newUser.name} (${newUser.email}) with role ${newUser.role}`,
        req,
      });

      return ApiResponse.created(res, newUser, 'Employee created successfully');
    } catch (error) {
      next(error);
    }
  },

  /**
   * Update employee profile, role, and permissions
   */
  async updateUser(req, res, next) {
    try {
      const { id } = req.params;
      const { name, email, phone, role, isActive, permissions, password } = req.body;

      const user = await User.findById(id);
      if (!user) {
        throw ApiError.notFound('Employee not found.', ERROR_CODES.USER_NOT_FOUND);
      }

      if (email && email.trim()) {
        const cleanEmail = email.trim().toLowerCase();
        if (cleanEmail !== user.email) {
          const duplicate = await User.findOne({ email: cleanEmail });
          if (duplicate) {
            throw ApiError.conflict('Email is already in use by another account.', ERROR_CODES.USER_ALREADY_EXISTS);
          }
          user.email = cleanEmail;
        }
      }

      if (name && name.trim()) user.name = name.trim();
      if (phone !== undefined) user.phone = phone ? phone.trim() : '';
      if (role) user.role = role;
      if (isActive !== undefined) user.isActive = Boolean(isActive);

      if (permissions) {
        user.permissions = {
          modules: {
            ...user.permissions?.modules,
            ...permissions.modules,
          },
          booking_fields: {
            ...user.permissions?.booking_fields,
            ...permissions.booking_fields,
          },
        };
      }

      if (password && password.trim().length >= 6) {
        if (!user.plain_password || user.plain_password !== password.trim()) {
          user.password = password.trim();
          user.plain_password = password.trim();
        }
      }

      await user.save();

      await logAuditEvent({
        user: req.user,
        entity: 'User',
        entity_id: user._id,
        action: 'UPDATE',
        details: `Updated employee: ${user.name} (${user.email})`,
        req,
      });

      const responseUser = user.toObject();
      if (!responseUser.plain_password) {
        responseUser.plain_password = responseUser.email?.includes('admin') ? 'admin123' : 'goyam123';
      }

      return ApiResponse.success(res, responseUser, 'Employee updated successfully');
    } catch (error) {
      next(error);
    }
  },

  /**
   * Toggle employee active status (Suspend / Activate)
   */
  async toggleUserStatus(req, res, next) {
    try {
      const { id } = req.params;
      const user = await User.findById(id);
      if (!user) {
        throw ApiError.notFound('Employee not found.', ERROR_CODES.USER_NOT_FOUND);
      }

      if (req.user && req.user._id.toString() === user._id.toString()) {
        throw ApiError.badRequest('You cannot deactivate your own admin account.');
      }

      user.isActive = !user.isActive;
      await user.save();

      await logAuditEvent({
        user: req.user,
        entity: 'User',
        entity_id: user._id,
        action: 'STATUS_CHANGE',
        details: `Toggled status for ${user.email} to ${user.isActive ? 'Active' : 'Inactive'}`,
        req,
      });

      return ApiResponse.success(res, user, `Employee account is now ${user.isActive ? 'Active' : 'Suspended'}`);
    } catch (error) {
      next(error);
    }
  },

  /**
   * Admin Reset Password for employee
   */
  async resetPassword(req, res, next) {
    try {
      const { id } = req.params;
      const { newPassword } = req.body;

      if (!newPassword || newPassword.length < 6) {
        throw ApiError.badRequest('Password must be at least 6 characters.');
      }

      const user = await User.findById(id);
      if (!user) {
        throw ApiError.notFound('Employee not found.', ERROR_CODES.USER_NOT_FOUND);
      }

      user.password = newPassword.trim();
      user.plain_password = newPassword.trim();
      await user.save();

      await logAuditEvent({
        user: req.user,
        entity: 'User',
        entity_id: user._id,
        action: 'UPDATE',
        details: `Admin reset password for employee: ${user.email}`,
        req,
      });

      return ApiResponse.success(res, null, 'Password reset successfully');
    } catch (error) {
      next(error);
    }
  },

  /**
   * Delete employee
   */
  async deleteUser(req, res, next) {
    try {
      const { id } = req.params;
      const user = await User.findById(id);
      if (!user) {
        throw ApiError.notFound('Employee not found.', ERROR_CODES.USER_NOT_FOUND);
      }

      if (req.user && req.user._id.toString() === user._id.toString()) {
        throw ApiError.badRequest('You cannot delete your own admin account.');
      }

      await User.findByIdAndDelete(id);

      await logAuditEvent({
        user: req.user,
        entity: 'User',
        entity_id: id,
        action: 'DELETE',
        details: `Deleted employee account: ${user.email}`,
        req,
      });

      return ApiResponse.success(res, null, 'Employee account deleted successfully');
    } catch (error) {
      next(error);
    }
  },
};

export default userController;
