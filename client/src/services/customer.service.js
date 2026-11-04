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
};

export default customerService;
