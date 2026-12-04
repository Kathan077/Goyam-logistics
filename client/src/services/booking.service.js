import api from './api';

export const bookingService = {
  /**
   * Fetch paginated bookings with server-side filters & debounced search
   */
  async getBookings(params = {}) {
    return api.get('/bookings', { params });
  },

  /**
   * Get aggregate booking stats
   */
  async getBookingStats(params = {}) {
    return api.get('/bookings/stats', { params });
  },

  /**
   * Read-only preview of the next per-company Booking No & Entry No
   */
  async getNextNumber(params = {}) {
    return api.get('/bookings/next-number', { params });
  },

  /**
   * Get single booking by ID with populated lines & references
   */
  async getBookingById(id) {
    return api.get(`/bookings/${id}`);
  },

  /**
   * Create new booking (MongoDB persistent)
   */
  async createBooking(data) {
    return api.post('/bookings', data);
  },

  /**
   * Update existing booking
   */
  async updateBooking(id, data) {
    return api.put(`/bookings/${id}`, data);
  },

  /**
   * Confirm a draft booking
   */
  async confirmBooking(id) {
    return api.post(`/bookings/${id}/confirm`);
  },

  /**
   * Cancel booking
   */
  async cancelBooking(id, reason) {
    return api.post(`/bookings/${id}/cancel`, { cancellation_reason: reason });
  },

  /**
   * Add a new LR / Trip to an existing Booking
   */
  async addLRToBooking(bookingId, lrData) {
    return api.post(`/bookings/${bookingId}/lrs`, lrData);
  },

  /**
   * Get all LRs linked to a booking
   */
  async getBookingLRs(bookingId) {
    return api.get(`/bookings/${bookingId}/lrs`);
  },

  /**
   * Fetch master dropdown data for form
   */
  async getMasterDropdowns(params = {}) {
    const [
      customersRes,
      shippingLinesRes,
      locationsRes,
      vehiclesRes,
      driversRes,
      expenseHeadsRes,
    ] = await Promise.allSettled([
      api.get('/masters/customers', { params: { limit: 100, ...params } }),
      api.get('/masters/shipping-lines?limit=100'),
      api.get('/masters/locations?limit=100'),
      api.get('/masters/vehicles?limit=100'),
      api.get('/masters/drivers?limit=100'),
      api.get('/masters/expense-heads?limit=100'),
    ]);

    const extractArray = (res) => {
      if (res.status !== 'fulfilled') return [];
      const val = res.value;
      if (Array.isArray(val?.data?.items)) return val.data.items;
      if (Array.isArray(val?.data?.customers)) return val.data.customers;
      if (Array.isArray(val?.data?.vehicles)) return val.data.vehicles;
      if (Array.isArray(val?.data?.drivers)) return val.data.drivers;
      if (Array.isArray(val?.data?.locations)) return val.data.locations;
      if (Array.isArray(val?.data)) return val.data;
      if (Array.isArray(val)) return val;
      return [];
    };

    return {
      customers: extractArray(customersRes),
      shippingLines: extractArray(shippingLinesRes),
      locations: extractArray(locationsRes),
      vehicles: extractArray(vehiclesRes),
      drivers: extractArray(driversRes),
      expenseHeads: extractArray(expenseHeadsRes),
    };
  },
};

export default bookingService;
