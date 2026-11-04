import api from './api';

export const containerRegisterService = {
  /**
   * Get paginated container register with retention countdown & KPI stats
   */
  async getRegister(params = {}) {
    return api.get('/container-register', { params });
  },

  /**
   * Validate container availability against active register
   */
  async validateContainer(containerNumber, excludeLRId = null) {
    return api.get(`/container-register/validate/${encodeURIComponent(containerNumber)}`, {
      params: { excludeLRId }
    });
  },

  /**
   * Manually release container (Gate-out / handed back to line yard)
   */
  async releaseContainer(id, reason = '') {
    return api.post(`/container-register/release/${id}`, { reason });
  },

  /**
   * Admin override duplicate block
   */
  async overrideDuplicate(data) {
    return api.post('/container-register/override', data);
  }
};

export default containerRegisterService;
