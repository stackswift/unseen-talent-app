import { apiBaseUrl, mocksEnabled } from "@/lib/env";
import { useAuthStore } from "@/stores/authStore";
import type { ApiErrorBody, AuthResponse, RefreshRequest } from "@/types/api";

/** Normalised error for every failed API call. `status === 0` means the network failed. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  get isNetworkError(): boolean {
    return this.status === 0;
  }
}

export type Transport = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

let mockTransport: Promise<Transport> | null = null;

/** Real `fetch`, or the in-browser mock handler layer (loaded on demand to keep initial JS lean). */
export function getTransport(): Promise<Transport> {
  if (!mocksEnabled) return Promise.resolve((input, init) => fetch(input, init));
  mockTransport ??= import("@/mocks/handlers").then((m) => m.mockFetch);
  return mockTransport;
}

export const apiUrl = (path: string): string => `${apiBaseUrl}${path}`;

interface RequestOptions {
  body?: unknown;
  signal?: AbortSignal;
  /** Skip the bearer header and the 401 refresh flow (auth endpoints). */
  skipAuth?: boolean;
}

async function send(
  method: string,
  path: string,
  opts: RequestOptions,
  token: string | null,
): Promise<Response> {
  const headers = new Headers({ Accept: "application/json" });
  const init: RequestInit = { method, headers };
  if (opts.body instanceof FormData) {
    init.body = opts.body;
  } else if (opts.body !== undefined) {
    headers.set("Content-Type", "application/json");
    init.body = JSON.stringify(opts.body);
  }
  if (token && !opts.skipAuth) headers.set("Authorization", `Bearer ${token}`);
  if (opts.signal) init.signal = opts.signal;

  const transport = await getTransport();
  try {
    return await transport(apiUrl(path), init);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(0, "NETWORK_ERROR", "Can't reach the server. Check your connection.");
  }
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== "object" || value === null || !("error" in value)) return false;
  const inner = value.error;
  return (
    typeof inner === "object" &&
    inner !== null &&
    "code" in inner &&
    typeof inner.code === "string" &&
    "message" in inner &&
    typeof inner.message === "string"
  );
}

async function toApiError(res: Response): Promise<ApiError> {
  let parsed: unknown = null;
  try {
    parsed = await res.json();
  } catch {
    // non-JSON error body
  }
  if (isErrorBody(parsed)) {
    return new ApiError(res.status, parsed.error.code, parsed.error.message, parsed.error.details);
  }
  return new ApiError(res.status, `HTTP_${res.status}`, `Request failed (${res.status}).`);
}

let refreshInFlight: Promise<boolean> | null = null;

/** Single-flight token refresh: concurrent 401s share one refresh call. */
function refreshSession(): Promise<boolean> {
  refreshInFlight ??= (async () => {
    const { refreshToken } = useAuthStore.getState();
    if (!refreshToken) return false;
    try {
      const body: RefreshRequest = { refresh_token: refreshToken };
      const res = await send("POST", "/api/v1/auth/refresh", { body, skipAuth: true }, null);
      if (!res.ok) return false;
      const data = (await res.json()) as AuthResponse;
      useAuthStore.getState().setSession(data);
      return true;
    } catch {
      return false;
    }
  })().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

export async function request<T>(
  method: string,
  path: string,
  opts: RequestOptions = {},
): Promise<T> {
  let res = await send(method, path, opts, useAuthStore.getState().accessToken);

  if (res.status === 401 && !opts.skipAuth) {
    const refreshed = await refreshSession();
    if (!refreshed) {
      useAuthStore.getState().clear();
      throw new ApiError(401, "UNAUTHENTICATED", "Your session has ended. Please sign in again.");
    }
    res = await send(method, path, opts, useAuthStore.getState().accessToken);
  }

  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string, opts?: Omit<RequestOptions, "body">) => request<T>("GET", path, opts),
  post: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, "body">) =>
    request<T>("POST", path, { ...opts, body }),
  put: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, "body">) =>
    request<T>("PUT", path, { ...opts, body }),
};

export function errorMessage(err: unknown, fallback = "Something went wrong."): string {
  return err instanceof ApiError ? err.message : fallback;
}
