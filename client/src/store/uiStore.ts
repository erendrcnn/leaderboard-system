// AI-assisted (Cursor): lightweight Zustand store for UI/client state (RFC §4.3).
// Server state lives in TanStack Query; this holds only UI concerns.
import { create } from 'zustand';

interface UiState {
  /** The currently viewed player id (drives the self-window). */
  currentUserId: string | null;
  setCurrentUserId: (id: string | null) => void;
}

export const useUiStore = create<UiState>((set) => ({
  currentUserId: null,
  setCurrentUserId: (id) => set({ currentUserId: id }),
}));
