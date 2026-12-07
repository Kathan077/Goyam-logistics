import { Router } from 'express';
import inquiryController from '../controllers/inquiry.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorizeRoles, authorizeModule } from '../middlewares/roleCheck.middleware.js';
import { validateRequest } from '../middlewares/validateRequest.middleware.js';
import { createInquirySchema, updateInquirySchema } from '../validators/inquiry.validator.js';
import { USER_ROLES } from '../constants/roles.js';

const router = Router();

router.use(authenticate);
router.use(authorizeModule('inquiries'));

router.get('/next-preview', inquiryController.getNextQuotationPreview);
router.get('/match-rate', inquiryController.matchCustomerRateCard);
router.get('/stats', inquiryController.getInquiryStats);
router.get('/', inquiryController.getInquiries);
router.get('/:id/quotation-pdf', inquiryController.downloadQuotationPdf);
router.get('/:id', inquiryController.getInquiryById);

router.post(
  '/',
  authorizeRoles(
    USER_ROLES.ADMIN,
    USER_ROLES.BOOKING_EXECUTIVE,
    USER_ROLES.OPERATIONS_EXECUTIVE,
    USER_ROLES.EMPLOYEE
  ),
  validateRequest(createInquirySchema),
  inquiryController.createInquiry
);

router.put(
  '/:id',
  authorizeRoles(
    USER_ROLES.ADMIN,
    USER_ROLES.BOOKING_EXECUTIVE,
    USER_ROLES.OPERATIONS_EXECUTIVE,
    USER_ROLES.EMPLOYEE
  ),
  validateRequest(updateInquirySchema),
  inquiryController.updateInquiry
);

router.post(
  '/:id/convert',
  authorizeRoles(
    USER_ROLES.ADMIN,
    USER_ROLES.BOOKING_EXECUTIVE,
    USER_ROLES.EMPLOYEE
  ),
  inquiryController.convertInquiryToBooking
);

router.delete(
  '/:id',
  authorizeRoles(
    USER_ROLES.ADMIN,
    USER_ROLES.BOOKING_EXECUTIVE,
    USER_ROLES.EMPLOYEE
  ),
  inquiryController.deleteInquiry
);

export default router;

