import { z } from 'zod';
import {
  ALL_LR_STATUSES,
  LR_STATUS,
  ALL_LR_CATEGORIES,
  LR_CATEGORIES,
  ALL_TRUCK_SIZES,
  ALL_CONTAINER_SIZES,
  ALL_CONTAINER_TYPES,
  CONTAINER_TYPES,
  ALL_VEHICLE_TYPES,
  VEHICLE_TYPES,
} from '../constants/statuses.js';

/**
 * Zod validation schema for container row in an LR
 */
export const lrContainerInputSchema = z
  .object({
    container_no: z
      .string()
      .trim()
      .toUpperCase()
      .optional()
      .default(''),
    allocation_status: z.enum(['Pending', 'Allocated']).optional().default('Allocated'),
    container_size: z.string().trim().min(1, 'Container size is required.'),
    container_type: z
      .string()
      .trim()
      .optional()
      .default(CONTAINER_TYPES.DRY),
    container_category: z.enum(['EX', 'IMP']).optional().default('IMP'),
    payload_capacity: z.coerce.number().min(0, 'Payload capacity cannot be negative.').optional().default(0),
    tare_weight: z.coerce.number().min(0, 'Tare weight cannot be negative.').optional().default(0),
    seal_no: z.string().trim().optional().default(''),
    e_seal_no: z.string().trim().toUpperCase().optional().default(''),
    cargo_weight: z.number().min(0, 'Cargo weight cannot be negative.').optional().nullable(),
    packages_description: z.string().trim().optional().default(''),
  })
  .superRefine((data, ctx) => {
    const val = (data.container_no || '').trim();
    if (val) {
      if (!/^[A-Z]{4}\d{7}$/.test(val)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['container_no'],
          message: 'Container number must be exactly 11 characters: 4 English letters (A-Z) followed by 7 digits (0-9), e.g. ABCD1234567.',
        });
      }
    } else if (data.allocation_status !== 'Pending') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['container_no'],
        message: 'Container number is required when allocation status is Allocated. Select Pending if awaited.',
      });
    }
  });

/**
 * Zod validation schema for intermediate route stops
 */
export const lrStopInputSchema = z.object({
  location: z.string().trim().min(1, 'Stop location is required.'),
  distance_km: z.number().min(0, 'Distance cannot be negative.'),
  sequence: z.number().int().min(1),
});

/**
 * Zod validation schema for other miscellaneous trip expenses
 */
export const otherExpenseInputSchema = z.object({
  description: z.string().trim().min(1, 'Expense description is required.'),
  amount: z.number().min(0, 'Expense amount cannot be negative.'),
});

/**
 * Zod validation schema for LR Creation based on SRS Section 4.5
 */
export const createLRSchema = z
  .object({
    company: z.string().trim().optional().nullable(),
    lr_no: z.string().trim().toUpperCase().optional().default(''),
    booking: z
      .string({ required_error: 'Linked booking ID is required.' })
      .trim()
      .min(1, 'Booking reference cannot be empty.'),
    vehicle_type: z.enum(ALL_VEHICLE_TYPES, {
      errorMap: () => ({ message: `Invalid vehicle type. Allowed: ${ALL_VEHICLE_TYPES.join(', ')}` }),
    }),
    vehicle: z.string().trim().optional().nullable(),
    vehicle_number: z
      .string({ required_error: 'Vehicle number is required.' })
      .trim()
      .toUpperCase()
      .min(4, 'Vehicle number must be at least 4 characters.')
      .max(20, 'Vehicle number cannot exceed 20 characters.'),
    truck_size: z.string().trim().min(1, 'Truck size is required.'),
    transporter_name: z.string().trim().optional().default(''),
    driver: z.string().trim().optional().nullable(),
    driver_name: z
      .string({ required_error: 'Driver name is required.' })
      .trim()
      .min(2, 'Driver name must be at least 2 characters.'),
    driver_mobile: z
      .string({ required_error: 'Driver mobile is required.' })
      .trim()
      .min(10, 'Driver mobile must be at least 10 digits.'),
    driver_licence_number: z
      .string({ required_error: 'Driver licence number is required.' })
      .trim()
      .toUpperCase()
      .min(5, 'Licence number must be at least 5 characters.'),
    driver_licence_expiry: z.coerce.date({
      required_error: 'Licence expiry date is required.',
    }),
    containers: z
      .array(lrContainerInputSchema)
      .min(1, 'An LR must hold at least 1 container.')
      .max(2, 'An LR cannot hold more than 2 containers.'),
    planned_date: z.coerce.date({ required_error: 'Planned trip date is required.' }),
    lr_date: z.coerce.date().optional().nullable(),
    loading_date: z.coerce.date().optional().nullable(),
    lr_category: z.string().trim().optional().default(LR_CATEGORIES.STANDARD),
    lr_stage: z.string().trim().optional().default('Full Round Trip'),
    e_seal_no: z.string().trim().toUpperCase().optional().default(''),
    shipping_line_seal_no: z.string().trim().toUpperCase().optional().default(''),
    operation_type: z.enum(['Import', 'Export']).optional(),
    commercial_doc_type: z.enum(['BE', 'SB']).optional(),
    commercial_doc_no: z.string().trim().toUpperCase().optional(),
    commercial_doc_date: z.coerce.date().optional().nullable(),
    container_allocation_status: z.enum(['Pending', 'Allocated']).optional(),
    container_category: z.enum(['EX', 'IMP']).optional(),
    payload_capacity: z.coerce.number().min(0).optional(),
    tare_weight: z.coerce.number().min(0).optional(),
    departure_date: z.coerce.date().optional().nullable(),
    empty_start_location: z.string().trim().optional().default(''),
    empty_container_pickup_location: z.string().trim().optional().default(''),
    loaded_pickup_location: z.string().trim().optional().default(''),
    loaded_container_drop_location: z.string().trim().optional().default(''),
    from_location: z.string().trim().optional().default(''),
    pickup_locations: z
      .array(
        z.object({
          location: z.string().trim().min(1),
          address: z.string().trim().optional().default(''),
          notes: z.string().trim().optional().default(''),
        })
      )
      .optional()
      .default([]),
    via_stops: z.array(lrStopInputSchema).optional().default([]),
    drop_locations: z
      .array(
        z.object({
          location: z.string().trim().min(1),
          address: z.string().trim().optional().default(''),
          notes: z.string().trim().optional().default(''),
        })
      )
      .optional()
      .default([]),
    to_location: z.string().trim().optional().default(''),
    destination: z.string().trim().optional().default(''),
    port: z.string().trim().optional().default(''),
    pod: z.string().trim().optional().default(''),
    total_distance_km: z.number().min(0).optional().default(0),
    route_plan: z.any().optional(),

    // Expenses (in INR, negative forbidden per SRS)
    freight_amount: z.number().min(0, 'Freight cannot be negative.').optional().default(0),
    kick_off_money: z.number().min(0, 'Kick-off money cannot be negative.').optional().default(0),
    fuel_expense: z.number().min(0).optional().default(0),
    toll_expense: z.number().min(0).optional().default(0),
    maintenance_expense: z.number().min(0).optional().default(0),
    loading_unloading_expense: z.number().min(0).optional().default(0),
    hire_charge: z.number().min(0).optional().default(0),
    other_expenses: z.array(otherExpenseInputSchema).optional().default([]),
    remarks: z.string().trim().optional().default(''),
  })
  .refine(
    (data) => {
      if (data.vehicle_type === VEHICLE_TYPES.MARKET) {
        return !!data.transporter_name && data.transporter_name.trim().length > 0;
      }
      return true;
    },
    {
      message: 'Transporter name is mandatory for market (hired) vehicles.',
      path: ['transporter_name'],
    }
  );

/**
 * Zod validation schema for updating LR Lifecycle Status (SRS Section 4.6 & 8)
 */
export const updateLRStatusSchema = z
  .object({
    status: z.enum(ALL_LR_STATUSES, {
      errorMap: () => ({ message: `Invalid LR status. Allowed: ${ALL_LR_STATUSES.join(', ')}` }),
    }),
    departure_date: z.coerce.date().optional().nullable(),
    delivery_date: z.coerce.date().optional().nullable(),
    cancellation_reason: z.string().trim().optional(),
    notes: z.string().trim().optional().default(''),
  })
  .refine(
    (data) => {
      // Departure date mandatory before status changes to In Transit (SRS Section 8 rule)
      if (data.status === LR_STATUS.IN_TRANSIT && !data.departure_date) {
        return false;
      }
      return true;
    },
    {
      message: 'Departure date is mandatory before changing status to In Transit.',
      path: ['departure_date'],
    }
  )
  .refine(
    (data) => {
      // Cancellation reason mandatory if status is Cancelled
      if (data.status === LR_STATUS.CANCELLED && (!data.cancellation_reason || data.cancellation_reason.trim().length < 5)) {
        return false;
      }
      return true;
    },
    {
      message: 'Cancellation reason of at least 5 characters is required to cancel an LR.',
      path: ['cancellation_reason'],
    }
  );

/**
 * Zod validation schema for trip expenses update
 */
export const updateLRExpensesSchema = z.object({
  freight_amount: z.number().min(0, 'Freight cannot be negative.').optional(),
  kick_off_money: z.number().min(0, 'Kick-off money cannot be negative.').optional(),
  fuel_expense: z.number().min(0, 'Fuel expense cannot be negative.').optional(),
  toll_expense: z.number().min(0, 'Toll expense cannot be negative.').optional(),
  maintenance_expense: z.number().min(0, 'Maintenance expense cannot be negative.').optional(),
  loading_unloading_expense: z.number().min(0, 'Loading/unloading expense cannot be negative.').optional(),
  hire_charge: z.number().min(0, 'Hire charge cannot be negative.').optional(),
  other_expenses: z.array(otherExpenseInputSchema).optional(),
});

/**
 * Zod validation schema for LR cancellation
 */
export const cancelLRSchema = z.object({
  cancellation_reason: z
    .string({ required_error: 'Cancellation reason is mandatory.' })
    .trim()
    .min(5, 'Cancellation reason must be at least 5 characters long.')
    .max(500, 'Cancellation reason cannot exceed 500 characters.'),
});

export default {
  lrContainerInputSchema,
  lrStopInputSchema,
  otherExpenseInputSchema,
  createLRSchema,
  updateLRStatusSchema,
  updateLRExpensesSchema,
  cancelLRSchema,
};
