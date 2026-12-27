import axios from 'axios';

const BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
const TOKEN_KEY = 'nap.token';
const WS_KEY = 'nap.workstation';

/** "Remember terminal device" => localStorage; otherwise the session ends when the tab closes. */
export const tokenStore = {
  get: () => sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY),
  set: (token, remember) => {
    tokenStore.clear();
    (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
  },
  clear: () => {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
  },
  getWorkstation: () => sessionStorage.getItem(WS_KEY) || localStorage.getItem(WS_KEY),
  setWorkstation: (ws, remember) => {
    sessionStorage.removeItem(WS_KEY);
    localStorage.removeItem(WS_KEY);
    if (ws) (remember ? localStorage : sessionStorage).setItem(WS_KEY, ws);
  },
};

export const api = axios.create({ baseURL: BASE_URL, timeout: 20000 });

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  const ws = tokenStore.getWorkstation();
  if (ws) config.headers['X-Workstation'] = ws;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';
    if (status === 401 && !url.includes('/auth/login')) {
      // Session invalid / expired / logged out elsewhere -> AuthContext listens and signs out.
      window.dispatchEvent(new CustomEvent('auth:expired'));
    }
    if (status === 403 && error.response?.data?.code === 'PASSWORD_CHANGE_REQUIRED') {
      window.dispatchEvent(new CustomEvent('auth:must-change-password'));
    }
    return Promise.reject(error);
  },
);

/** Turns any failure into { message, details[], status } for the UI. */
export function parseError(error) {
  if (error?.code === 'ECONNABORTED') return { message: 'The server took too long to respond. Please try again.', details: [], status: 0 };
  if (!error?.response) return { message: 'Cannot reach the server. Check your connection and try again.', details: [], status: 0 };
  const d = error.response.data || {};
  return { message: d.message || 'Something went wrong.', details: Array.isArray(d.details) ? d.details : [], status: error.response.status, code: d.code };
}
