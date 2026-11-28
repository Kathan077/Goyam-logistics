import { Router } from 'express';
import settingController from '../controllers/setting.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorizeRoles, authorizeModule } from '../middlewares/roleCheck.middleware.js';
import { validateRequest } from '../middlewares/validateRequest.middleware.js';
import { updateSettingSchema } from '../validators/setting.validator.js';
import { USER_ROLES } from '../constants/roles.js';

const router = Router();

router.use(authenticate);
router.use(authorizeModule('settings'));

// Read current system settings
router.get('/', settingController.getSettings);

// Update retention days (30 to 60) & system rules (Admin only)
router.put(
  '/',
  authorizeRoles(USER_ROLES.ADMIN),
  validateRequest(updateSettingSchema),
  settingController.updateSettings
);

// Trigger manual retention purge (Admin only)
router.post(
  '/purge',
  authorizeRoles(USER_ROLES.ADMIN),
  settingController.triggerManualPurge
);

export default router;
