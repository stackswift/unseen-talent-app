import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { AuthSession, UserRole } from "@/types/api";

interface AuthState {
  session: AuthSession | null;
  hydrated: boolean;
  setSession: (session: AuthSession) => void;
  clear: () => void;
  markHydrated: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      session: null,
      hydrated: false,
      setSession: (session) => set({ session }),
      clear: () => set({ session: null }),
      markHydrated: () => set({ hydrated: true }),
    }),
    {
      name: "unseen_auth_v2",
      skipHydration: true,
      partialize: (s) => ({ session: s.session }),
    },
  ),
);

export function homePathForRole(role: UserRole): "/candidate/onboarding" | "/recruiter" {
  return role === "CANDIDATE" ? "/candidate/onboarding" : "/recruiter";
}
