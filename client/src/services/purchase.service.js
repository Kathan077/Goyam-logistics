import api from './api';

export const purchaseService = {
  async getPurchases(params = {}) {
    return api.get('/purchases', { params });
  },

  async getPurchaseStats(params = {}) {
    return api.get('/purchases/stats', { params });
  },

  async getPurchaseById(id) {
    return api.get(`/purchases/${id}`);
  },

  async createPurchase(data) {
    return api.post('/purchases', data);
  },

  async updatePurchase(id, data) {
    return api.put(`/purchases/${id}`, data);
  },

  async deletePurchase(id) {
    return api.delete(`/purchases/${id}`);
  },
};

export default purchaseService;

