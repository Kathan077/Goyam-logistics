import { z } from 'zod';
import {
  ALL_CONTAINER_SIZES,
  ALL_CONTAINER_TYPES,
  CONTAINER_TYPES,
} from '../constants/statuses.js';

/**
 * Zod validation schema for an individual container line
 */
export const containerLineInputSchema = z.object({
  container_size: z.string().optional().default('20 ft'),
  quantity: z
    .number()
    .int('Quantity must be an integer.')
    .min(1, 'Quantity must be at least 1 container.')
    .optional()
    .default(1),
  container_type: z
    .string()
    .optional()
    .default(CONTAINER_TYPES.DRY),
  container_category: z.enum(['EX', 'IMP']).optional().default('IMP'),
  payload_capacity: z.coerce.number().min(0).optional().default(0),
  tare_weight: z.coerce.number().min(0).optional().default(0),
});

/**
 * Zod validation schema for Booking Creation based on SRS Section 3.3 + Legacy Transport ERP
 */
export const createBookingSchema = z
  .object({
    booking_date: z.coerce.date().optional(),
    mail_received_datetime: z.coerce.date().optional(),
    shipping_line: z
      .string({ required_error: 'Shipping line selection is required.' })
      .trim()
      .min(1, 'Shipping line is required.'),
    shipping_line_booking_ref_no: z
      .string()
      .trim()
      .toUpperCase()
      .optional(),
    mail_attachment_url: z.string().trim().optional().nullable(),
    company: z.string().trim().optional(),
    customer: z
      .string({ required_error: 'Customer selection is required.' })
      .trim()
      .min(1, 'Customer is required.'),
    consignor: z
      .string()
      .trim()
      .optional()
      .default(''),
    consignee: z
      .string()
      .trim()
      .optional()
      .default(''),
    container_lines: z
      .array(containerLineInputSchema)
      .optional(),
    commodity: z.string().trim().optional().default(''),
    estimated_weight_per_container: z.number().min(0).optional().nullable(),
    pickup_location: z.string().trim().optional(),
    loading_location: z.string().trim().optional(),
    destination: z.string().trim().optional(),
    empty_start_location: z.string().trim().optional(),
    empty_container_pickup_location: z.string().trim().optional(),
    loaded_pickup_location: z.string().trim().optional(),
    loaded_container_drop_location: z.string().trim().optional(),
    pickup_locations: z
      .array(
        z.object({
          location: z.string().trim().optional().default(''),
          address: z.string().trim().optional().default(''),
          notes: z.string().trim().optional().default(''),
        })
      )
      .optional(),
    drop_locations: z
      .array(
        z.object({
          location: z.string().trim().optional().default(''),
          address: z.string().trim().optional().default(''),
          notes: z.string().trim().optional().default(''),
        })
      )
      .optional(),
    via_stops: z
      .array(
        z.object({
          location: z.string().trim().optional().default(''),
          distance_km: z.coerce.number().min(0).optional().default(0),
          sequence: z.coerce.number().int().min(1).optional().default(1),
        })
      )
      .optional(),
    total_distance_km: z.coerce.number().min(0).optional(),
    toll_expense: z.coerce.number().min(0).optional(),
    route_plan: z.any().optional(),
    empty_start_location: z.string().trim().optional().default(''),
    empty_container_pickup_location: z.string().trim().optional().default(''),
    loaded_pickup_location: z.string().trim().optional().default(''),
    loaded_container_drop_location: z.string().trim().optional().default(''),
    pickup_locations: z
      .array(
        z.object({
          location: z.string().trim().optional().default(''),
          address: z.string().trim().optional().default(''),
          notes: z.string().trim().optional().default(''),
        })
      )
      .optional(),
    drop_locations: z
      .array(
        z.object({
          location: z.string().trim().optional().default(''),
          address: z.string().trim().optional().default(''),
          notes: z.string().trim().optional().default(''),
        })
      )
      .optional(),
    via_stops: z
      .array(
        z.object({
          location: z.string().trim().optional().default(''),
          distance_km: z.coerce.number().min(0).optional().default(0),
          sequence: z.coerce.number().int().min(1).optional().default(1),
        })
      )
      .optional(),
    total_distance_km: z.coerce.number().min(0).optional(),
    toll_expense: z.coerce.number().min(0).optional(),
    route_plan: z.any().optional(),
    cutoff_datetime: z.coerce.date().optional(),
    vessel_name: z.string().trim().optional().default(''),
    voyage_no: z.string().trim().optional().default(''),
    remarks: z.string().trim().optional().default(''),
    financial_year: z.string().trim().optional(),
    operation_type: z.enum(['Import', 'Export']).optional(),
    commercial_doc_type: z.enum(['BE', 'SB']).optional(),
    commercial_doc_no: z.string().trim().toUpperCase().optional(),
    commercial_doc_date: z.coerce.date().optional().nullable(),
    booking_validation_date: z.coerce.date().optional().nullable(),
    shipping_line_seal_no: z.string().trim().toUpperCase().optional(),
    container_no: z
      .string()
      .trim()
      .toUpperCase()
      .optional()
      .default('')
      .refine(
        (val) => !val || /^[A-Z]{4}\d{7}$/.test(val),
        'Container number must be exactly 11 characters (4 English letters + 7 digits, e.g. ABCD1234567).'
      ),
  })
  .passthrough();

/**
 * Zod validation schema for Booking Updates (Editable fields)
 */
export const updateBookingSchema = z
  .object({
    mail_received_datetime: z.coerce.date().optional(),
    shipping_line: z.string().trim().optional(),
    shipping_line_booking_ref_no: z.string().trim().toUpperCase().optional(),
    mail_attachment_url: z.string().trim().optional().nullable(),
    customer: z.string().trim().optional(),
    consignor: z.string().trim().optional(),
    consignee: z.string().trim().optional(),
    container_lines: z.array(containerLineInputSchema).optional(),
    commodity: z.string().trim().optional(),
    estimated_weight_per_container: z.number().min(0).optional().nullable(),
    pickup_location: z.string().trim().optional(),
    loading_location: z.string().trim().optional(),
    destination: z.string().trim().optional(),
    empty_start_location: z.string().trim().optional(),
    empty_container_pickup_location: z.string().trim().optional(),
    loaded_pickup_location: z.string().trim().optional(),
    loaded_container_drop_location: z.string().trim().optional(),
    pickup_locations: z
      .array(
        z.object({
          location: z.string().trim().optional().default(''),
          address: z.string().trim().optional().default(''),
          notes: z.string().trim().optional().default(''),
        })
      )
      .optional(),
    drop_locations: z
      .array(
        z.object({
          location: z.string().trim().optional().default(''),
          address: z.string().trim().optional().default(''),
          notes: z.string().trim().optional().default(''),
        })
      )
      .optional(),
    via_stops: z
      .array(
        z.object({
          location: z.string().trim().optional().default(''),
          distance_km: z.coerce.number().min(0).optional().default(0),
          sequence: z.coerce.number().int().min(1).optional().default(1),
        })
      )
      .optional(),
    total_distance_km: z.coerce.number().min(0).optional(),
    toll_expense: z.coerce.number().min(0).optional(),
    route_plan: z.any().optional(),
    empty_start_location: z.string().trim().optional().default(''),
    empty_container_pickup_location: z.string().trim().optional().default(''),
    loaded_pickup_location: z.string().trim().optional().default(''),
    loaded_container_drop_location: z.string().trim().optional().default(''),
    pickup_locations: z
      .array(
        z.object({
          location: z.string().trim().optional().default(''),
          address: z.string().trim().optional().default(''),
          notes: z.string().trim().optional().default(''),
        })
      )
      .optional(),
    drop_locations: z
      .array(
        z.object({
          location: z.string().trim().optional().default(''),
          address: z.string().trim().optional().default(''),
          notes: z.string().trim().optional().default(''),
        })
      )
      .optional(),
    via_stops: z
      .array(
        z.object({
          location: z.string().trim().optional().default(''),
          distance_km: z.coerce.number().min(0).optional().default(0),
          sequence: z.coerce.number().int().min(1).optional().default(1),
        })
      )
      .optional(),
    total_distance_km: z.coerce.number().min(0).optional(),
    toll_expense: z.coerce.number().min(0).optional(),
    route_plan: z.any().optional(),
    cutoff_datetime: z.coerce.date().optional(),
    vessel_name: z.string().trim().optional(),
    voyage_no: z.string().trim().optional(),
    remarks: z.string().trim().optional(),
    financial_year: z.string().trim().optional(),
    operation_type: z.enum(['Import', 'Export']).optional(),
    commercial_doc_type: z.enum(['BE', 'SB']).optional(),
    commercial_doc_no: z.string().trim().toUpperCase().optional(),
    commercial_doc_date: z.coerce.date().optional().nullable(),
    booking_validation_date: z.coerce.date().optional().nullable(),
    shipping_line_seal_no: z.string().trim().toUpperCase().optional(),
    container_no: z
      .string()
      .trim()
      .toUpperCase()
      .optional()
      .refine(
        (val) => val === undefined || val === '' || /^[A-Z]{4}\d{7}$/.test(val),
        'Container number must be exactly 11 characters (4 English letters + 7 digits, e.g. ABCD1234567).'
      ),
  })
  .passthrough();

/**
 * Zod validation schema for Booking Cancellation (SRS Section 3.4 Rule 7)
 */
export const cancelBookingSchema = z.object({
  cancellation_reason: z
    .string({ required_error: 'Cancellation reason is mandatory.' })
    .trim()
    .min(5, 'Cancellation reason must be at least 5 characters long.')
    .max(500, 'Cancellation reason cannot exceed 500 characters.'),
});

export default {
  containerLineInputSchema,
  createBookingSchema,
  updateBookingSchema,
  cancelBookingSchema,
};
