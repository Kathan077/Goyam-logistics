import api from './api';

export const driverService = {
  /**
   * Fetch paginated & filtered drivers
   */
  async getDrivers(params = {}) {
    return api.get('/masters/drivers', { params });
  },

  /**
   * Fetch aggregate driver statistics & KPI metrics
   */
  async getDriverStats(params = {}) {
    return api.get('/masters/drivers/stats', { params });
  },

  /**
   * Fetch single driver by ID
   */
  async getDriverById(id) {
    return api.get(`/masters/drivers/${id}`);
  },

  /**
   * Create new driver
   */
  async createDriver(data) {
    return api.post('/masters/drivers', data);
  },

  /**
   * Update existing driver
   */
  async updateDriver(id, data) {
    return api.put(`/masters/drivers/${id}`, data);
  },

  /**
   * Soft-delete / Toggle active status of driver
   */
  async toggleDriverStatus(id) {
    return api.delete(`/masters/drivers/${id}`);
  },

  /**
   * Alias for toggleDriverStatus
   */
  async deleteDriver(id) {
    return api.delete(`/masters/drivers/${id}`);
  },

  /**
   * Upload or update a Year-Wise Driver Document (PDF / Image / Office Doc)
   */
  async uploadDocument(driverId, formData) {
    return api.post(`/masters/drivers/${driverId}/documents`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  /**
   * Remove a Driver Document by doc_id or doc_type
   */
  async removeDocument(driverId, docId) {
    return api.delete(`/masters/drivers/${driverId}/documents/${encodeURIComponent(docId)}`);
  },
};

export default driverService;
