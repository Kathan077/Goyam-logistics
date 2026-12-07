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
   * Check duplicate shipping line booking ref
   */
  async checkDuplicateRef(params = {}) {
    return api.get('/bookings/check-ref', { params });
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
      consignorsRes,
    ] = await Promise.allSettled([
      api.get('/masters/customers', { params: { limit: 2000, ...params } }),
      api.get('/masters/shipping-lines', { params: { limit: 2000 } }),
      api.get('/masters/locations', { params: { limit: 2000 } }),
      api.get('/masters/vehicles', { params: { limit: 2000 } }),
      api.get('/masters/drivers', { params: { limit: 2000 } }),
      api.get('/masters/expense-heads', { params: { limit: 2000 } }),
      api.get('/masters/consignors', { params: { limit: 2000, isActive: true, ...params } }),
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

    const extractTotal = (res, fallbackLen) => {
      if (res.status !== 'fulfilled') return fallbackLen;
      const val = res.value;
      if (typeof val?.meta?.pagination?.total === 'number') return val.meta.pagination.total;
      if (typeof val?.pagination?.total === 'number') return val.pagination.total;
      if (typeof val?.data?.pagination?.total === 'number') return val.data.pagination.total;
      if (typeof val?.total === 'number') return val.total;
      return fallbackLen;
    };

    const customers = extractArray(customersRes);
    const shippingLines = extractArray(shippingLinesRes);
    const locations = extractArray(locationsRes);
    const vehicles = extractArray(vehiclesRes);
    const drivers = extractArray(driversRes);
    const expenseHeads = extractArray(expenseHeadsRes);
    const consignors = extractArray(consignorsRes);

    return {
      customers,
      shippingLines,
      locations,
      vehicles,
      drivers,
      expenseHeads,
      consignors,
      counts: {
        customers: extractTotal(customersRes, customers.length),
        shippingLines: extractTotal(shippingLinesRes, shippingLines.length),
        locations: extractTotal(locationsRes, locations.length),
        vehicles: extractTotal(vehiclesRes, vehicles.length),
        drivers: extractTotal(driversRes, drivers.length),
        expenseHeads: extractTotal(expenseHeadsRes, expenseHeads.length),
        consignors: extractTotal(consignorsRes, consignors.length),
      },
    };
  },
};

export default bookingService;
