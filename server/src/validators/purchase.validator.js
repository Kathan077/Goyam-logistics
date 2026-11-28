import { z } from 'zod';
import {
  ALL_PURCHASE_CATEGORIES,
  ALL_PURCHASE_PAYMENT_STATUS,
} from '../constants/statuses.js';

const purchaseItemInputSchema = z.object({
  item_name: z.string().trim().min(1, 'Item description is required.'),
  quantity: z.coerce.number().min(0.01, 'Quantity must be greater than 0.'),
  unit: z.string().trim().optional().default('Nos'),
  rate: z.coerce.number().min(0, 'Rate cannot be negative.'),
  gst_percent: z.coerce.number().min(0).max(28).optional().default(18),
});

export const createPurchaseSchema = z
  .object({
    purchase_date: z.coerce.date().optional(),
    financial_year: z.string().trim().optional(),
    company: z.string().trim().optional(),
    vendor_name: z.string().trim().min(1, 'Vendor / Supplier name is required.'),
    vendor_gstin: z.string().trim().toUpperCase().optional().default(''),
    vendor_phone: z.string().trim().optional().default(''),
    bill_no: z.string().trim().toUpperCase().optional().default(''),
    bill_date: z.coerce.date().optional().nullable(),
    category: z.enum(ALL_PURCHASE_CATEGORIES).optional().default('Spare Parts'),
    vehicle_number: z.string().trim().toUpperCase().optional().default(''),
    items: z.array(purchaseItemInputSchema).optional().default([]),
    total_amount: z.coerce.number().min(0).optional().default(0),
    paid_amount: z.coerce.number().min(0).optional().default(0),
    payment_status: z.enum(ALL_PURCHASE_PAYMENT_STATUS).optional().default('Pending'),
    remarks: z.string().trim().optional().default(''),
  })
  .passthrough();

export const updatePurchaseSchema = z
  .object({
    purchase_date: z.coerce.date().optional(),
    financial_year: z.string().trim().optional(),
    vendor_name: z.string().trim().min(1).optional(),
    vendor_gstin: z.string().trim().toUpperCase().optional(),
    vendor_phone: z.string().trim().optional(),
    bill_no: z.string().trim().toUpperCase().optional(),
    bill_date: z.coerce.date().optional().nullable(),
    category: z.enum(ALL_PURCHASE_CATEGORIES).optional(),
    vehicle_number: z.string().trim().toUpperCase().optional(),
    items: z.array(purchaseItemInputSchema).optional(),
    total_amount: z.coerce.number().min(0).optional(),
    paid_amount: z.coerce.number().min(0).optional(),
    payment_status: z.enum(ALL_PURCHASE_PAYMENT_STATUS).optional(),
    remarks: z.string().trim().optional(),
  })
  .passthrough();

export default { createPurchaseSchema, updatePurchaseSchema };

