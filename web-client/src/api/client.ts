// API client for the web client. Authentication is an HttpOnly session cookie set by
// /api/auth/login, so requests only need to be same-origin; no key lives in the browser.

import type {
  AuthStatus,
  EntryResponse,
  Member,
  MemberCreate,
  PaymentResponse,
  TodayResponse,
  VoidResponse,
} from './types';

export class ApiError extends Error {
  /** HTTP status, or 0 when the server could not be reached */
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const TIMEOUT_MS = 10_000;

function errorDetail(body: unknown, fallback: string): string {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === 'string') return detail;
  // FastAPI validation errors: [{ msg: "...", ... }]
  if (Array.isArray(detail)) {
    const messages = detail.map((d) => (d as { msg?: string }).msg).filter(Boolean);
    if (messages.length) return messages.join('; ');
  }
  return fallback;
}

export function createApi(fetchImpl: typeof fetch = (...args) => fetch(...args)) {
  let onUnauthorized: () => void = () => {};

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetchImpl(path, {
        ...init,
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...init.headers },
        signal: controller.signal,
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'AbortError';
      throw new ApiError(timedOut ? 'Request timed out' : 'Network error', 0);
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      // A 401 outside the login call means the session expired: send the user to login
      if (response.status === 401 && path !== '/api/auth/login') onUnauthorized();
      throw new ApiError(errorDetail(body, `HTTP ${response.status}`), response.status);
    }
    return response.json() as Promise<T>;
  }

  const post = <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });

  return {
    setUnauthorizedHandler(handler: () => void) {
      onUnauthorized = handler;
    },

    // Auth
    authStatus: () => request<AuthStatus>('/api/auth/me'),
    login: (password: string) => post<AuthStatus>('/api/auth/login', { password }),
    logout: () => post<AuthStatus>('/api/auth/logout'),

    // Members
    searchMembers: (query: string, limit = 20) =>
      request<Member[]>(`/api/members?${new URLSearchParams({ q: query, limit: String(limit) })}`),
    createMember: (member: MemberCreate) => post<Member>('/api/members', member),

    // Entries and payments
    checkIn: (memberId: number, notes?: string) =>
      post<EntryResponse>('/api/entry', { member_id: memberId, notes }),
    voidEntry: (entryId: number) => post<VoidResponse>(`/api/entry/${entryId}/void`),
    recordPayment: (memberId: number, amount: string, notes?: string) =>
      post<PaymentResponse>('/api/payment', { member_id: memberId, amount, notes }),
    voidPayment: (paymentId: number) => post<VoidResponse>(`/api/payment/${paymentId}/void`),

    // Front-desk panel
    today: () => request<TodayResponse>('/api/today'),
  };
}

export type Api = ReturnType<typeof createApi>;

export const api = createApi();
