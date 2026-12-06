import type { BootstrapPayload, DailyLog, ShotLog, SupplyItem, UserProfile } from './types.js';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {})
    },
    ...options
  });

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const errBody = (await res.json()) as { error?: string };
      if (errBody.error) message = errBody.error;
    } catch {
      // ignore parse failure
    }
    const err = new Error(message) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return (await res.json()) as T;
}

export const api = {
  getAuthStatus: () =>
    request<{
      autheliaEnabled: boolean;
      autheliaUser: string | null;
      allowPublicRegistration: boolean;
      userCount: number;
    }>('/api/auth/status'),

  login: (username: string, password: string) =>
    request<{ ok: boolean; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    }),

  register: (payload: { username: string; displayName?: string; email?: string; password: string }) =>
    request<{ ok: boolean; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword })
    }),

  adminCreateUser: (payload: {
    username: string;
    displayName?: string;
    email?: string;
    password: string;
    isAdmin?: boolean;
  }) =>
    request<{ createdUser: UserProfile; bootstrap: BootstrapPayload }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  adminUpdateUser: (
    id: string,
    payload: { displayName?: string; email?: string; isAdmin?: boolean; password?: string }
  ) =>
    request<BootstrapPayload>(`/api/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),

  adminDeleteUser: (id: string) =>
    request<BootstrapPayload>(`/api/admin/users/${id}`, {
      method: 'DELETE'
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  regenerateToken: () => request<{ apiToken: string }>('/api/auth/regenerate-token', { method: 'POST' }),

  bootstrap: () => request<BootstrapPayload>('/api/bootstrap'),

  updateProfile: (patch: Partial<UserProfile>) =>
    request<BootstrapPayload>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(patch)
    }),

  createShot: (shot: Partial<ShotLog> & { linkOnly?: boolean }) =>
    request<BootstrapPayload>('/api/shots', {
      method: 'POST',
      body: JSON.stringify(shot)
    }),

  updateShot: (id: string, shot: Partial<ShotLog>) =>
    request<BootstrapPayload>(`/api/shots/${id}`, {
      method: 'PUT',
      body: JSON.stringify(shot)
    }),

  deleteShot: (id: string) =>
    request<BootstrapPayload>(`/api/shots/${id}`, {
      method: 'DELETE'
    }),

  upsertDailyLog: (log: Partial<DailyLog>) =>
    request<BootstrapPayload>('/api/logs', {
      method: 'POST',
      body: JSON.stringify(log)
    }),

  deleteDailyLog: (id: string) =>
    request<BootstrapPayload>(`/api/logs/${id}`, {
      method: 'DELETE'
    }),

  createSupply: (
    item: Partial<SupplyItem> & {
      splitShipment?: boolean;
      prescriptionUpload?: { dataUrl: string; filename: string; label?: string } | null;
      labelImageUpload?: string | null;
    }
  ) =>
    request<BootstrapPayload>('/api/supply', {
      method: 'POST',
      body: JSON.stringify(item)
    }),

  updateSupply: (
    id: string,
    item: Partial<SupplyItem> & {
      prescriptionUpload?: { dataUrl: string; filename: string; label?: string } | null;
      removePrescription?: boolean;
      labelImageUpload?: string | null;
      removeLabelImage?: boolean;
    }
  ) =>
    request<BootstrapPayload>(`/api/supply/${id}`, {
      method: 'PUT',
      body: JSON.stringify(item)
    }),

  ocrVialLabel: (imageDataUrl: string) =>
    request<{
      mode: 'ai_vision' | 'browser_ocr';
      provider?: string;
      fallbackReason?: string;
      parsed?: {
        medication?: string | null;
        blend?: string | null;
        concentrationValue?: number | null;
        concentrationFormat?: 'mg/mL' | 'mg/0.5mL' | null;
        totalVolumeMl?: number | null;
        pharmacy?: string | null;
        lotNumber?: string | null;
        expiryDate?: string | null;
        rawText?: string;
      };
    }>('/api/supply/ocr', {
      method: 'POST',
      body: JSON.stringify({ imageDataUrl })
    }),

  deleteSupply: (id: string) =>
    request<BootstrapPayload>(`/api/supply/${id}`, {
      method: 'DELETE'
    }),

  loadDemoJourney: () =>
    request<BootstrapPayload>('/api/demo/load', {
      method: 'POST'
    }),

  importData: (format: 'json' | 'csv', content: string) =>
    request<{
      ok: boolean;
      imported: { shots: number; dailyLogs: number; supplyItems: number };
      skipped: { shots: number; dailyLogs: number; supplyItems: number };
      bootstrap: BootstrapPayload;
    }>('/api/import', {
      method: 'POST',
      body: JSON.stringify({ format, content })
    }),

  askWisdom: (question: string) =>
    request<{
      source: string;
      shortAnswer: string;
      evidenceDetails: string;
      citation: string;
      related: Array<{
        id: string;
        category: string;
        question: string;
        shortAnswer: string;
        evidenceDetails: string;
        citation: string;
      }>;
    }>('/api/wisdom/ask', {
      method: 'POST',
      body: JSON.stringify({ question })
    })
};
