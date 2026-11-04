import { Router } from 'express';
import auditController from '../controllers/audit.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorizeRoles } from '../middlewares/roleCheck.middleware.js';
import { USER_ROLES } from '../constants/roles.js';

const router = Router();

// Audit logs are strictly reserved for Administrators (SRS Section 12)
router.use(authenticate, authorizeRoles(USER_ROLES.ADMIN));

router.get('/', auditController.getAuditLogs);
router.get('/trail/:entity/:entity_id', auditController.getEntityAuditTrail);

export default router;
