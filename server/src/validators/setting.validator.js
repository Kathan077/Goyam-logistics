import { z } from 'zod';

/**
 * Zod validation schema for updating system settings and retention policy
 * Rule (SRS Section 6.2 Rule 7): Retention period must be between 30 and 60 days.
 */
export const updateSettingSchema = z.object({
  retention_days: z
    .number()
    .int('Retention days must be an integer.')
    .min(30, 'Retention period cannot be less than 30 days.')
    .max(60, 'Retention period cannot exceed 60 days.')
    .optional(),
  booking_prefix: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, 'Booking prefix must be at least 1 character.')
    .max(6, 'Booking prefix cannot exceed 6 characters.')
    .optional(),
  lr_prefix: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, 'LR prefix must be at least 1 character.')
    .max(6, 'LR prefix cannot exceed 6 characters.')
    .optional(),
  yearly_sequence_reset: z.boolean().optional(),
  duplicate_ref_mode: z
    .enum(['BLOCK', 'WARN'], {
      errorMap: () => ({ message: 'Duplicate reference mode must be either BLOCK or WARN.' }),
    })
    .optional(),
  expired_doc_action: z
    .enum(['BLOCK', 'WARN'], {
      errorMap: () => ({ message: 'Expired doc action mode must be either BLOCK or WARN.' }),
    })
    .optional(),
  cutoff_alert_hours: z
    .number()
    .min(1, 'Cutoff alert hours must be at least 1 hour.')
    .max(168, 'Cutoff alert hours cannot exceed 168 hours (7 days).')
    .optional(),
  doc_expiry_alert_days: z
    .number()
    .min(1, 'Doc expiry alert days must be at least 1 day.')
    .max(90, 'Doc expiry alert days cannot exceed 90 days.')
    .optional(),
});

export default {
  updateSettingSchema,
};
