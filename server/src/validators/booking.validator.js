import { z } from 'zod';
import {
  ALL_CONTAINER_SIZES,
  ALL_CONTAINER_TYPES,
  CONTAINER_TYPES,
} from '../constants/statuses.js';

/**
 * Zod validation schema for an individual physical container row
 */
export const containerLineInputSchema = z.object({
  _id: z.string().trim().optional().nullable(),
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
  vehicle: z.string().trim().optional().nullable(),
  vehicle_number: z.string().trim().toUpperCase().optional().default(''),
  container_size: z.string().optional().default('20 ft'),
  quantity: z
    .coerce
    .number()
    .int('Quantity must be an integer.')
    .min(1, 'Quantity must be at least 1 container.')
    .optional()
    .default(1),
  container_type: z
    .string()
    .optional()
    .default(CONTAINER_TYPES.DRY),
  max_gross_weight: z.coerce.number().min(0).optional().default(0),
  cargo_weight: z.coerce.number().min(0).optional().default(0),
  cargo_weight_unit: z.enum(['KG', 'MT']).optional().default('MT'),
  allocation_status: z.enum(['Pending', 'Allocated']).optional().default('Pending'),
  allocated_lr: z.string().trim().optional().nullable(),
  allocated_lr_no: z.string().trim().optional().default(''),
  container_validity_date: z.coerce.date().optional().nullable().or(z.literal('')),
  container_location: z.string().trim().optional().default(''),
  loose_length: z.coerce.number().min(0).optional().nullable(),
  loose_width: z.coerce.number().min(0).optional().nullable(),
  loose_height: z.coerce.number().min(0).optional().nullable(),
  loose_dim_unit: z.enum(['cm', 'ft', 'm', 'in']).optional().default('ft'),
  container_category: z.enum(['EX', 'IMP']).optional().default('IMP'),
  payload_capacity: z.coerce.number().min(0).optional().default(0),
  tare_weight: z.coerce.number().min(0).optional().default(0),
});

/**
 * Zod validation schema for Booking Creation based on SRS Section 3.3 + Legacy Transport ERP
 */
export const createBookingSchema = z
  .object({
    entry_date: z.coerce.date().optional().nullable(),
    booking_date: z.coerce.date().optional().nullable(),
    mail_received_datetime: z.coerce.date().optional(),
    shipping_line: z
      .string()
      .trim()
      .optional()
      .nullable()
      .or(z.literal('')),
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
    consignor_id: z.string().trim().optional().nullable().or(z.literal('')),
    consignor_address: z.string().trim().optional(),
    consignor_city: z.string().trim().optional(),
    consignor_state: z.string().trim().optional(),
    consignor_gstin: z.string().trim().toUpperCase().optional(),
    consignor_mobile: z.string().trim().optional(),
    consignee: z
      .string()
      .trim()
      .optional()
      .default(''),
    consignee_id: z.string().trim().optional().nullable().or(z.literal('')),
    consignee_address: z.string().trim().optional(),
    consignee_city: z.string().trim().optional(),
    consignee_state: z.string().trim().optional(),
    consignee_gstin: z.string().trim().toUpperCase().optional(),
    consignee_mobile: z.string().trim().optional(),
    container_lines: z
      .array(containerLineInputSchema)
      .optional(),
    container_location: z.string().trim().optional().default(''),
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
    operation_type: z.enum(['Import', 'Export', 'Domestic']).optional(),
    commercial_doc_type: z.enum(['BE', 'SB', 'DOM']).optional(),
    commercial_doc_no: z.string().trim().toUpperCase().optional(),
    commercial_doc_date: z.coerce.date().optional().nullable(),
    booking_validation_date: z.coerce.date().optional().nullable(),
    job_no: z.string().trim().toUpperCase().optional().default(''),
    shipping_line_seal_no: z.string().trim().toUpperCase().optional(),
    e_seal_no: z.string().trim().toUpperCase().optional().default(''),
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
  .passthrough()
  .refine(
    (data) => {
      const isDomestic =
        data.operation_type === 'Domestic' ||
        String(data.book_type || '').toLowerCase().includes('domestic');
      if (isDomestic) return true;
      return Boolean(data.shipping_line && String(data.shipping_line).trim().length > 0);
    },
    {
      message: 'Shipping line selection is required for Exim bookings.',
      path: ['shipping_line'],
    }
  );

/**
 * Zod validation schema for Booking Updates (Editable fields)
 */
export const updateBookingSchema = z
  .object({
    entry_date: z.coerce.date().optional().nullable(),
    booking_date: z.coerce.date().optional().nullable(),
    mail_received_datetime: z.coerce.date().optional(),
    shipping_line: z.string().trim().optional().nullable().or(z.literal('')),
    shipping_line_booking_ref_no: z.string().trim().toUpperCase().optional(),
    mail_attachment_url: z.string().trim().optional().nullable(),
    customer: z.string().trim().optional(),
    consignor: z.string().trim().optional(),
    consignor_id: z.string().trim().optional().nullable().or(z.literal('')),
    consignor_address: z.string().trim().optional(),
    consignor_city: z.string().trim().optional(),
    consignor_state: z.string().trim().optional(),
    consignor_gstin: z.string().trim().toUpperCase().optional(),
    consignor_mobile: z.string().trim().optional(),
    consignee: z.string().trim().optional(),
    consignee_id: z.string().trim().optional().nullable().or(z.literal('')),
    consignee_address: z.string().trim().optional(),
    consignee_city: z.string().trim().optional(),
    consignee_state: z.string().trim().optional(),
    consignee_gstin: z.string().trim().toUpperCase().optional(),
    consignee_mobile: z.string().trim().optional(),
    container_lines: z.array(containerLineInputSchema).optional(),
    container_location: z.string().trim().optional(),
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
    operation_type: z.enum(['Import', 'Export', 'Domestic']).optional(),
    commercial_doc_type: z.enum(['BE', 'SB', 'DOM']).optional(),
    commercial_doc_no: z.string().trim().toUpperCase().optional(),
    commercial_doc_date: z.coerce.date().optional().nullable(),
    booking_validation_date: z.coerce.date().optional().nullable(),
    job_no: z.string().trim().toUpperCase().optional(),
    shipping_line_seal_no: z.string().trim().toUpperCase().optional(),
    e_seal_no: z.string().trim().toUpperCase().optional(),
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
  .passthrough()
  .refine(
    (data) => {
      const isDomestic =
        data.operation_type === 'Domestic' ||
        String(data.book_type || '').toLowerCase().includes('domestic');
      if (isDomestic) return true;
      return Boolean(data.shipping_line && String(data.shipping_line).trim().length > 0);
    },
    {
      message: 'Shipping line selection is required for Exim bookings.',
      path: ['shipping_line'],
    }
  );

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
