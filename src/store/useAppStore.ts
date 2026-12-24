import { create } from 'zustand';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  type CameraMode,
  type GameSettings,
  type QualityTier,
} from './settings';

export type BackendStatus = 'idle' | 'checking' | 'ok' | 'error';

interface AppState {
  backendStatus: BackendStatus;
  backendMessage: string | null;
  settings: GameSettings;
  setBackendStatus: (status: BackendStatus, message?: string | null) => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  setQuality: (quality: QualityTier) => void;
  setCameraMode: (mode: CameraMode) => void;
  resetSettings: () => void;
}

function patchSettings(settings: GameSettings): void {
  saveSettings(settings);
}

export const useAppStore = create<AppState>((set, get) => ({
  backendStatus: 'idle',
  backendMessage: null,
  settings: loadSettings(),
  setBackendStatus: (backendStatus, backendMessage = null) =>
    set({ backendStatus, backendMessage }),
  setMuted: (muted) => {
    const settings = { ...get().settings, muted };
    patchSettings(settings);
    set({ settings });
  },
  setVolume: (volume) => {
    const clamped = Math.min(1, Math.max(0, Number.isFinite(volume) ? volume : 0.6));
    const settings = { ...get().settings, volume: clamped };
    patchSettings(settings);
    set({ settings });
  },
  setQuality: (quality) => {
    const settings = { ...get().settings, quality };
    patchSettings(settings);
    set({ settings });
  },
  setCameraMode: (cameraMode) => {
    const settings = { ...get().settings, cameraMode };
    patchSettings(settings);
    set({ settings });
  },
  resetSettings: () => {
    const settings = { ...DEFAULT_SETTINGS };
    saveSettings(settings);
    set({ settings });
  },
}));
