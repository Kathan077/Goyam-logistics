import { Router } from 'express';
import {
  getContainerRegister,
  validateContainer,
  releaseContainerById,
  overrideContainer,
} from '../controllers/containerRegister.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorizeRoles, authorizeModule } from '../middlewares/roleCheck.middleware.js';
import { USER_ROLES } from '../constants/roles.js';

const router = Router();

// Protect all container register routes with auth & module permission
router.use(authenticate);
router.use(authorizeModule('container_register'));

// 1. List active containers with retention countdown and KPI metrics
router.get('/', getContainerRegister);

// 2. Validate container availability (duplicate block check)
router.get('/validate/:containerNumber', validateContainer);

// 3. Manually release container (Gate-out / handed back to line yard)
router.post('/release/:id', releaseContainerById);

// 4. Admin override duplicate container block
router.post(
  '/override',
  authorizeRoles(USER_ROLES.ADMIN),
  overrideContainer
);

export default router;
