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
   * Peek next auto-generated unique Driver ID (e.g. DRV-0001)
   */
  async getNextDriverId() {
    return api.get('/masters/drivers/next-id');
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

  /**
   * Download complete Driver KYC & History Dossier PDF
   */
  async downloadDossierPdf(driverId) {
    return api.get(`/masters/drivers/${driverId}/dossier-pdf`, {
      responseType: 'blob',
    });
  },
};

export default driverService;
