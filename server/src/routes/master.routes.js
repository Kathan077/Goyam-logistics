import { Router } from 'express';
import customerMasterController from '../controllers/customerMaster.controller.js';
import shippingLineMasterController from '../controllers/shippingLineMaster.controller.js';
import vehicleMasterController from '../controllers/vehicleMaster.controller.js';
import driverMasterController from '../controllers/driverMaster.controller.js';
import locationMasterController from '../controllers/locationMaster.controller.js';
import distanceMasterController from '../controllers/distanceMaster.controller.js';
import expenseHeadMasterController from '../controllers/expenseHeadMaster.controller.js';
import consignorConsigneeMasterController from '../controllers/consignorConsigneeMaster.controller.js';
import officeMasterController from '../controllers/officeMaster.controller.js';
import fuelPumpMasterController from '../controllers/fuelPumpMaster.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorizeRoles, authorizeModule } from '../middlewares/roleCheck.middleware.js';
import { validateRequest } from '../middlewares/validateRequest.middleware.js';
import { uploadCustomerDoc, uploadVehicleDoc, uploadDriverDoc } from '../config/multer.js';
import {
  customerMasterSchema,
  shippingLineMasterSchema,
  vehicleMasterSchema,
  driverMasterSchema,
  locationMasterSchema,
  distanceMasterSchema,
  expenseHeadMasterSchema,
  consignorConsigneeMasterSchema,
  officeMasterSchema,
  fuelPumpMasterSchema,
} from '../validators/master.validator.js';
import { USER_ROLES } from '../constants/roles.js';

const router = Router();

// Protect all master routes with authentication
router.use(authenticate);

// ==========================================
// 1. CUSTOMER MASTER
// ==========================================
router.post(
  '/customers',
  authorizeModule('customers'),
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.BOOKING_EXECUTIVE, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.EMPLOYEE),
  validateRequest(customerMasterSchema),
  customerMasterController.createCustomer
);
router.get('/customers', customerMasterController.getCustomers);
router.get('/customers/stats', customerMasterController.getCustomerStats);
router.get('/customers/next-code', customerMasterController.getNextCustomerCode);
router.post(
  '/customers/kyc-pdf-preview',
  authorizeModule('customers'),
  customerMasterController.downloadCustomerKycPdfPreview
);
router.get('/customers/:id/kyc-pdf', authorizeModule('customers'), customerMasterController.downloadCustomerKycPdf);
router.post(
  '/customers/:id/documents',
  authorizeModule('customers'),
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.BOOKING_EXECUTIVE, USER_ROLES.EMPLOYEE),
  uploadCustomerDoc,
  customerMasterController.uploadCustomerDocument
);
router.delete(
  '/customers/:id/documents/:docType',
  authorizeModule('customers'),
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.BOOKING_EXECUTIVE, USER_ROLES.EMPLOYEE),
  customerMasterController.deleteCustomerDocument
);
router.get('/customers/:id', customerMasterController.getCustomerById);
router.put(
  '/customers/:id',
  authorizeModule('customers'),
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.BOOKING_EXECUTIVE, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.EMPLOYEE),
  customerMasterController.updateCustomer
);
router.delete(
  '/customers/:id',
  authorizeRoles(USER_ROLES.ADMIN),
  customerMasterController.deleteCustomer
);

// ==========================================
// 2. SHIPPING LINE MASTER
// ==========================================
router.post(
  '/shipping-lines',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.BOOKING_EXECUTIVE, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.EMPLOYEE),
  validateRequest(shippingLineMasterSchema),
  shippingLineMasterController.createShippingLine
);
router.get('/shipping-lines', shippingLineMasterController.getShippingLines);
router.get('/shipping-lines/:id', shippingLineMasterController.getShippingLineById);
router.put(
  '/shipping-lines/:id',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.BOOKING_EXECUTIVE),
  shippingLineMasterController.updateShippingLine
);
router.delete(
  '/shipping-lines/:id',
  authorizeRoles(USER_ROLES.ADMIN),
  shippingLineMasterController.deleteShippingLine
);

// ==========================================
// 3. VEHICLE MASTER
// ==========================================
router.post(
  '/vehicles',
  authorizeModule('vehicles'),
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.EMPLOYEE),
  validateRequest(vehicleMasterSchema),
  vehicleMasterController.createVehicle
);
router.get('/vehicles', vehicleMasterController.getVehicles);
router.get('/vehicles/stats', vehicleMasterController.getVehicleStats);
router.post(
  '/vehicles/:id/documents',
  authorizeModule('vehicles'),
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.EMPLOYEE),
  uploadVehicleDoc,
  vehicleMasterController.uploadVehicleDocument
);
router.delete(
  '/vehicles/:id/documents/:docId',
  authorizeModule('vehicles'),
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.EMPLOYEE),
  vehicleMasterController.deleteVehicleDocument
);
router.get('/vehicles/:id', vehicleMasterController.getVehicleById);
router.put(
  '/vehicles/:id',
  authorizeModule('vehicles'),
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.EMPLOYEE),
  vehicleMasterController.updateVehicle
);
router.delete(
  '/vehicles/:id',
  authorizeRoles(USER_ROLES.ADMIN),
  vehicleMasterController.deleteVehicle
);

// ==========================================
// 4. DRIVER MASTER
// ==========================================
router.post(
  '/drivers',
  authorizeModule('drivers'),
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.EMPLOYEE),
  validateRequest(driverMasterSchema),
  driverMasterController.createDriver
);
router.get('/drivers', driverMasterController.getDrivers);
router.get('/drivers/next-id', driverMasterController.getNextDriverIdPreview);
router.get('/drivers/stats', driverMasterController.getDriverStats);
router.get('/drivers/:id/dossier-pdf', driverMasterController.downloadDriverDossierPdf);
router.post(
  '/drivers/:id/documents',
  authorizeModule('drivers'),
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.EMPLOYEE),
  uploadDriverDoc,
  driverMasterController.uploadDriverDocument
);
router.delete(
  '/drivers/:id/documents/:docId',
  authorizeModule('drivers'),
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.EMPLOYEE),
  driverMasterController.deleteDriverDocument
);
router.get('/drivers/:id', driverMasterController.getDriverById);
router.put(
  '/drivers/:id',
  authorizeModule('drivers'),
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.EMPLOYEE),
  driverMasterController.updateDriver
);
router.delete(
  '/drivers/:id',
  authorizeRoles(USER_ROLES.ADMIN),
  driverMasterController.deleteDriver
);

// ==========================================
// 5. LOCATION MASTER
// ==========================================
router.post(
  '/locations/seed-standard-hubs',
  authorizeModule('locations'),
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.BOOKING_EXECUTIVE, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.EMPLOYEE),
  locationMasterController.seedStandardHubs
);
router.post(
  '/locations',
  authorizeModule('locations'),
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.BOOKING_EXECUTIVE, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.EMPLOYEE),
  validateRequest(locationMasterSchema),
  locationMasterController.createLocation
);
router.get('/locations', locationMasterController.getLocations);
router.get('/locations/:id', locationMasterController.getLocationById);
router.put(
  '/locations/:id',
  authorizeModule('locations'),
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.EMPLOYEE),
  locationMasterController.updateLocation
);
router.delete(
  '/locations/:id',
  authorizeRoles(USER_ROLES.ADMIN),
  locationMasterController.deleteLocation
);
router.post(
  '/locations/:id/pd-topup',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.ACCOUNTS),
  locationMasterController.topUpLocationPD
);
router.get('/locations/:id/pd-ledger', locationMasterController.getLocationPDLedger);

// ==========================================
// 6. DISTANCE MASTER
// ==========================================
router.get('/distances/lookup', distanceMasterController.lookupDistance);
router.post(
  '/distances',
  authorizeModule('locations'),
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.EMPLOYEE),
  validateRequest(distanceMasterSchema),
  distanceMasterController.createDistance
);
router.get('/distances', distanceMasterController.getDistances);
router.get('/distances/:id', distanceMasterController.getDistanceById);
router.put(
  '/distances/:id',
  authorizeModule('locations'),
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.EMPLOYEE),
  distanceMasterController.updateDistance
);
router.delete(
  '/distances/:id',
  authorizeRoles(USER_ROLES.ADMIN),
  distanceMasterController.deleteDistance
);

// ==========================================
// 7. EXPENSE HEAD MASTER
// ==========================================
router.post(
  '/expense-heads',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.ACCOUNTS, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.BOOKING_EXECUTIVE, USER_ROLES.EMPLOYEE),
  validateRequest(expenseHeadMasterSchema),
  expenseHeadMasterController.createExpenseHead
);
router.get('/expense-heads', expenseHeadMasterController.getExpenseHeads);
router.get('/expense-heads/:id', expenseHeadMasterController.getExpenseHeadById);
router.put(
  '/expense-heads/:id',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.ACCOUNTS, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.BOOKING_EXECUTIVE, USER_ROLES.EMPLOYEE),
  expenseHeadMasterController.updateExpenseHead
);
router.delete(
  '/expense-heads/:id',
  authorizeRoles(USER_ROLES.ADMIN),
  expenseHeadMasterController.deleteExpenseHead
);

// ==========================================
// 8. CONSIGNOR & CONSIGNEE MASTER
// ==========================================
router.post(
  '/consignors',
  authorizeModule('customers'),
  authorizeRoles(
    USER_ROLES.ADMIN,
    USER_ROLES.BOOKING_EXECUTIVE,
    USER_ROLES.OPERATIONS_EXECUTIVE,
    USER_ROLES.EMPLOYEE
  ),
  validateRequest(consignorConsigneeMasterSchema),
  consignorConsigneeMasterController.createConsignorConsignee
);
router.get('/consignors', consignorConsigneeMasterController.getConsignorConsignees);
router.get('/consignors/stats', consignorConsigneeMasterController.getConsignorConsigneeStats);
router.get('/consignors/:id', consignorConsigneeMasterController.getConsignorConsigneeById);
router.put(
  '/consignors/:id',
  authorizeModule('customers'),
  authorizeRoles(
    USER_ROLES.ADMIN,
    USER_ROLES.BOOKING_EXECUTIVE,
    USER_ROLES.OPERATIONS_EXECUTIVE,
    USER_ROLES.EMPLOYEE
  ),
  consignorConsigneeMasterController.updateConsignorConsignee
);
router.delete(
  '/consignors/:id',
  authorizeRoles(USER_ROLES.ADMIN),
  consignorConsigneeMasterController.deleteConsignorConsignee
);

// ==========================================
// 9. OFFICE / BRANCH MASTER (Sanand, Khodiyar, etc.)
// ==========================================
router.get('/offices', officeMasterController.getOffices);
router.get('/offices/:id', officeMasterController.getOfficeById);
router.post(
  '/offices',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.ACCOUNTS),
  validateRequest(officeMasterSchema),
  officeMasterController.createOffice
);
router.put(
  '/offices/:id',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.ACCOUNTS),
  officeMasterController.updateOffice
);
router.delete(
  '/offices/:id',
  authorizeRoles(USER_ROLES.ADMIN),
  officeMasterController.deleteOffice
);
router.post(
  '/offices/:id/cash-topup',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.ACCOUNTS),
  officeMasterController.topUpOfficeCash
);
router.get('/offices/:id/cash-ledger', officeMasterController.getOfficeCashbook);

// ==========================================
// 10. FUEL PUMP MASTER
// ==========================================
router.get('/fuel-pumps', fuelPumpMasterController.getFuelPumps);
router.get('/fuel-pumps/:id', fuelPumpMasterController.getFuelPumpById);
router.post(
  '/fuel-pumps',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.ACCOUNTS, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.BOOKING_EXECUTIVE, USER_ROLES.EMPLOYEE),
  validateRequest(fuelPumpMasterSchema),
  fuelPumpMasterController.createFuelPump
);
router.put(
  '/fuel-pumps/:id',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.ACCOUNTS, USER_ROLES.OPERATIONS_EXECUTIVE, USER_ROLES.BOOKING_EXECUTIVE, USER_ROLES.EMPLOYEE),
  fuelPumpMasterController.updateFuelPump
);
router.delete(
  '/fuel-pumps/:id',
  authorizeRoles(USER_ROLES.ADMIN),
  fuelPumpMasterController.deleteFuelPump
);

export default router;
