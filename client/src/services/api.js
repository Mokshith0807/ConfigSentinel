import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('cs_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const currentPath = window.location.pathname;
      if (currentPath !== '/login' && currentPath !== '/register') {
        localStorage.removeItem('cs_token');
        localStorage.removeItem('cs_user');
        window.dispatchEvent(new Event('cs:unauthorized'));
      }
    }
    return Promise.reject(error);
  }
);

export function extractErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  return err?.response?.data?.error || err?.message || fallback;
}

export const authApi = {
  register: (payload) => api.post('/auth/register', payload).then((r) => r.data),
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
};

export const dashboardApi = {
  getStats: () => api.get('/dashboard').then((r) => r.data),
};

export const environmentsApi = {
  list: (type) => api.get('/environments', { params: type ? { type } : {} }).then((r) => r.data),
  get: (id) => api.get(`/environments/${id}`).then((r) => r.data),
  create: (formDataOrJson) => {
    const isFormData = formDataOrJson instanceof FormData;
    return api
      .post('/environments', formDataOrJson, {
        headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : {},
      })
      .then((r) => r.data);
  },
  update: (id, payload) => api.put(`/environments/${id}`, payload).then((r) => r.data),
  uploadConfig: (id, file) => {
    const formData = new FormData();
    formData.append('configFile', file);
    return api
      .post(`/environments/${id}/config`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  remove: (id) => api.delete(`/environments/${id}`).then((r) => r.data),
};

export const scansApi = {
  compare: (sourceEnvironmentId, targetEnvironmentId) =>
    api.post('/scans/compare', { sourceEnvironmentId, targetEnvironmentId }).then((r) => r.data),
  list: (params = {}) => api.get('/scans', { params }).then((r) => r.data),
  get: (id) => api.get(`/scans/${id}`).then((r) => r.data),
  remove: (id) => api.delete(`/scans/${id}`).then((r) => r.data),
};

export default api;
