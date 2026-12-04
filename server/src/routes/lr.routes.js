import { Router } from 'express';
import lrController from '../controllers/lr.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorizeRoles, authorizeModule } from '../middlewares/roleCheck.middleware.js';
import { validateRequest } from '../middlewares/validateRequest.middleware.js';
import { uploadPod } from '../config/multer.js';
import {
  createLRSchema,
  updateLRStatusSchema,
} from '../validators/lr.validator.js';
import { USER_ROLES } from '../constants/roles.js';

const router = Router();

// Protect all LR routes with authentication & Booking/LR module access
router.use(authenticate);
router.use(authorizeModule('bookings'));

// Dashboards & Analytics
router.get('/stats', lrController.getLRStats);
router.get('/next-number', lrController.getNextLRNumberPreview);

// Main LR CRUD
router.post(
  '/',
  authorizeRoles(
    USER_ROLES.ADMIN,
    USER_ROLES.OPERATIONS_EXECUTIVE,
    USER_ROLES.BOOKING_EXECUTIVE,
    USER_ROLES.EMPLOYEE
  ),
  validateRequest(createLRSchema),
  lrController.createLR
);

router.get('/', lrController.getLRs);
router.get('/:id', lrController.getLRById);

router.put(
  '/:id',
  authorizeRoles(
    USER_ROLES.ADMIN,
    USER_ROLES.OPERATIONS_EXECUTIVE,
    USER_ROLES.BOOKING_EXECUTIVE,
    USER_ROLES.ACCOUNTS,
    USER_ROLES.EMPLOYEE
  ),
  lrController.updateLR
);

// Lifecycle Status Transitions
router.patch(
  '/:id/status',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.EMPLOYEE),
  validateRequest(updateLRStatusSchema),
  lrController.updateLRStatus
);

// High-speed PDF Document Generation & Download
router.get('/:id/pdf', lrController.downloadLRPdf);

// Proof of Delivery (POD) Upload
router.post(
  '/:id/pod',
  authorizeRoles(
    USER_ROLES.ADMIN,
    USER_ROLES.OPERATIONS_EXECUTIVE,
    USER_ROLES.ACCOUNTS,
    USER_ROLES.EMPLOYEE
  ),
  uploadPod,
  lrController.uploadPOD
);

// Admin Locking Controls
router.post(
  '/:id/unlock',
  authorizeRoles(USER_ROLES.ADMIN),
  lrController.adminUnlockLR
);

router.post(
  '/:id/lock',
  authorizeRoles(USER_ROLES.ADMIN),
  lrController.adminLockLR
);

export default router;
