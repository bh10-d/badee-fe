import type {
  AuthUser,
  BatchPlanResponse,
  BrandCatalog,
  GcodeValidationResult,
  LanDiscoveryResponse,
  PrinterRecord,
  PrintJobRecord,
  PrintOrderRecord,
  RentalSessionRecord,
} from './types';

const TOKEN_KEY = 'printfarm-token';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore storage errors */
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    setAuthToken(null);
  }
  if (!res.ok) {
    const msg =
      typeof data?.message === 'string'
        ? data.message
        : Array.isArray(data?.message)
          ? data.message.join(', ')
          : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ accessToken: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  me: () => request<AuthUser>('/api/auth/me'),
  getUsers: () => request<AuthUser[]>('/api/auth/users'),
  createUser: (body: { email: string; name: string; password: string; role: string }) =>
    request<AuthUser>('/api/auth/users', { method: 'POST', body: JSON.stringify(body) }),
  getCatalog: () => request<BrandCatalog>('/api/printers/catalog'),
  discoverPrinters: (body?: { subnet?: string; timeoutMs?: number }) =>
    request<LanDiscoveryResponse>('/api/printers/discover', {
      method: 'POST',
      body: JSON.stringify(body ?? {}),
    }),
  getPrinters: () => request<PrinterRecord[]>('/api/printers'),
  getPrinter: (id: string) => request<PrinterRecord>(`/api/printers/${encodeURIComponent(id)}`),
  createPrinter: (body: {
    name: string;
    brand: string;
    model: string;
    ip: string;
    mode: string;
    cameraUrl?: string;
    credentials?: Record<string, unknown>;
  }) => request<PrinterRecord>('/api/printers', { method: 'POST', body: JSON.stringify(body) }),
  updatePrinter: (
    id: string,
    body: {
      name?: string;
      ip?: string;
      mode?: string;
      isEnabled?: boolean;
      cameraUrl?: string | null;
      credentials?: Record<string, unknown>;
    },
  ) =>
    request<PrinterRecord>(`/api/printers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deletePrinter: (id: string) =>
    request<{ deleted: boolean }>(`/api/printers/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  confirmBedClear: (id: string) =>
    request<PrinterRecord>(`/api/printers/${encodeURIComponent(id)}/bed-clear`, {
      method: 'POST',
    }),
  sendCommand: (id: string, body: Record<string, unknown>) =>
    request<{ ok: boolean }>(`/api/printers/${encodeURIComponent(id)}/commands`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  validateGcode: (id: string, filename: string, gcodeText: string) =>
    request<GcodeValidationResult>(`/api/printers/${encodeURIComponent(id)}/validate-gcode`, {
      method: 'POST',
      body: JSON.stringify({ filename, gcodeText }),
    }),
  getQueue: () => request<PrintJobRecord[]>('/api/queue'),
  enqueueJob: (body: { filename: string; printerId?: string | null; priority?: number }) =>
    request<PrintJobRecord>('/api/queue', { method: 'POST', body: JSON.stringify(body) }),
  dispatchJob: (jobId: string, printerId: string) =>
    request<PrintJobRecord>(`/api/queue/${encodeURIComponent(jobId)}/dispatch`, {
      method: 'POST',
      body: JSON.stringify({ printerId }),
    }),
  cancelJob: (jobId: string) =>
    request<PrintJobRecord>(`/api/queue/${encodeURIComponent(jobId)}`, { method: 'DELETE' }),
  getOrders: () => request<PrintOrderRecord[]>('/api/orders'),
  getBatchPlan: (plateX = 256, plateY = 256) =>
    request<BatchPlanResponse>(`/api/orders/batch-plan?plateX=${plateX}&plateY=${plateY}`),
  approveBatch: (orderIds: string[], printerId?: string | null) =>
    request<{ ordersApproved: number; jobsCreated: number }>('/api/orders/batch-approve', {
      method: 'POST',
      body: JSON.stringify({ orderIds, printerId: printerId || null }),
    }),
  approveOrder: (orderId: string) =>
    request<{ jobsCreated: number }>(`/api/orders/${encodeURIComponent(orderId)}/approve`, {
      method: 'POST',
    }),
  cancelOrder: (orderId: string) =>
    request<PrintOrderRecord>(`/api/orders/${encodeURIComponent(orderId)}`, { method: 'DELETE' }),
  getRentals: () => request<RentalSessionRecord[]>('/api/rentals'),
  createRental: (body: Record<string, unknown>) =>
    request<RentalSessionRecord>('/api/rentals', { method: 'POST', body: JSON.stringify(body) }),
  revokeRental: (id: string) =>
    request<RentalSessionRecord>(`/api/rentals/${encodeURIComponent(id)}/revoke`, {
      method: 'POST',
    }),
};
