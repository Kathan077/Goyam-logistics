import { User } from '../models/User.model.js';
import { OfficeMaster } from '../models/OfficeMaster.model.js';
import mongoose from 'mongoose';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { USER_ROLES } from '../constants/roles.js';
import { logAuditEvent } from '../middlewares/auditLogger.middleware.js';
import { safeRegex } from '../utils/regexHelper.js';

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
        const regex = safeRegex(search);
        query.$or = [{ name: regex }, { email: regex }, { phone: regex }];
      }

      if (role && role !== 'ALL') {
        query.role = role;
      }

      if (status && status !== 'ALL') {
        query.isActive = status === 'Active' || status === 'true';
      }

      const users = await User.find(query)
        .populate('default_office', 'name code city')
        .select('-password')
        .sort({ createdAt: -1 });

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
      const user = await User.findById(id)
        .populate('default_office', 'name code city')
        .select('-password');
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
      const { name, email, password, phone, role, isActive, default_office, default_office_name, permissions } = req.body;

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
        admin_controls: {
          can_edit_vehicle_ownership:
            permissions?.admin_controls?.can_edit_vehicle_ownership ?? (assignedRole === USER_ROLES.ADMIN),
          can_manage_quotations:
            permissions?.admin_controls?.can_manage_quotations ?? (assignedRole === USER_ROLES.ADMIN || assignedRole === USER_ROLES.ACCOUNTS),
          can_manage_cashbook:
            permissions?.admin_controls?.can_manage_cashbook ?? (assignedRole === USER_ROLES.ADMIN || assignedRole === USER_ROLES.ACCOUNTS),
          can_manage_masters:
            permissions?.admin_controls?.can_manage_masters ?? (assignedRole === USER_ROLES.ADMIN),
        },
      };

      let resolvedOfficeId = null;
      let resolvedOfficeName = String(default_office_name || '').trim();
      if (default_office && mongoose.Types.ObjectId.isValid(String(default_office))) {
        const offDoc = await OfficeMaster.findById(default_office).select('name').lean();
        if (offDoc) {
          resolvedOfficeId = offDoc._id;
          resolvedOfficeName = offDoc.name;
        }
      }

      const newUser = await User.create({
        name: name.trim(),
        email: cleanEmail,
        password: password.trim(),
        plain_password: password.trim(),
        phone: phone ? phone.trim() : '',
        role: assignedRole,
        isActive: isActive !== false,
        default_office: resolvedOfficeId,
        default_office_name: resolvedOfficeName,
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
      const { name, email, phone, role, isActive, default_office, default_office_name, permissions, password } = req.body;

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

      if (default_office !== undefined) {
        if (default_office && mongoose.Types.ObjectId.isValid(String(default_office))) {
          const offDoc = await OfficeMaster.findById(default_office).select('name').lean();
          user.default_office = offDoc ? offDoc._id : null;
          user.default_office_name = offDoc?.name || String(default_office_name || '').trim();
        } else {
          user.default_office = null;
          user.default_office_name = String(default_office_name || '').trim();
        }
      }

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
          admin_controls: {
            ...user.permissions?.admin_controls,
            ...permissions.admin_controls,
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
