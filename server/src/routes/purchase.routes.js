import { Router } from 'express';
import purchaseController from '../controllers/purchase.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorizeRoles, authorizeModule } from '../middlewares/roleCheck.middleware.js';
import { validateRequest } from '../middlewares/validateRequest.middleware.js';
import { createPurchaseSchema, updatePurchaseSchema } from '../validators/purchase.validator.js';
import { USER_ROLES } from '../constants/roles.js';

const router = Router();

router.use(authenticate);
router.use(authorizeModule('purchasing'));

router.get('/stats', purchaseController.getPurchaseStats);
router.get('/', purchaseController.getPurchases);
router.get('/:id', purchaseController.getPurchaseById);

router.post(
  '/',
  authorizeRoles(
    USER_ROLES.ADMIN,
    USER_ROLES.ACCOUNTS,
    USER_ROLES.OPERATIONS_EXECUTIVE,
    USER_ROLES.BOOKING_EXECUTIVE,
    USER_ROLES.EMPLOYEE
  ),
  validateRequest(createPurchaseSchema),
  purchaseController.createPurchase
);

router.put(
  '/:id',
  authorizeRoles(
    USER_ROLES.ADMIN,
    USER_ROLES.ACCOUNTS,
    USER_ROLES.OPERATIONS_EXECUTIVE,
    USER_ROLES.EMPLOYEE
  ),
  validateRequest(updatePurchaseSchema),
  purchaseController.updatePurchase
);

router.delete(
  '/:id',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.ACCOUNTS),
  purchaseController.deletePurchase
);

export default router;

