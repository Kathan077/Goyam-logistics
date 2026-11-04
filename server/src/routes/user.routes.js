import { Router } from 'express';
import userController from '../controllers/user.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorizeRoles } from '../middlewares/roleCheck.middleware.js';
import { USER_ROLES } from '../constants/roles.js';

const router = Router();

// All user management routes require authentication and ADMIN role
router.use(authenticate, authorizeRoles(USER_ROLES.ADMIN));

router.get('/', userController.listUsers);
router.post('/', userController.createUser);
router.get('/:id', userController.getUserById);
router.put('/:id', userController.updateUser);
router.patch('/:id/status', userController.toggleUserStatus);
router.post('/:id/reset-password', userController.resetPassword);
router.delete('/:id', userController.deleteUser);

export default router;
