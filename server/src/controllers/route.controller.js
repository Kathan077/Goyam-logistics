import routeCalculatorService from '../services/routeCalculator.service.js';
import { ApiResponse } from '../utils/apiResponse.js';

export const calculateRoute = async (req, res, next) => {
  try {
    const result = await routeCalculatorService.calculateRoutePlan(req.body || {});
    return ApiResponse.success(res, result, 'Route & toll estimate calculated successfully');
  } catch (error) {
    next(error);
  }
};

export default { calculateRoute };

