import { create } from 'zustand';

export type BackendStatus = 'idle' | 'checking' | 'ok' | 'error';

interface AppState {
  backendStatus: BackendStatus;
  backendMessage: string | null;
  setBackendStatus: (status: BackendStatus, message?: string | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  backendStatus: 'idle',
  backendMessage: null,
  setBackendStatus: (backendStatus, backendMessage = null) =>
    set({ backendStatus, backendMessage }),
}));
