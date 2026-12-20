import { create } from "zustand";
import { persist } from "zustand/middleware";

export const EMPTY_TASKS: readonly string[] = Object.freeze([]);

interface CoachChecklistState {
  /** sessionId -> completed task ids */
  done: Record<string, string[]>;
  toggle: (sessionId: string, taskId: string) => void;
}

export const useCoachChecklistStore = create<CoachChecklistState>()(
  persist(
    (set) => ({
      done: {},
      toggle: (sessionId, taskId) =>
        set((s) => {
          const current = s.done[sessionId] ?? [];
          const next = current.includes(taskId)
            ? current.filter((id) => id !== taskId)
            : [...current, taskId];
          return { done: { ...s.done, [sessionId]: next } };
        }),
    }),
    { name: "unseen_coach_checklist", partialize: (s) => ({ done: s.done }) },
  ),
);
