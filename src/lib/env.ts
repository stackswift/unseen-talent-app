/**
 * Mock transport is OFF by default so all `/api/v1/*` requests hit the real backend
 * (proxied via Vite in dev and Vercel/Nitro rewrites in production).
 * Opt in explicitly with `VITE_ENABLE_MOCKS=true` (and `VITE_ENABLE_MSW` not `"false"`).
 */
export const mocksEnabled: boolean =
  import.meta.env["VITE_ENABLE_MOCKS"] === "true" && import.meta.env["VITE_ENABLE_MSW"] !== "false";

const rawBase: unknown = import.meta.env["VITE_API_BASE_URL"];
export const apiBaseUrl: string = typeof rawBase === "string" ? rawBase.replace(/\/$/, "") : "";
