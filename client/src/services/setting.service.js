import api from './api';

export const settingService = {
  async getSettings() {
    return api.get('/settings');
  },

  async updateSettings(payload) {
    return api.put('/settings', payload);
  },

  async triggerPurge() {
    return api.post('/settings/purge');
  },
};

export default settingService;

