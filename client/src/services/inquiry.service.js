import api from './api';

export const inquiryService = {
  async getNextPreview(params = {}) {
    return api.get('/inquiries/next-preview', { params });
  },

  async matchRateCard(params = {}) {
    return api.get('/inquiries/match-rate', { params });
  },

  async getInquiries(params = {}) {
    return api.get('/inquiries', { params });
  },

  async getInquiryStats(params = {}) {
    return api.get('/inquiries/stats', { params });
  },

  async getInquiryById(id) {
    return api.get(`/inquiries/${id}`);
  },

  async createInquiry(data) {
    return api.post('/inquiries', data);
  },

  async updateInquiry(id, data) {
    return api.put(`/inquiries/${id}`, data);
  },

  async deleteInquiry(id) {
    return api.delete(`/inquiries/${id}`);
  },

  async convertToBooking(id, payload = {}) {
    return api.post(`/inquiries/${id}/convert`, payload);
  },

  async downloadQuotationPdf(id) {
    return api.get(`/inquiries/${id}/quotation-pdf`, {
      responseType: 'blob',
    });
  },
};

export default inquiryService;

