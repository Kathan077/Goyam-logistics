import { z } from 'zod';
import {
  ALL_INQUIRY_SOURCES,
  ALL_INQUIRY_STATUSES,
  ALL_OPERATION_TYPES,
  ALL_CONTAINER_TYPES,
  ALL_CONTAINER_CATEGORIES,
} from '../constants/statuses.js';

export const createInquirySchema = z
  .object({
    inquiry_no: z.string().trim().toUpperCase().optional(),
    inquiry_date: z.coerce.date().optional(),
    financial_year: z.string().trim().optional(),
    company: z.string().trim().optional(),
    inquiry_source: z.enum(ALL_INQUIRY_SOURCES, {
      required_error: 'Inquiry Source (CHA or Forwarder) is required.',
      invalid_type_error: 'Inquiry Source must be CHA or Forwarder.',
    }),
    source_name: z.string().trim().optional().default(''),
    source_contact: z.string().trim().optional().default(''),
    customer: z.string().trim().optional().nullable(),
    customer_name: z.string().trim().optional().default(''),
    operation_type: z.enum(ALL_OPERATION_TYPES).optional().default('Export'),
    container_size: z.string().trim().optional().default('20 ft'),
    container_type: z.enum(ALL_CONTAINER_TYPES).optional().default('Dry'),
    container_category: z.enum(ALL_CONTAINER_CATEGORIES).optional().default('IMP'),
    container_quantity: z.coerce.number().int().min(1).optional().default(1),
    pickup_location: z.string().trim().optional().default(''),
    drop_location: z.string().trim().optional().default(''),
    commodity: z.string().trim().optional().default(''),
    rate_quoted: z.coerce.number().min(0).optional().default(0),
    status: z.enum(ALL_INQUIRY_STATUSES).optional().default('Open'),
    remarks: z.string().trim().optional().default(''),
  })
  .passthrough()
  .refine(
    (data) => Boolean((data.customer && String(data.customer).trim()) || (data.customer_name && data.customer_name.trim())),
    { message: 'Either a Customer selection or Customer Name is required.', path: ['customer_name'] }
  );

export const updateInquirySchema = z
  .object({
    inquiry_date: z.coerce.date().optional(),
    financial_year: z.string().trim().optional(),
    inquiry_source: z.enum(ALL_INQUIRY_SOURCES).optional(),
    source_name: z.string().trim().optional(),
    source_contact: z.string().trim().optional(),
    customer: z.string().trim().optional().nullable(),
    customer_name: z.string().trim().optional(),
    operation_type: z.enum(ALL_OPERATION_TYPES).optional(),
    container_size: z.string().trim().optional(),
    container_type: z.enum(ALL_CONTAINER_TYPES).optional(),
    container_category: z.enum(ALL_CONTAINER_CATEGORIES).optional(),
    container_quantity: z.coerce.number().int().min(1).optional(),
    pickup_location: z.string().trim().optional(),
    drop_location: z.string().trim().optional(),
    commodity: z.string().trim().optional(),
    rate_quoted: z.coerce.number().min(0).optional(),
    status: z.enum(ALL_INQUIRY_STATUSES).optional(),
    remarks: z.string().trim().optional(),
  })
  .passthrough();

export default {
  createInquirySchema,
  updateInquirySchema,
};

