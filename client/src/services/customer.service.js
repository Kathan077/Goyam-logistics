import api from './api';

export const customerService = {
  /**
   * Fetch paginated & filtered customers with live booking counts
   */
  async getCustomers(params = {}) {
    return api.get('/masters/customers', { params });
  },

  /**
   * Fetch aggregate customer statistics & KPI metrics
   */
  async getCustomerStats(params = {}) {
    return api.get('/masters/customers/stats', { params });
  },

  async getNextCustomerCode(params = {}) {
    return api.get('/masters/customers/next-code', { params });
  },

  /**
   * Fetch single customer by ID with populated recent bookings
   */
  async getCustomerById(id) {
    return api.get(`/masters/customers/${id}`);
  },

  /**
   * Create new customer (MongoDB persistent)
   */
  async createCustomer(data) {
    return api.post('/masters/customers', data);
  },

  /**
   * Update existing customer
   */
  async updateCustomer(id, data) {
    return api.put(`/masters/customers/${id}`, data);
  },

  /**
   * Soft-delete / Toggle active status of customer
   */
  async toggleCustomerStatus(id) {
    return api.delete(`/masters/customers/${id}`);
  },

  /**
   * Alias for toggleCustomerStatus
   */
  async deleteCustomer(id) {
    return api.delete(`/masters/customers/${id}`);
  },

  /**
   * Upload or update a statutory customer document (GST, PAN, TDS, KYC) with Issue & Expiry dates
   */
  async uploadDocument(customerId, formData) {
    return api.post(`/masters/customers/${customerId}/documents`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  /**
   * Remove a document slot from customer master
   */
  async removeDocument(customerId, docType) {
    return api.delete(`/masters/customers/${customerId}/documents/${encodeURIComponent(docType)}`);
  },

  /**
   * Download formatted Customer KYC PDF for an existing customer
   */
  async downloadKycPdf(customerId) {
    return api.get(`/masters/customers/${customerId}/kyc-pdf`, {
      responseType: 'blob',
    });
  },

  /**
   * Download formatted Customer KYC PDF directly from unsaved form draft
   */
  async downloadKycPdfPreview(draftData) {
    return api.post('/masters/customers/kyc-pdf-preview', draftData, {
      responseType: 'blob',
    });
  },
};

export default customerService;
