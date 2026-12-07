import api from './api';

export const reportService = {
  async getBookingRegister(params = {}) {
    return api.get('/reports/bookings', { params });
  },

  async getLRRegister(params = {}) {
    return api.get('/reports/lrs', { params });
  },

  async getVehicleUtilization(params = {}) {
    return api.get('/reports/vehicles', { params });
  },

  async getDriverPerformance(params = {}) {
    return api.get('/reports/drivers', { params });
  },

  async getShippingLineVolume(params = {}) {
    return api.get('/reports/shipping-lines', { params });
  },

  async getApproachingCutoffs(params = {}) {
    return api.get('/reports/cutoffs', { params });
  },

  async getPendingPODs(params = {}) {
    return api.get('/reports/pending-pods', { params });
  },

  async getContainerRetention(params = {}) {
    return api.get('/reports/container-retention', { params });
  },

  async getCustomerRevenue(params = {}) {
    return api.get('/reports/customers', { params });
  },

  async getProfitAndLoss(params = {}) {
    return api.get('/reports/pnl', { params });
  },

  async getOfficeCashbook(params = {}) {
    return api.get('/reports/office-cashbook', { params });
  },

  async getFuelPumpLedger(params = {}) {
    return api.get('/reports/fuel-pumps', { params });
  },

  async getYardPDPassbook(params = {}) {
    return api.get('/reports/yard-pd', { params });
  },

  async getCrossCompanyFleet(params = {}) {
    return api.get('/reports/cross-company-fleet', { params });
  },

  async getQuotationVsActualPnL(params = {}) {
    return api.get('/reports/quotation-pnl', { params });
  },
};

export default reportService;

