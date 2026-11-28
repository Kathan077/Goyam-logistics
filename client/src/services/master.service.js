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
