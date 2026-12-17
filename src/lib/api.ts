import { createUuid } from './uuid';

const API_BASE = '/api';

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); this.name = 'ApiError'; }
}

function readableError(data: any, status: number): { message: string; code?: string } {
  const nested = data?.error && typeof data.error === 'object' ? data.error : null;
  const candidate = nested?.message || data?.error;
  const code = nested?.code || data?.code;
  if (status >= 500 || typeof candidate !== 'string' || /prisma|sql server|stack trace|exception|invalid payload/i.test(candidate)) {
    return { message: 'Não foi possível concluir. Tente novamente e, se o problema continuar, procure o responsável pelo sistema.', code };
  }
  return { message: candidate, code };
}

let renewal: Promise<Response> | undefined;

async function send(url: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  try { return await fetch(`${API_BASE}${url}`, { ...options, headers, credentials: 'same-origin' }); }
  catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new ApiError('Não foi possível conectar ao sistema. Confira a conexão e tente novamente.', 0);
  }

}

function renewSession() {
  renewal ??= send('/auth/web/refresh', { method: 'POST' }).finally(() => { renewal = undefined; });
  return renewal;
}

export async function request(url: string, options: RequestInit = {}) {
  let res = await send(url, options);
  const authRequired = async (response: Response) => response.status === 401 &&
    (await response.clone().json().catch(() => null))?.code === 'AUTH_REQUIRED';
  if (await authRequired(res)) {
    if (navigator.locks) {
      res = await navigator.locks.request('zantra-refresh', async () => {
        const status = await send('/auth/me', { signal: options.signal });
        if (status.ok) return url === '/auth/me' ? status : send(url, options);
        if (!(await authRequired(status))) return status;
        const refresh = await renewSession();
        return refresh.ok ? send(url, options) : refresh;
      });
    } else {
      const refresh = await renewSession();
      res = refresh.ok ? await send(url, options) : refresh;
    }
    if (res.status === 401 && window.location.pathname !== '/login') {
      localStorage.removeItem('zantra_user');
      window.dispatchEvent(new Event('zantra-session-expired'));
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Erro na requisição' }));
    const parsed = readableError(err, res.status);
    if (parsed.code === 'WORK_LOCATION_REQUIRED' && window.location.pathname !== '/login') {
      window.dispatchEvent(new Event('zantra-work-location-required'));
    }
    throw new ApiError(parsed.message, res.status, parsed.code);
  }

  if (res.status === 204) return null;

  // Check if response is CSV
  const contentType = res.headers.get('content-type');
  if (contentType?.includes('text/csv')) {
    return res.blob();
  }

  return res.json();
}

export const api = {
  // Auth
  login: (identifier: string, password: string) =>
    request('/auth/web/login', { method: 'POST', body: JSON.stringify({ email: identifier, password }) }),
  logout: () => request('/auth/web/logout', { method: 'POST' }),
  getMe: (signal?: AbortSignal) => request('/auth/me', { signal }),
  getWorkLocations: (signal?: AbortSignal) => request('/auth/web/work-location', { signal }),
  confirmWorkLocation: (locationId: string | null) =>
    request('/auth/web/work-location', { method: 'PUT', body: JSON.stringify({ locationId }) }),
  getSessions: () => request('/auth/sessions'),
  revokeSession: (id: string) => request(`/auth/sessions/${id}`, { method: 'DELETE' }),
  changePassword: (data: any) => request('/auth/change-password', { method: 'PUT', body: JSON.stringify(data) }),

  // Users
  getUsers: (params?: string) => request(`/users${params ? `?${params}` : ''}`),
  getUserOptions: () => request('/users/options'),
  createUser: (data: any) => request('/users', { method: 'POST', body: JSON.stringify(data) }),
  updateUser: (id: string, data: any) => request(`/users/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteUser: (id: string) => request(`/users/${id}`, { method: 'DELETE' }),
  getPermissionCatalog: () => request('/permissions/catalog'),
  getUserPermissions: (id: string) => request(`/permissions/users/${id}`),
  updateUserPermissions: (id: string, permissions: string[]) => request(`/permissions/users/${id}`, { method: 'PUT', body: JSON.stringify({ permissions }) }),
  resetUserPermissions: (id: string) => request(`/permissions/users/${id}`, { method: 'DELETE' }),

  // Referências mínimas usadas pelos módulos operacionais
  getReferenceProducts: () => request('/references/products'),
  getReferenceLocations: (type?: string) => request(`/references/locations${type ? `?type=${encodeURIComponent(type)}` : ''}`),
  getReferenceUsers: () => request('/references/users'),

  // Locations
  getLocations: (params?: string) => request(`/locations${params ? `?${params}` : ''}`),
  createLocation: (data: any) => request('/locations', { method: 'POST', body: JSON.stringify(data) }),
  updateLocation: (id: string, data: any) => request(`/locations/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteLocation: (id: string) => request(`/locations/${id}`, { method: 'DELETE' }),

  // Products
  getProducts: (params?: string) => request(`/products${params ? `?${params}` : ''}`),
  getCategories: () => request('/products/categories'),
  getUnits: () => request('/products/units'),
  createProduct: (data: any) => request('/products', { method: 'POST', body: JSON.stringify(data) }),
  updateProduct: (id: string, data: any) => request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteProduct: (id: string) => request(`/products/${id}`, { method: 'DELETE' }),
  deactivateProduct: (id: string) => request(`/products/${id}/deactivate`, { method: 'PUT' }),

  // Entries
  getEntries: (params?: string) => request(`/entries${params ? `?${params}` : ''}`),
  createEntry: (data: any) => request('/entries', { method: 'POST', body: JSON.stringify(data) }),
  getUnassignedStock: () => request('/entries/unassigned'),
  allocateUnassignedStock: (data: any) => request('/entries/unassigned/allocate', { method: 'POST', body: JSON.stringify(data) }),
  getInventories: (params?: string) => request(`/inventories${params ? `?${params}` : ''}`),
  getInventory: (id: string) => request(`/inventories/${id}`),
  getEligibleInventoryCounters: (locationId: string) => request(`/inventories/eligible-counters/${locationId}`),
  createInventory: (data: any) => request('/inventories', { method: 'POST', body: JSON.stringify(data) }),
  countInventoryItem: (inventoryId: string, itemId: string, quantity: number) => request(`/inventories/${inventoryId}/items/${itemId}`, { method: 'PUT', body: JSON.stringify({ quantity }) }),
  submitInventory: (id: string) => request(`/inventories/${id}/submit`, { method: 'POST' }),
  requestInventoryRecount: (id: string, itemIds: string[], reason: string) => request(`/inventories/${id}/recount`, { method: 'POST', body: JSON.stringify({ itemIds, reason }) }),
  rejectInventory: (id: string, reason: string) => request(`/inventories/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) }),
  applyInventory: (id: string, notes?: string, itemIds?: string[]) => request(`/inventories/${id}/apply`, { method: 'POST', body: JSON.stringify({ notes, itemIds }) }),
  cancelInventory: (id: string, reason: string) => request(`/inventories/${id}`, { method: 'DELETE', body: JSON.stringify({ reason }) }),

  // Transfers
  getTransfers: (params?: string) => request(`/transfers${params ? `?${params}` : ''}`),
  getAvailableProducts: (originId: string) => request(`/transfers/available-products?originId=${originId}`),
  checkStock: (productId: string, locationId: string) =>
    request(`/transfers/stock-check?productId=${productId}&locationId=${locationId}`),
  createTransfer: (data: any) => request('/transfers', { method: 'POST', body: JSON.stringify(data) }),
  approveTransfer: (id: string) => request(`/transfers/${id}/approve`, { method: 'POST' }),
  rejectTransfer: (id: string, reason: string) => request(`/transfers/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) }),
  confirmTransfer: (id: string) => request(`/transfers/${id}/confirm`, { method: 'POST' }),
  reverseTransfer: (id: string, reason: string) => request(`/transfers/${id}/reverse`, { method: 'POST', body: JSON.stringify({ reason }) }),

  // Stock
  getStock: (params?: string) => request(`/stock${params ? `?${params}` : ''}`),
  adjustStock: (data: any) => request('/stock/adjust', { method: 'POST', body: JSON.stringify(data) }),
  getLowStock: () => request('/stock/low-stock'),
  setStockMinimum: (data: any) => request('/stock/minimum', { method: 'PUT', body: JSON.stringify(data) }),

  // Consumption
  getConsumption: (params?: string) => request(`/consumption${params ? `?${params}` : ''}`),
  getConsumptionProducts: (locationId: string) => request(`/consumption/available-products?locationId=${encodeURIComponent(locationId)}`),
  createConsumption: (data: any) => request('/consumption', { method: 'POST', body: JSON.stringify(data) }),
  reverseConsumption: (id: string, reason: string) => request(`/consumption/${id}/reverse`, { method: 'POST', body: JSON.stringify({ reason }) }),

  // Sales
  getSales: (params?: string) => request(`/sales${params ? `?${params}` : ''}`),
  getSale: (id: string) => request(`/sales/${id}`),
  getSaleProducts: (locationId: string) => request(`/sales/available-products?locationId=${encodeURIComponent(locationId)}`),
  createSale: (data: any) => request('/sales', { method: 'POST', body: JSON.stringify(data) }),
  reverseSale: (id: string, reason: string) => request(`/sales/${id}/reverse`, { method: 'POST', body: JSON.stringify({ reason }) }),
  identifyRFIDCard: (cardCode: string, signal?: AbortSignal) => request('/rfid/identify', { method: 'POST', body: JSON.stringify({ cardCode }), signal }),
  getCommands: () => request('/commands'),
  getCommandPurchases: (id: string, page: number) => request(`/commands/${encodeURIComponent(id)}/purchases?page=${page}`),
  getCommandStatement: (id: string, from: string, to: string) => {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    return request(`/commands/${encodeURIComponent(id)}/statement?${params}`);
  },
  createCommand: (cardCode: string, initialValue = 0, paymentMethod?: string) => request('/commands', { method: 'POST', body: JSON.stringify({ cardCode, initialValue, paymentMethod }) }),
  getRechargeReceipt: (id: string) => request(`/commands/recharges/${id}/receipt`),
  identifyRefundCard: (cardCode: string) => request('/card-refunds/identify', { method: 'POST', body: JSON.stringify({ cardCode }) }),
  getCardRefunds: () => request('/card-refunds'),
  createCardRefund: (data: { commandId: string; requestId: string; amount: string; paymentMethod: string; reason: string }) => request('/card-refunds', { method: 'POST', body: JSON.stringify(data) }),
  updateCommandStatus: (id: string, status: string) => request(`/commands/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  updateCommandValue: (id: string, operation: 'SET' | 'ADD', amount: number, reason: string, paymentMethod?: string) => request(`/commands/${id}/value`, { method: 'PATCH', body: JSON.stringify({ operation, amount, reason, paymentMethod }) }),
  resetCommand: (id: string, reason?: string) => request(`/commands/${id}/reset`, { method: 'POST', body: JSON.stringify({ reason }) }),
  getPrinterTerminals: (params?: string) => request(`/printer/terminals${params ? `?${params}` : ''}`),
  createPrinterPairing: (data: any) => request('/printer/terminals/pairing-code', { method: 'POST', body: JSON.stringify(data) }),
  updatePrinterTerminal: (id: string, data: any) => request(`/printer/terminals/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  revokePrinterTerminal: (id: string) => request(`/printer/terminals/${id}/revoke`, { method: 'POST' }),
  deletePrinterTerminal: (id: string) => request(`/printer/terminals/${id}`, { method: 'DELETE' }),
  rotatePrinterCredential: (id: string) => request(`/printer/terminals/${id}/rotate`, { method: 'POST' }),
  getTerminalPrinters: (id: string) => request(`/printer/terminals/${id}/printers`),
  selectTerminalPrinter: (id: string, printerName: string) => request(`/printer/terminals/${id}/selected-printer`, { method: 'PUT', body: JSON.stringify({ printerName }) }),
  testTerminalPrinter: (id: string) => request(`/printer/terminals/${id}/test`, { method: 'POST' }),
  getWorkstationStatus: () => request('/printer/workstation/status'),
  bindWorkstation: (bindingCode: string, stationLabel?: string) => request('/printer/workstation/bind', { method: 'POST', body: JSON.stringify({ bindingCode, stationLabel }) }),
  renewWorkstation: () => request('/printer/workstation/renew', { method: 'POST' }),
  unbindWorkstation: () => request('/printer/workstation/binding', { method: 'DELETE' }),
  getPrintJobs: (params?: string) => request(`/printer/jobs${params ? `?${params}` : ''}`),
  retryPrintJob: (jobId: string) => request(`/printer/jobs/${jobId}/retry`, { method: 'POST' }),
  cancelPrintJob: (jobId: string) => request(`/printer/jobs/${jobId}/cancel`, { method: 'POST' }),
  printSale: (saleId: string, requestId = createUuid()) => request(`/printer/sales/${saleId}/print`, { method: 'POST', headers: { 'Idempotency-Key': requestId }, body: JSON.stringify({ reprint: true, copies: 1 }) }),
  getPrintJob: (jobId: string) => request(`/printer/jobs/${encodeURIComponent(jobId)}`),

  // Reports
  getReport: (type: string, params?: string) => request(`/reports/${type}${params ? `?${params}` : ''}`),

  // Audit
  getAuditLogs: (params?: string) => request(`/audit${params ? `?${params}` : ''}`),

  // Dashboard
  getDashboard: () => request('/dashboard'),
  exportBackup: () => request('/backup/csv'),
  getSupplyRequests: (params?: string) => request(`/supplies${params ? `?${params}` : ''}`),
  createSupplyRequest: (data: any) => request('/supplies', { method: 'POST', body: JSON.stringify(data) }),
  updateSupplyRequest: (id: string, action: string, message?: string) => request(`/supplies/${id}/status`, { method: 'POST', body: JSON.stringify({ action, message }) }),
  getPending: () => request('/pending'),
  getNotifications: () => request('/notifications'),
  readNotification: (id: string) => request(`/notifications/${id}/read`, { method: 'PUT' }),
  readAllNotifications: () => request('/notifications/read-all', { method: 'PUT' }),
  getClosings: () => request('/closings'),
  previewClosing: (params: string) => request(`/closings/preview?${params}`),
  createClosing: (data: any) => request('/closings', { method: 'POST', body: JSON.stringify(data) }),
  approveClosing: (id: string) => request(`/closings/${id}/approve`, { method: 'POST' }),
};
