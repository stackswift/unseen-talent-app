import { persist } from "zustand/middleware";
import { createStore } from "zustand/vanilla";

export interface DraftState {
  text: string;
  /** Epoch ms of the last local edit; 0 when empty. */
  updatedAt: number;
  /** `updatedAt` value last confirmed by the server. */
  syncedAt: number;
  setText: (text: string) => void;
  applyServerDraft: (text: string, updatedAt: number) => void;
  markSynced: (updatedAt: number) => void;
  reset: () => void;
}

export const draftStorageKey = (sessionId: string, turnIndex: number): string =>
  `unseen_draft:${sessionId}:${turnIndex}`;

function makeDraftStore(key: string) {
  return createStore<DraftState>()(
    persist(
      (set, get) => ({
        text: "",
        updatedAt: 0,
        syncedAt: 0,
        // Every keystroke lands here and is written to localStorage synchronously.
        setText: (text) => set({ text, updatedAt: Date.now() }),
        applyServerDraft: (text, updatedAt) => set({ text, updatedAt, syncedAt: updatedAt }),
        markSynced: (updatedAt) => {
          if (get().updatedAt === 0) return; // draft was cleared while the request was in flight
          set({ syncedAt: updatedAt });
        },
        reset: () => set({ text: "", updatedAt: 0, syncedAt: 0 }),
      }),
      {
        name: key,
        partialize: (s) => ({ text: s.text, updatedAt: s.updatedAt, syncedAt: s.syncedAt }),
      },
    ),
  );
}

export type DraftStore = ReturnType<typeof makeDraftStore>;

const stores = new Map<string, DraftStore>();

/** One persisted store per `unseen_draft:${sessionId}:${turnIndex}` key. Browser only. */
export function getDraftStore(sessionId: string, turnIndex: number): DraftStore {
  const key = draftStorageKey(sessionId, turnIndex);
  let store = stores.get(key);
  if (!store) {
    store = makeDraftStore(key);
    stores.set(key, store);
  }
  return store;
}

export function clearDraft(sessionId: string, turnIndex: number): void {
  const key = draftStorageKey(sessionId, turnIndex);
  const store = stores.get(key);
  if (store) {
    store.getState().reset();
    store.persist.clearStorage();
    stores.delete(key);
  } else if (typeof localStorage !== "undefined") {
    localStorage.removeItem(key);
  }
}
