import { z } from 'zod';
import { ALL_ROLES } from '../constants/roles.js';

/**
 * Zod validation schema for user login
 */
export const loginSchema = z.object({
  email: z
    .string({ required_error: 'Email address is required.' })
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address.'),
  password: z
    .string({ required_error: 'Password is required.' })
    .min(6, 'Password must be at least 6 characters long.'),
});

/**
 * Zod validation schema for staff creation (Admin only)
 */
export const registerUserSchema = z.object({
  name: z
    .string({ required_error: 'Full name is required.' })
    .trim()
    .min(2, 'Name must be at least 2 characters long.')
    .max(100, 'Name cannot exceed 100 characters.'),
  email: z
    .string({ required_error: 'Email address is required.' })
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address.'),
  password: z
    .string({ required_error: 'Password is required.' })
    .min(6, 'Password must be at least 6 characters long.'),
  role: z.enum(ALL_ROLES, {
    errorMap: () => ({ message: `Invalid role. Allowed roles: ${ALL_ROLES.join(', ')}` }),
  }),
  phone: z
    .string()
    .trim()
    .optional()
    .or(z.literal('')),
});

/**
 * Zod validation schema for user password changes
 */
export const changePasswordSchema = z.object({
  currentPassword: z
    .string({ required_error: 'Current password is required.' })
    .min(6, 'Current password must be at least 6 characters long.'),
  newPassword: z
    .string({ required_error: 'New password is required.' })
    .min(6, 'New password must be at least 6 characters long.'),
});

/**
 * Zod validation schema for updating user details (Admin only)
 */
export const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  role: z.enum(ALL_ROLES).optional(),
  phone: z.string().trim().optional(),
  isActive: z.boolean().optional(),
});

/**
 * Zod validation schema for self-profile updates
 */
export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().optional(),
});

export default {
  loginSchema,
  registerUserSchema,
  changePasswordSchema,
  updateUserSchema,
  updateProfileSchema,
};
