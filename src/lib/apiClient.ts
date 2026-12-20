import { apiBaseUrl, mocksEnabled } from "@/lib/env";
import { useAuthStore } from "@/stores/authStore";

/** Normalized error for every failed API call. `status === 0` indicates a network failure. */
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

/** Real `fetch`, or the optional in-browser mock handler when `VITE_ENABLE_MOCKS=true`. */
export function getTransport(): Promise<Transport> {
  if (!mocksEnabled) return Promise.resolve((input, init) => fetch(input, init));
  mockTransport ??= import("@/mocks/handlers").then((m) => m.mockFetch);
  return mockTransport;
}

export const apiUrl = (path: string): string => `${apiBaseUrl}${path}`;

interface RequestOptions {
  body?: unknown;
  signal?: AbortSignal | undefined;
  skipAuth?: boolean | undefined;
}

async function toApiError(res: Response): Promise<ApiError> {
  let code = `HTTP_${res.status}`;
  let message = res.statusText || `Request failed (${res.status}).`;
  let details: unknown = null;

  try {
    const contentType = res.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const payload = (await res.json()) as Record<string, unknown>;
      details = payload;

      // Go Core format: { error: "message" }
      if (typeof payload["error"] === "string") {
        message = payload["error"];
      } else if (typeof payload["error"] === "object" && payload["error"] !== null) {
        const inner = payload["error"] as Record<string, unknown>;
        if (typeof inner["code"] === "string") code = inner["code"];
        if (typeof inner["message"] === "string") message = inner["message"];
      }

      // FastAPI format: { detail: "message" | [{ msg: "..." }] }
      if (typeof payload["detail"] === "string") {
        message = payload["detail"];
      } else if (Array.isArray(payload["detail"])) {
        const msgs = payload["detail"]
          .map((item) =>
            typeof item === "object" && item !== null && "msg" in item
              ? String((item as { msg?: unknown }).msg ?? "")
              : "",
          )
          .filter(Boolean);
        if (msgs.length > 0) message = msgs.join("; ");
      }

      if (typeof payload["code"] === "string") code = payload["code"];
      if (typeof payload["message"] === "string" && typeof payload["error"] !== "string") {
        message = payload["message"];
      }
    } else {
      const text = (await res.text()).trim();
      if (text) message = text.slice(0, 240);
    }
  } catch {
    // Keep fallback status message
  }

  return new ApiError(res.status, code, message, details);
}

export async function request<T>(
  method: string,
  path: string,
  opts: RequestOptions = {},
): Promise<T> {
  const headers = new Headers({ Accept: "application/json" });
  const init: RequestInit = { method, headers };

  if (opts.body instanceof FormData) {
    init.body = opts.body;
  } else if (opts.body !== undefined) {
    headers.set("Content-Type", "application/json");
    init.body = JSON.stringify(opts.body);
  }

  const token = useAuthStore.getState().session?.access_token;
  if (token && !opts.skipAuth) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  if (opts.signal) init.signal = opts.signal;

  const transport = await getTransport();
  let res: Response;
  try {
    res = await transport(apiUrl(path), init);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(0, "NETWORK_ERROR", "Can't reach the server. Check your connection.");
  }

  if (res.status === 401 && !opts.skipAuth) {
    useAuthStore.getState().clear();
    throw new ApiError(401, "UNAUTHENTICATED", "Your session expired. Please sign in again.");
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
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
