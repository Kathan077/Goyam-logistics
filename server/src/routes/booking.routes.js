import { Router } from 'express';
import bookingController from '../controllers/booking.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorizeRoles, authorizeModule } from '../middlewares/roleCheck.middleware.js';
import { validateRequest } from '../middlewares/validateRequest.middleware.js';
import {
  createBookingSchema,
  updateBookingSchema,
  cancelBookingSchema,
} from '../validators/booking.validator.js';
import { USER_ROLES } from '../constants/roles.js';

const router = Router();

// Protect all booking routes with authentication & module permission
router.use(authenticate);
router.use(authorizeModule('bookings'));

// Quick Helpers & Dashboards
router.get('/check-ref', bookingController.checkDuplicateRef);
router.get('/stats', bookingController.getBookingStats);
router.get('/next-number', bookingController.getNextBookingNumbers);

// Main Booking CRUD
router.post(
  '/',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.BOOKING_EXECUTIVE, USER_ROLES.EMPLOYEE),
  validateRequest(createBookingSchema),
  bookingController.createBooking
);

router.get('/', bookingController.getBookings);
router.get('/:id', bookingController.getBookingById);

// Multi-LR Trips for Booking
router.post(
  '/:id/lrs',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.BOOKING_EXECUTIVE, USER_ROLES.EMPLOYEE),
  bookingController.addLRToBooking
);
router.get('/:id/lrs', bookingController.getBookingLRs);

// Lifecycle Transitions
router.post(
  '/:id/confirm',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.BOOKING_EXECUTIVE, USER_ROLES.EMPLOYEE),
  bookingController.confirmBooking
);

router.put(
  '/:id',
  authorizeRoles(
    USER_ROLES.ADMIN,
    USER_ROLES.BOOKING_EXECUTIVE,
    USER_ROLES.OPERATIONS_EXECUTIVE,
    USER_ROLES.ACCOUNTS,
    USER_ROLES.EMPLOYEE
  ),
  validateRequest(updateBookingSchema),
  bookingController.updateBooking
);

router.post(
  '/:id/cancel',
  authorizeRoles(USER_ROLES.ADMIN),
  validateRequest(cancelBookingSchema),
  bookingController.cancelBooking
);

// Admin Locking Controls
router.post(
  '/:id/unlock',
  authorizeRoles(USER_ROLES.ADMIN),
  bookingController.adminUnlockBooking
);

router.post(
  '/:id/lock',
  authorizeRoles(USER_ROLES.ADMIN),
  bookingController.adminLockBooking
);

export default router;
