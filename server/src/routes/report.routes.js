import { Router } from 'express';
import reportController from '../controllers/report.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorizeRoles, authorizeModule } from '../middlewares/roleCheck.middleware.js';
import { USER_ROLES } from '../constants/roles.js';

const router = Router();

// Protect all reports with authentication & reports module permission
router.use(authenticate);
router.use(authorizeModule('reports'));

// Operational & Volume Reports
router.get('/bookings', reportController.getBookingRegisterReport);
router.get('/lrs', reportController.getLRRegisterReport);
router.get('/vehicles', reportController.getVehicleUtilizationReport);
router.get('/drivers', reportController.getDriverPerformanceReport);
router.get('/shipping-lines', reportController.getShippingLineVolumeReport);
router.get('/cutoffs', reportController.getApproachingCutoffsReport);
router.get('/pending-pods', reportController.getPendingPODReport);
router.get('/container-retention', reportController.getContainerRetentionReport);

// Financial Reports (Protected for Accounts & Admin)
router.get(
  '/customers',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.ACCOUNTS),
  reportController.getCustomerRevenueReport
);

router.get(
  '/pnl',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.ACCOUNTS),
  reportController.getTripPnLReport
);

// Reconciliation & Multi-Entity Ledger Reports
router.get('/office-cashbook', reportController.getOfficeCashbookReport);
router.get('/fuel-pumps', reportController.getFuelPumpLedgerReport);
router.get('/yard-pd', reportController.getYardPDPassbookReport);
router.get('/cross-company-fleet', reportController.getCrossCompanyFleetReport);
router.get(
  '/quotation-pnl',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.ACCOUNTS),
  reportController.getQuotationVsActualPnLReport
);

export default router;
