import axios from 'axios';

const getNormalizedBaseUrl = () => {
  let url = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1').trim();
  url = url.replace(/\/+$/, '');
  if (!url.endsWith('/api/v1')) {
    if (url.endsWith('/api')) {
      url = `${url}/v1`;
    } else {
      url = `${url}/api/v1`;
    }
  }
  return url;
};

const API_BASE_URL = getNormalizedBaseUrl();

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

// Request Interceptor: Attach JWT Bearer Token & Active Company Context
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('goyam_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    const activeCompany = localStorage.getItem('goyam_active_company');
    if (activeCompany) {
      try {
        const parsed = JSON.parse(activeCompany);
        if (parsed?._id) {
          config.headers['x-company-id'] = parsed._id;
        }
      } catch (e) {
        // ignore JSON parse error
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Handle Global 401 & Extract Clean Error Message
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response?.status === 401) {
      // Clear expired credentials
      localStorage.removeItem('goyam_token');
      localStorage.removeItem('goyam_user');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }

    let message =
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      'An unexpected error occurred. Please try again.';

    if (Array.isArray(error.response?.data?.errors) && error.response.data.errors.length > 0) {
      const fieldDetails = error.response.data.errors
        .map((e) => (e.field ? `${e.field}: ${e.message}` : e.message))
        .join(' | ');
      message = `${message} [${fieldDetails}]`;
    }

    const customErr = new Error(message);
    if (error.response?.data?.errors) {
      customErr.details = error.response.data.errors;
    }

    return Promise.reject(customErr);
  }
);

export default api;
