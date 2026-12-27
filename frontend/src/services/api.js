import axios from 'axios';
import { supabase } from '../utils/supabase';

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 20000,
});

api.interceptors.request.use(async (config) => {
  if (supabase) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token) {
      config.headers.Authorization = `Bearer ${session.access_token}`;
    }
  }
  return config;
});

export const healthApi = {
  check: () => api.get('/health').then((r) => r.data),
};

export const authApi = {
  me: () => api.get('/api/auth/me').then((r) => r.data.data),
};

export const hostApi = {
  list: () => api.get('/api/hosts').then((r) => r.data.data),
  heatmap: (limit = 12) => api.get(`/api/hosts/heatmap?limit=${limit}`).then((r) => r.data.data),
  setPower: (hostId, power_state) =>
    api.patch(`/api/hosts/${hostId}/power`, { power_state }).then((r) => r.data),
  previewConsolidation: () =>
    api.get('/api/hosts/consolidation/preview').then((r) => r.data.data),
  consolidate: () => api.post('/api/hosts/consolidate').then((r) => r.data),
};

export const vmApi = {
  list: (params = {}) => api.get('/api/vms', { params }).then((r) => r.data.data),
  get: (id) => api.get(`/api/vms/${id}`).then((r) => r.data.data),
  osImages: () => api.get('/api/vms/os-images').then((r) => r.data.data),
  create: (payload) => api.post('/api/vms', payload).then((r) => r.data),
  start: (id) => api.patch(`/api/vms/${id}`, { action: 'start' }).then((r) => r.data),
  stop: (id) => api.patch(`/api/vms/${id}`, { action: 'stop' }).then((r) => r.data),
  terminate: (id) => api.patch(`/api/vms/${id}`, { action: 'terminate' }).then((r) => r.data),
  migrate: (id, target_host_id) =>
    api.patch(`/api/vms/${id}`, { action: 'migrate', target_host_id }).then((r) => r.data),
  recommend: (prompt) => api.post('/api/vms/recommend', { prompt }).then((r) => r.data.data),
};

export const tenantApi = {
  list: () => api.get('/api/tenants').then((r) => r.data.data),
  create: (name) => api.post('/api/tenants', { name }).then((r) => r.data),
  remove: (tenantId) => api.delete(`/api/tenants/${tenantId}`).then((r) => r.data),
  bill: (tenantId) => api.get(`/api/tenants/${tenantId}/bill`).then((r) => r.data.data),
};

export const eventApi = {
  list: (params = {}) => api.get('/api/events', { params }).then((r) => r.data.data),
};

export const settingsApi = {
  getPlacement: () => api.get('/api/settings/placement').then((r) => r.data.data),
  setPlacement: (policy) => api.patch('/api/settings/placement', { policy }).then((r) => r.data),
  getAutoscaling: () => api.get('/api/settings/autoscaling').then((r) => r.data.data),
  setAutoscaling: (payload) =>
    api.patch('/api/settings/autoscaling', payload).then((r) => r.data),
  evaluateAutoscaling: (payload = {}) =>
    api.post('/api/settings/autoscaling/evaluate', payload).then((r) => r.data),
};

export default api;
