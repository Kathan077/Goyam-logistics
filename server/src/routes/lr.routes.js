import { Router } from 'express';
import lrController from '../controllers/lr.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorizeRoles } from '../middlewares/roleCheck.middleware.js';
import { validateRequest } from '../middlewares/validateRequest.middleware.js';
import { uploadPod } from '../config/multer.js';
import {
  createLRSchema,
  updateLRStatusSchema,
} from '../validators/lr.validator.js';
import { USER_ROLES } from '../constants/roles.js';

const router = Router();

// Protect all LR routes with authentication
router.use(authenticate);

// Dashboards & Analytics
router.get('/stats', lrController.getLRStats);

// Main LR CRUD
router.post(
  '/',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE),
  validateRequest(createLRSchema),
  lrController.createLR
);

router.get('/', lrController.getLRs);
router.get('/:id', lrController.getLRById);

router.put(
  '/:id',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.ACCOUNTS),
  lrController.updateLR
);

// Lifecycle Status Transitions
router.patch(
  '/:id/status',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE),
  validateRequest(updateLRStatusSchema),
  lrController.updateLRStatus
);

// High-speed PDF Document Generation & Download
router.get('/:id/pdf', lrController.downloadLRPdf);

// Proof of Delivery (POD) Upload
router.post(
  '/:id/pod',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.ACCOUNTS),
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
