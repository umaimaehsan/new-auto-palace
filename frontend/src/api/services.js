import { api } from './client';

const data = (p) => p.then((r) => r.data);

export const authApi = {
  login: (body) => data(api.post('/auth/login', body)),
  logout: () => data(api.post('/auth/logout')),
  me: () => data(api.get('/auth/me')),
  changePassword: (body) => data(api.post('/auth/change-password', body)),
  workstations: () => data(api.get('/auth/workstations')),
};

export const usersApi = {
  list: (params) => data(api.get('/users', { params })),
  stats: () => data(api.get('/users/stats')),
  get: (id) => data(api.get(`/users/${id}`)),
  create: (body) => data(api.post('/users', body)),
  update: (id, body) => data(api.patch(`/users/${id}`, body)),
  setStatus: (id, status) => data(api.patch(`/users/${id}/status`, { status })),
  resetPassword: (id, body) => data(api.post(`/users/${id}/reset-password`, body)),
  remove: (id) => data(api.delete(`/users/${id}`)),
  usernameAvailable: (u) => data(api.get(`/users/username-available/${encodeURIComponent(u)}`)),
};

export const rolesApi = {
  list: () => data(api.get('/roles')),
  permissions: () => data(api.get('/permissions')),
  updatePermissions: (id, permissions) => data(api.put(`/roles/${id}/permissions`, { permissions })),
};

export const auditApi = {
  list: (params) => data(api.get('/audit-logs', { params })),
  facets: () => data(api.get('/audit-logs/facets')),
};

// ---------------- Module 2: products, stock, import ----------------
export const catalogApi = {
  all: () => data(api.get('/catalog')),
  createCategory: (name) => data(api.post('/catalog/categories', { name })),
  createManufacturer: (name) => data(api.post('/catalog/manufacturers', { name })),
  createVehicleModel: (vehicleBrandId, name) => data(api.post('/catalog/vehicle-models', { vehicleBrandId, name })),
};

export const productsApi = {
  list: (params) => data(api.get('/products', { params })),
  stats: () => data(api.get('/products/stats')),
  get: (id) => data(api.get(`/products/${id}`)),
  create: (body) => data(api.post('/products', body)),
  update: (id, body) => data(api.patch(`/products/${id}`, body)),
  deactivate: (id) => data(api.delete(`/products/${id}`)),
  activate: (id) => data(api.patch(`/products/${id}/activate`)),
  exportAll: () => data(api.get('/products/export')),
};

export const stockApi = {
  movements: (params) => data(api.get('/stock/movements', { params })),
  summary: () => data(api.get('/stock/summary')),
  adjust: (body) => data(api.post('/stock/adjustments', body)),
};

export const importApi = {
  preview: (rows) => data(api.post('/import/products/preview', { rows })),
  commit: (rows, fileName) => data(api.post('/import/products/commit', { rows, fileName })),
  history: () => data(api.get('/import/products/history')),
};

// ---------------- Module 3: suppliers, purchases, supplier ledger ----------------
export const suppliersApi = {
  list: (params) => data(api.get('/suppliers', { params })),
  stats: () => data(api.get('/suppliers/stats')),
  get: (id) => data(api.get(`/suppliers/${id}`)),
  create: (body) => data(api.post('/suppliers', body)),
  update: (id, body) => data(api.patch(`/suppliers/${id}`, body)),
  deactivate: (id) => data(api.patch(`/suppliers/${id}/deactivate`)),
  activate: (id) => data(api.patch(`/suppliers/${id}/activate`)),
  remove: (id) => data(api.delete(`/suppliers/${id}`)),
  ledger: (id, params) => data(api.get(`/suppliers/${id}/ledger`, { params })),
  fullStatement: (id, params) => data(api.get(`/suppliers/${id}/ledger/statement`, { params })),
  exportLedger: (id, params) => data(api.get(`/suppliers/${id}/ledger/export`, { params })),
  pay: (id, body) => data(api.post(`/suppliers/${id}/payments`, body)),
};

export const purchasesApi = {
  list: (params) => data(api.get('/purchases', { params })),
  stats: () => data(api.get('/purchases/stats')),
  get: (id) => data(api.get(`/purchases/${id}`)),
  create: (body) => data(api.post('/purchases', body)),
  update: (id, body) => data(api.patch(`/purchases/${id}`, body)),
  remove: (id) => data(api.delete(`/purchases/${id}`)),
  post: (id) => data(api.post(`/purchases/${id}/post`)),
  cancel: (id, reason) => data(api.post(`/purchases/${id}/cancel`, { reason })),
};

// ---------------- Module 4: customers, customer ledger ----------------
export const customersApi = {
  list: (params) => data(api.get('/customers', { params })),
  stats: () => data(api.get('/customers/stats')),
  get: (id) => data(api.get(`/customers/${id}`)),
  create: (body) => data(api.post('/customers', body)),
  update: (id, body) => data(api.patch(`/customers/${id}`, body)),
  deactivate: (id) => data(api.patch(`/customers/${id}/deactivate`)),
  activate: (id) => data(api.patch(`/customers/${id}/activate`)),
  remove: (id) => data(api.delete(`/customers/${id}`)),
  ledger: (id, params) => data(api.get(`/customers/${id}/ledger`, { params })),
  exportLedger: (id, params) => data(api.get(`/customers/${id}/ledger/export`, { params })),
  receivePayment: (id, body) => data(api.post(`/customers/${id}/payments`, body)),
};

// ---------------- Dashboard KPIs and personal daily tasks ----------------
export const dashboardApi = {
  summary: () => data(api.get('/dashboard/summary')),
  dailySales: () => data(api.get('/dashboard/daily-sales')),
  tasks: () => data(api.get('/dashboard/tasks')),
  createTask: (body) => data(api.post('/dashboard/tasks', body)),
  updateTask: (id, body) => data(api.patch(`/dashboard/tasks/${id}`, body)),
  completeTask: (id) => data(api.patch(`/dashboard/tasks/${id}/complete`)),
};

// ---------------- Notifications and password reset ----------------
export const notificationsApi = {
  config: () => data(api.get('/notifications/config')),
  list: () => data(api.get('/notifications')),
  subscribe: (body) => data(api.put('/notifications/subscriptions', body)),
  unsubscribe: (endpoint) => data(api.delete('/notifications/subscriptions', { data: { endpoint } })),
  read: (id) => data(api.post(`/notifications/${id}/read`)),
  readAll: () => data(api.post('/notifications/read-all')),
};

export const passwordApi = {
  forgot: (identifier) => data(api.post('/auth/forgot-password', { identifier })),
  reset: (token, password) => data(api.post('/auth/reset-password', { token, password })),
};

// Business insights: stock forecasting, discount approvals, loyalty and reporting.
export const businessInsightsApi = {
  stockForecast: () => data(api.get('/business-insights/stock-forecast')),
  analytics: () => data(api.get('/business-insights/analytics')),
  loyalty: (params) => data(api.get('/business-insights/loyalty', { params })),
  customerHistory: (id) => data(api.get(`/business-insights/loyalty/${id}/history`)),
  approvals: () => data(api.get('/business-insights/approvals')),
  requestApproval: (body) => data(api.post('/business-insights/approvals', body)),
  reviewApproval: (id, body) => data(api.post(`/business-insights/approvals/${id}/review`, body)),
};
