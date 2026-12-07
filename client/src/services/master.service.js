export * from './customer.service';
export { default } from './customer.service';
import api from './api';

export const locationService = {
  async getLocations(params = {}) {
    return api.get('/masters/locations', { params });
  },

  async createLocation(data) {
    return api.post('/masters/locations', data);
  },

  async updateLocation(id, data) {
    return api.put(`/masters/locations/${id}`, data);
  },

  async toggleLocationStatus(id) {
    return api.delete(`/masters/locations/${id}`);
  },

  async topUpLocationPD(id, data) {
    return api.post(`/masters/locations/${id}/pd-topup`, data);
  },

  async getLocationPDLedger(id) {
    return api.get(`/masters/locations/${id}/pd-ledger`);
  },

  async seedStandardHubs() {
    return api.post('/masters/locations/seed-standard-hubs');
  },
};

export const shippingLineService = {
  async getShippingLines(params = {}) {
    return api.get('/masters/shipping-lines', { params });
  },

  async createShippingLine(data) {
    return api.post('/masters/shipping-lines', data);
  },

  async updateShippingLine(id, data) {
    return api.put(`/masters/shipping-lines/${id}`, data);
  },

  async toggleShippingLineStatus(id) {
    return api.delete(`/masters/shipping-lines/${id}`);
  },
};

export const distanceService = {
  async getDistances(params = {}) {
    return api.get('/masters/distances', { params });
  },

  async createDistance(data) {
    return api.post('/masters/distances', data);
  },

  async updateDistance(id, data) {
    return api.put(`/masters/distances/${id}`, data);
  },

  async toggleDistanceStatus(id) {
    return api.delete(`/masters/distances/${id}`);
  },
};

export const consignorService = {
  async getConsignors(params = {}) {
    return api.get('/masters/consignors', { params });
  },

  async getConsignorStats(params = {}) {
    return api.get('/masters/consignors/stats', { params });
  },

  async createConsignor(data) {
    return api.post('/masters/consignors', data);
  },

  async updateConsignor(id, data) {
    return api.put(`/masters/consignors/${id}`, data);
  },

  async toggleConsignorStatus(id) {
    return api.delete(`/masters/consignors/${id}`);
  },
};

export const officeService = {
  async getOffices(params = {}) {
    return api.get('/masters/offices', { params });
  },

  async createOffice(data) {
    return api.post('/masters/offices', data);
  },

  async updateOffice(id, data) {
    return api.put(`/masters/offices/${id}`, data);
  },

  async toggleOfficeStatus(id) {
    return api.delete(`/masters/offices/${id}`);
  },

  async topUpOfficeCash(id, data) {
    return api.post(`/masters/offices/${id}/cash-topup`, data);
  },

  async getOfficeCashbook(id, params = {}) {
    return api.get(`/masters/offices/${id}/cash-ledger`, { params });
  },
};

export const expenseHeadService = {
  async getExpenseHeads(params = {}) {
    return api.get('/masters/expense-heads', { params });
  },

  async createExpenseHead(data) {
    return api.post('/masters/expense-heads', data);
  },

  async updateExpenseHead(id, data) {
    return api.put(`/masters/expense-heads/${id}`, data);
  },

  async toggleExpenseHeadStatus(id) {
    return api.delete(`/masters/expense-heads/${id}`);
  },
};

export const fuelPumpService = {
  async getFuelPumps(params = {}) {
    return api.get('/masters/fuel-pumps', { params });
  },

  async getPumps(params = {}) {
    return api.get('/masters/fuel-pumps', { params });
  },

  async createFuelPump(data) {
    return api.post('/masters/fuel-pumps', data);
  },

  async updateFuelPump(id, data) {
    return api.put(`/masters/fuel-pumps/${id}`, data);
  },

  async toggleFuelPumpStatus(id) {
    return api.delete(`/masters/fuel-pumps/${id}`);
  },
};
