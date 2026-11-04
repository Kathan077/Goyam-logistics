import auditService from '../services/audit.service.js';
import { ApiResponse } from '../utils/apiResponse.js';

export const getAuditLogs = async (req, res, next) => {
  try {
    const result = await auditService.getAuditLogs(req.query, {
      page: req.query.page,
      limit: req.query.limit,
    });
    return ApiResponse.paginated(res, result.logs, {
      page: result.page,
      limit: req.query.limit || 50,
      total: result.total,
      totalPages: result.totalPages,
    });
  } catch (error) {
    next(error);
  }
};

export const getEntityAuditTrail = async (req, res, next) => {
  try {
    const { entity, entity_id } = req.params;
    const trail = await auditService.getEntityAuditTrail(entity, entity_id);
    return ApiResponse.success(res, trail, `Audit trail for ${entity} ${entity_id} fetched successfully`);
  } catch (error) {
    next(error);
  }
};

export default {
  getAuditLogs,
  getEntityAuditTrail,
};
