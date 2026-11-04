import api from './api';

export const userService = {
  /**
   * Fetch all staff/users with optional search and filters
   */
  async getUsers(params = {}) {
    return api.get('/users', { params });
  },

  /**
   * Fetch single user by ID
   */
  async getUserById(id) {
    return api.get(`/users/${id}`);
  },

  /**
   * Create a new employee account with permissions
   */
  async createUser(data) {
    return api.post('/users', data);
  },

  /**
   * Update existing employee profile, role, or permissions
   */
  async updateUser(id, data) {
    return api.put(`/users/${id}`, data);
  },

  /**
   * Toggle employee active status (Suspend / Activate)
   */
  async toggleUserStatus(id) {
    return api.patch(`/users/${id}/status`);
  },

  /**
   * Admin Reset Password for employee
   */
  async resetPassword(id, newPassword) {
    return api.post(`/users/${id}/reset-password`, { newPassword });
  },

  /**
   * Delete employee account
   */
  async deleteUser(id) {
    return api.delete(`/users/${id}`);
  },
};

export default userService;
