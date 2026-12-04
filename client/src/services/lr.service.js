import api from './api';

export const lrService = {
  /**
   * Get paginated LRs
   */
  async getLRs(params = {}) {
    return api.get('/lrs', { params });
  },

  /**
   * Read-only preview of the next per-company LR Number
   */
  async getNextNumber(params = {}) {
    return api.get('/lrs/next-number', { params });
  },

  /**
   * Get single LR by ID
   */
  async getLRById(id) {
    return api.get(`/lrs/${id}`);
  },

  /**
   * Create a new LR
   */
  async createLR(data) {
    return api.post('/lrs', data);
  },

  /**
   * Update an existing LR
   */
  async updateLR(id, data) {
    return api.put(`/lrs/${id}`, data);
  },

  /**
   * Update LR lifecycle status
   */
  async updateStatus(id, statusData) {
    return api.patch(`/lrs/${id}/status`, statusData);
  },

  /**
   * Get dashboard LR statistics & summary
   */
  async getLRStats(params = {}) {
    return api.get('/lrs/stats', { params });
  },

  /**
   * Download LR PDF document (Company Copy or Driver Copy)
   */
  async downloadPdf(id, copyType = 'COMPANY') {
    return api.get(`/lrs/${id}/pdf`, {
      params: { copy: copyType },
      responseType: 'blob',
    });
  },

  /**
   * Upload POD document
   */
  async uploadPOD(id, formData) {
    return api.post(`/lrs/${id}/pod`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  /**
   * Admin: Unlock a closed LR
   */
  async adminUnlock(id) {
    return api.post(`/lrs/${id}/unlock`);
  },

  /**
   * Calculate Google Maps / Corridor multi-segment distance, shortest route & tolls
   */
  async calculateRoute(payload) {
    return api.post('/routes/calculate', payload);
  },
};

export default lrService;
