import { Router } from 'express';
import customerMasterController from '../controllers/customerMaster.controller.js';
import shippingLineMasterController from '../controllers/shippingLineMaster.controller.js';
import vehicleMasterController from '../controllers/vehicleMaster.controller.js';
import driverMasterController from '../controllers/driverMaster.controller.js';
import locationMasterController from '../controllers/locationMaster.controller.js';
import distanceMasterController from '../controllers/distanceMaster.controller.js';
import expenseHeadMasterController from '../controllers/expenseHeadMaster.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorizeRoles } from '../middlewares/roleCheck.middleware.js';
import { validateRequest } from '../middlewares/validateRequest.middleware.js';
import {
  customerMasterSchema,
  shippingLineMasterSchema,
  vehicleMasterSchema,
  driverMasterSchema,
  locationMasterSchema,
  distanceMasterSchema,
  expenseHeadMasterSchema,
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
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.BOOKING_EXECUTIVE),
  validateRequest(customerMasterSchema),
  customerMasterController.createCustomer
);
router.get('/customers', customerMasterController.getCustomers);
router.get('/customers/stats', customerMasterController.getCustomerStats);
router.get('/customers/:id', customerMasterController.getCustomerById);
router.put(
  '/customers/:id',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.BOOKING_EXECUTIVE),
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
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.BOOKING_EXECUTIVE),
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
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE),
  validateRequest(vehicleMasterSchema),
  vehicleMasterController.createVehicle
);
router.get('/vehicles', vehicleMasterController.getVehicles);
router.get('/vehicles/stats', vehicleMasterController.getVehicleStats);
router.get('/vehicles/:id', vehicleMasterController.getVehicleById);
router.put(
  '/vehicles/:id',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE),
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
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE),
  validateRequest(driverMasterSchema),
  driverMasterController.createDriver
);
router.get('/drivers', driverMasterController.getDrivers);
router.get('/drivers/stats', driverMasterController.getDriverStats);
router.get('/drivers/:id', driverMasterController.getDriverById);
router.put(
  '/drivers/:id',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE),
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
  '/locations',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE),
  validateRequest(locationMasterSchema),
  locationMasterController.createLocation
);
router.get('/locations', locationMasterController.getLocations);
router.get('/locations/:id', locationMasterController.getLocationById);
router.put(
  '/locations/:id',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE),
  locationMasterController.updateLocation
);
router.delete(
  '/locations/:id',
  authorizeRoles(USER_ROLES.ADMIN),
  locationMasterController.deleteLocation
);

// ==========================================
// 6. DISTANCE MASTER
// ==========================================
router.get('/distances/lookup', distanceMasterController.lookupDistance);
router.post(
  '/distances',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE),
  validateRequest(distanceMasterSchema),
  distanceMasterController.createDistance
);
router.get('/distances', distanceMasterController.getDistances);
router.get('/distances/:id', distanceMasterController.getDistanceById);
router.put(
  '/distances/:id',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.OPERATIONS_EXECUTIVE),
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
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.ACCOUNTS),
  validateRequest(expenseHeadMasterSchema),
  expenseHeadMasterController.createExpenseHead
);
router.get('/expense-heads', expenseHeadMasterController.getExpenseHeads);
router.get('/expense-heads/:id', expenseHeadMasterController.getExpenseHeadById);
router.put(
  '/expense-heads/:id',
  authorizeRoles(USER_ROLES.ADMIN, USER_ROLES.ACCOUNTS),
  expenseHeadMasterController.updateExpenseHead
);
router.delete(
  '/expense-heads/:id',
  authorizeRoles(USER_ROLES.ADMIN),
  expenseHeadMasterController.deleteExpenseHead
);

export default router;
