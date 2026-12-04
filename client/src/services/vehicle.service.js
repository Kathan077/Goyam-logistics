import api from './api';

export const vehicleService = {
  /**
   * Fetch paginated & filtered vehicles
   */
  async getVehicles(params = {}) {
    return api.get('/masters/vehicles', { params });
  },

  /**
   * Fetch aggregate vehicle statistics & KPI metrics
   */
  async getVehicleStats(params = {}) {
    return api.get('/masters/vehicles/stats', { params });
  },

  /**
   * Fetch single vehicle by ID
   */
  async getVehicleById(id) {
    return api.get(`/masters/vehicles/${id}`);
  },

  /**
   * Create new vehicle
   */
  async createVehicle(data) {
    return api.post('/masters/vehicles', data);
  },

  /**
   * Update existing vehicle
   */
  async updateVehicle(id, data) {
    return api.put(`/masters/vehicles/${id}`, data);
  },

  /**
   * Toggle active/inactive status of vehicle
   */
  async toggleVehicleStatus(id) {
    return api.delete(`/masters/vehicles/${id}`);
  },

  /**
   * Alias for toggleVehicleStatus
   */
  async deleteVehicle(id) {
    return api.delete(`/masters/vehicles/${id}`);
  },

  /**
   * Fetch all active Operating Companies for Vehicle Ownership assignment
   */
  async getCompanies() {
    return api.get('/companies');
  },

  /**
   * Upload or update a Year-Wise Vehicle Document (PDF / Image / Office Doc)
   */
  async uploadDocument(vehicleId, formData) {
    return api.post(`/masters/vehicles/${vehicleId}/documents`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  /**
   * Remove a Vehicle Document by doc_id or doc_type
   */
  async removeDocument(vehicleId, docId) {
    return api.delete(`/masters/vehicles/${vehicleId}/documents/${encodeURIComponent(docId)}`);
  },
};

export default vehicleService;

