import reportService from '../services/report.service.js';
import { ApiResponse } from '../utils/apiResponse.js';

const getCompanyScope = (req) => {
  const raw = req.headers['x-company-id'] || req.query.company;
  return raw && raw !== 'undefined' && raw !== 'null' ? raw : undefined;
};

export const getBookingRegisterReport = async (req, res, next) => {
  try {
    const company = getCompanyScope(req);
    const data = await reportService.getBookingRegisterReport({ ...req.query, ...(company ? { company } : {}) });
    return ApiResponse.success(res, data, 'Booking register report generated successfully');
  } catch (error) {
    next(error);
  }
};

export const getLRRegisterReport = async (req, res, next) => {
  try {
    const company = getCompanyScope(req);
    const data = await reportService.getLRRegisterReport({ ...req.query, ...(company ? { company } : {}) });
    return ApiResponse.success(res, data, 'LR movement register report generated successfully');
  } catch (error) {
    next(error);
  }
};

export const getVehicleUtilizationReport = async (req, res, next) => {
  try {
    const company = getCompanyScope(req);
    const data = await reportService.getVehicleUtilizationReport({ ...req.query, ...(company ? { company } : {}) });
    return ApiResponse.success(res, data, 'Vehicle utilization report generated successfully');
  } catch (error) {
    next(error);
  }
};

export const getDriverPerformanceReport = async (req, res, next) => {
  try {
    const company = getCompanyScope(req);
    const data = await reportService.getDriverPerformanceReport({ ...req.query, ...(company ? { company } : {}) });
    return ApiResponse.success(res, data, 'Driver performance report generated successfully');
  } catch (error) {
    next(error);
  }
};

export const getCustomerRevenueReport = async (req, res, next) => {
  try {
    const company = getCompanyScope(req);
    const data = await reportService.getCustomerRevenueReport({ ...req.query, ...(company ? { company } : {}) });
    return ApiResponse.success(res, data, 'Customer revenue & volume report generated successfully');
  } catch (error) {
    next(error);
  }
};

export const getShippingLineVolumeReport = async (req, res, next) => {
  try {
    const company = getCompanyScope(req);
    const data = await reportService.getShippingLineVolumeReport({ ...req.query, ...(company ? { company } : {}) });
    return ApiResponse.success(res, data, 'Shipping line container volume report generated successfully');
  } catch (error) {
    next(error);
  }
};

export const getTripPnLReport = async (req, res, next) => {
  try {
    const company = getCompanyScope(req);
    const data = await reportService.getTripPnLReport({ ...req.query, ...(company ? { company } : {}) });
    return ApiResponse.success(res, data, 'Trip P&L report generated successfully');
  } catch (error) {
    next(error);
  }
};

export const getApproachingCutoffsReport = async (req, res, next) => {
  try {
    const hours = parseInt(req.query.hours, 10) || 48;
    const data = await reportService.getApproachingCutoffsReport(hours, getCompanyScope(req));
    return ApiResponse.success(res, data, 'Approaching cut-offs report generated successfully');
  } catch (error) {
    next(error);
  }
};

export const getPendingPODReport = async (req, res, next) => {
  try {
    const data = await reportService.getPendingPODReport(getCompanyScope(req));
    return ApiResponse.success(res, data, 'Pending POD report generated successfully');
  } catch (error) {
    next(error);
  }
};

export const getContainerRetentionReport = async (req, res, next) => {
  try {
    const data = await reportService.getContainerRetentionReport(getCompanyScope(req));
    return ApiResponse.success(res, data, 'Container retention & purge report generated successfully');
  } catch (error) {
    next(error);
  }
};

export const getOfficeCashbookReport = async (req, res, next) => {
  try {
    const company = req.query.allCompanies === 'true' ? undefined : (req.query.company || undefined);
    const data = await reportService.getOfficeCashbookReport({ ...req.query, ...(company ? { company } : {}) });
    return ApiResponse.success(res, data, 'Office petty cashbook report generated successfully');
  } catch (error) {
    next(error);
  }
};

export const getFuelPumpLedgerReport = async (req, res, next) => {
  try {
    const company = req.query.allCompanies === 'true' ? undefined : getCompanyScope(req);
    const data = await reportService.getFuelPumpLedgerReport({ ...req.query, ...(company ? { company } : {}) });
    return ApiResponse.success(res, data, 'Fuel pump ledger report generated successfully');
  } catch (error) {
    next(error);
  }
};

export const getYardPDPassbookReport = async (req, res, next) => {
  try {
    const company = req.query.allCompanies === 'true' ? undefined : (req.query.company || undefined);
    const data = await reportService.getYardPDPassbookReport({ ...req.query, ...(company ? { company } : {}) });
    return ApiResponse.success(res, data, 'Yard PD passbook report generated successfully');
  } catch (error) {
    next(error);
  }
};

export const getCrossCompanyFleetReport = async (req, res, next) => {
  try {
    const data = await reportService.getCrossCompanyFleetReport({ ...req.query });
    return ApiResponse.success(res, data, 'Cross-company fleet usage report generated successfully');
  } catch (error) {
    next(error);
  }
};

export const getQuotationVsActualPnLReport = async (req, res, next) => {
  try {
    const company = req.query.allCompanies === 'true' ? undefined : getCompanyScope(req);
    const data = await reportService.getQuotationVsActualPnLReport({ ...req.query, ...(company ? { company } : {}) });
    return ApiResponse.success(res, data, 'Quotation vs actual LR cost P&L report generated successfully');
  } catch (error) {
    next(error);
  }
};

export default {
  getBookingRegisterReport,
  getLRRegisterReport,
  getVehicleUtilizationReport,
  getDriverPerformanceReport,
  getCustomerRevenueReport,
  getShippingLineVolumeReport,
  getTripPnLReport,
  getApproachingCutoffsReport,
  getPendingPODReport,
  getContainerRetentionReport,
  getOfficeCashbookReport,
  getFuelPumpLedgerReport,
  getYardPDPassbookReport,
  getCrossCompanyFleetReport,
  getQuotationVsActualPnLReport,
};
