import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { bootstrapSession, type SessionBootstrapResult } from '../api/session-bootstrap';
import { useAppStore } from '../store/useAppStore';
import { useGameStore } from '../store/useGameStore';

const audioMock = vi.hoisted(() => ({
  unlock: vi.fn(),
  setScene: vi.fn(),
  setMuted: vi.fn(),
  setVolume: vi.fn(),
  close: vi.fn(),
  suspend: vi.fn(),
  resume: vi.fn(),
  playCue: vi.fn(),
}));

vi.mock('../audio/audio-manager', () => ({
  audioManager: audioMock,
}));

vi.mock('../api/session-bootstrap', () => ({
  bootstrapSession: vi.fn(),
}));

vi.mock('../api/locations', () => ({
  fetchLocationLayout: vi.fn(),
  fetchLocations: vi.fn().mockResolvedValue([]),
}));

vi.mock('../api/progress', () => ({
  fetchProgress: vi.fn().mockResolvedValue({
    hasActivePlaythrough: false,
    playthroughId: null,
    status: null,
    currentLocationId: null,
    collectedFragmentCount: 0,
    totalFragmentCount: 0,
    fragments: [],
    locations: [],
  }),
}));

vi.mock('../three/roaming-controller', () => {
  class FakeRoamingController {
    getVisualEntry(): { assetKey: string | null } {
      return { assetKey: null };
    }
    setCameraMode(): void {
      // 测试替身
    }
    dispose(): void {
      // 测试替身
    }
  }
  return { RoamingController: FakeRoamingController };
});

const bootstrapMock = vi.mocked(bootstrapSession);

const authenticated: SessionBootstrapResult = {
  session: {
    authenticated: true,
    user: { id: '1', username: 'demo_player', displayName: '演示玩家' },
    csrfCookieName: 'vn_csrf',
  },
  currentPlaythrough: {
    hasActivePlaythrough: true,
    playthrough: {
      playthroughId: '1',
      status: 'active',
      version: 2,
      location: { id: 'loc_library', name: '图书馆', description: null },
      layout: {
        id: 'layout_library_v4',
        locationId: 'loc_library',
        layoutVersion: 4,
        schemaVersion: 1,
        compatibleFromVersion: 1,
        spawn: { x: 0, y: 0, z: 0, yaw: 0 },
        geometry: { buildings: [], colliders: [] },
        triggerZones: [],
        portals: [],
      },
      currentNodeId: null,
      endingNodeId: null,
      endingType: null,
      visibleNode: null,
      visibleChoices: [],
      fragments: [],
      newFragmentIds: [],
    },
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  bootstrapMock.mockResolvedValue(authenticated);
  useAppStore.setState({ backendStatus: 'idle', backendMessage: null });
  useAppStore.setState({
    settings: { muted: false, volume: 0.6, quality: 'medium', cameraMode: 'first' },
  });
});

afterEach(() => {
  cleanup();
  useGameStore.getState().reset();
  localStorage.clear();
});

describe('App audio lifecycle', () => {
  it('unlocks audio on the first user interaction and switches to the location scene', async () => {
    render(<App />);
    await screen.findByRole('main', { name: '游戏主界面' });

    expect(audioMock.unlock).not.toHaveBeenCalled();
    fireEvent.pointerDown(window);
    expect(audioMock.unlock).toHaveBeenCalledTimes(1);
    expect(audioMock.setScene).toHaveBeenCalledWith('library');

    // 仅首次交互解锁
    fireEvent.pointerDown(window);
    fireEvent.keyDown(window, { code: 'KeyW' });
    expect(audioMock.unlock).toHaveBeenCalledTimes(1);
  });

  it('suspends audio when the page becomes hidden and resumes when visible', async () => {
    render(<App />);
    await screen.findByRole('main', { name: '游戏主界面' });

    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(audioMock.suspend).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(audioMock.resume).toHaveBeenCalledTimes(1);
    Reflect.deleteProperty(document, 'hidden');
  });

  it('syncs stored mute/volume settings to the audio manager and closes on unmount', async () => {
    useAppStore.setState({
      settings: { muted: true, volume: 0.4, quality: 'medium', cameraMode: 'first' },
    });
    const { unmount } = render(<App />);
    await screen.findByRole('main', { name: '游戏主界面' });

    expect(audioMock.setMuted).toHaveBeenCalledWith(true);
    expect(audioMock.setVolume).toHaveBeenCalledWith(0.4);

    unmount();
    expect(audioMock.close).toHaveBeenCalled();
  });
});
