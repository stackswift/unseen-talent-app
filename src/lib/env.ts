/** Mock transport is ON unless VITE_ENABLE_MOCKS is explicitly "false". */
export const mocksEnabled: boolean = import.meta.env["VITE_ENABLE_MOCKS"] !== "false";

const rawBase: unknown = import.meta.env["VITE_API_BASE_URL"];
export const apiBaseUrl: string = typeof rawBase === "string" ? rawBase.replace(/\/$/, "") : "";
