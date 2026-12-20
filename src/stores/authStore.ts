import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { AuthResponse, AuthUser } from "@/types/api";

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  /** True once the persisted session has been read from localStorage. */
  hydrated: boolean;
  setSession: (res: AuthResponse) => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  clear: () => void;
  markHydrated: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      hydrated: false,
      setSession: (res) =>
        set({ user: res.user, accessToken: res.access_token, refreshToken: res.refresh_token }),
      setTokens: (accessToken, refreshToken) => set({ accessToken, refreshToken }),
      clear: () => set({ user: null, accessToken: null, refreshToken: null }),
      markHydrated: () => set({ hydrated: true }),
    }),
    {
      name: "unseen_auth",
      // Rehydrated in AppProviders after mount so server and first client render agree.
      skipHydration: true,
      partialize: (s) => ({
        user: s.user,
        accessToken: s.accessToken,
        refreshToken: s.refreshToken,
      }),
    },
  ),
);

export function homePathForRole(role: AuthUser["role"]): "/candidate/onboarding" | "/recruiter" {
  return role === "CANDIDATE" ? "/candidate/onboarding" : "/recruiter";
}
