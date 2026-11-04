import { Router } from 'express';
import authController from '../controllers/auth.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorizeRoles } from '../middlewares/roleCheck.middleware.js';
import { validateRequest } from '../middlewares/validateRequest.middleware.js';
import { authLimiter } from '../middlewares/rateLimiter.middleware.js';
import {
  loginSchema,
  registerUserSchema,
  changePasswordSchema,
} from '../validators/auth.validator.js';
import { USER_ROLES } from '../constants/roles.js';

const router = Router();

// Public Authentication Routes
router.post('/login', authLimiter, validateRequest(loginSchema), authController.login);

// Authenticated User Profile Routes
router.get('/me', authenticate, authController.getProfile);
router.put('/me', authenticate, authController.updateProfile);
router.post(
  '/change-password',
  authenticate,
  validateRequest(changePasswordSchema),
  authController.changePassword
);

// Administrator Staff Management Routes
router.post(
  '/users',
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  validateRequest(registerUserSchema),
  authController.createUser
);

router.get(
  '/users',
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authController.listUsers
);

router.patch(
  '/users/:id/status',
  authenticate,
  authorizeRoles(USER_ROLES.ADMIN),
  authController.toggleUserStatus
);

export default router;
