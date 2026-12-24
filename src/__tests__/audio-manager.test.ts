import { describe, expect, it, vi } from 'vitest';
import {
  AudioManager,
  AUDIO_SCENE_KEYS,
  type AudioBufferLike,
  type AudioBufferSourceLike,
  type AudioContextLike,
  type AudioFilterLike,
  type AudioGainLike,
  type AudioNodeLike,
  type AudioOscillatorLike,
  type AudioParamLike,
} from '../audio/audio-manager';
import { DEFAULT_SETTINGS, type GameSettings } from '../store/settings';

function createParam(initial = 0): AudioParamLike & { calls: string[] } {
  const calls: string[] = [];
  return {
    value: initial,
    calls,
    setValueAtTime(value: number) {
      this.value = value;
      calls.push('set');
    },
    linearRampToValueAtTime(value: number) {
      this.value = value;
      calls.push('linear');
    },
    exponentialRampToValueAtTime(value: number) {
      this.value = value;
      calls.push('exp');
    },
    cancelScheduledValues() {
      calls.push('cancel');
    },
  };
}

interface FakeStats {
  contexts: number;
  resume: number;
  suspend: number;
  close: number;
  oscillators: number;
  bufferSources: number;
  gains: number;
  filters: number;
  stops: number;
  disconnects: number;
}

function createFakeContext(stats: FakeStats): AudioContextLike {
  const makeNode = (): AudioNodeLike => ({
    connect: (destination) => destination,
    disconnect: () => {
      stats.disconnects += 1;
    },
  });
  const context: AudioContextLike = {
    state: 'suspended',
    currentTime: 1,
    sampleRate: 8000,
    destination: makeNode(),
    createGain(): AudioGainLike {
      stats.gains += 1;
      const node = makeNode();
      return { ...node, gain: createParam(1) };
    },
    createOscillator(): AudioOscillatorLike {
      stats.oscillators += 1;
      const node = makeNode();
      return {
        ...node,
        type: 'sine',
        frequency: createParam(440),
        detune: createParam(0),
        start: () => undefined,
        stop: () => {
          stats.stops += 1;
        },
      };
    },
    createBiquadFilter(): AudioFilterLike {
      stats.filters += 1;
      const node = makeNode();
      return { ...node, type: 'lowpass', frequency: createParam(350), Q: createParam(1) };
    },
    createBufferSource(): AudioBufferSourceLike {
      stats.bufferSources += 1;
      const node = makeNode();
      return {
        ...node,
        buffer: null,
        loop: false,
        start: () => undefined,
        stop: () => {
          stats.stops += 1;
        },
      };
    },
    createBuffer(_channels: number, length: number): AudioBufferLike {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    },
    resume: () => {
      stats.resume += 1;
      context.state = 'running';
      return Promise.resolve();
    },
    suspend: () => {
      stats.suspend += 1;
      context.state = 'suspended';
      return Promise.resolve();
    },
    close: () => {
      stats.close += 1;
      context.state = 'closed';
      return Promise.resolve();
    },
  };
  stats.contexts += 1;
  return context;
}

function createStats(): FakeStats {
  return {
    contexts: 0,
    resume: 0,
    suspend: 0,
    close: 0,
    oscillators: 0,
    bufferSources: 0,
    gains: 0,
    filters: 0,
    stops: 0,
    disconnects: 0,
  };
}

function createManager(initial: Partial<GameSettings> = {}) {
  const stats = createStats();
  let persisted: GameSettings = { ...DEFAULT_SETTINGS, ...initial };
  const persist = vi.fn((settings: GameSettings) => {
    persisted = settings;
  });
  const manager = new AudioManager({
    createContext: () => createFakeContext(stats),
    loadPersistedSettings: () => ({ ...persisted }),
    persistSettings: persist,
  });
  return { manager, stats, persist, getPersisted: () => persisted };
}

describe('AudioManager lifecycle', () => {
  it('does not create an AudioContext before the first user interaction', () => {
    const { manager, stats } = createManager();

    manager.setScene('campus');
    expect(stats.contexts).toBe(0);
    expect(manager.getContextState()).toBe('none');
    expect(manager.isUnlocked()).toBe(false);

    manager.playCue('ui_click');
    expect(stats.oscillators).toBe(0);
  });

  it('creates and resumes the context on unlock and does not accumulate contexts', () => {
    const { manager, stats } = createManager();

    manager.unlock();
    expect(stats.contexts).toBe(1);
    expect(stats.resume).toBe(1);
    expect(manager.isUnlocked()).toBe(true);
    expect(manager.getContextState()).toBe('running');

    manager.unlock();
    manager.unlock();
    expect(stats.contexts).toBe(1);
  });

  it('starts ambience only after unlock and switches scenes by stopping old nodes', () => {
    const { manager, stats } = createManager();
    manager.setScene('campus');
    manager.unlock();
    expect(stats.bufferSources).toBeGreaterThan(0);

    const beforeOsc = stats.oscillators;
    const beforeDisconnects = stats.disconnects;
    manager.setScene('library');

    expect(manager.getScene()).toBe('library');
    expect(stats.oscillators).toBeGreaterThan(beforeOsc);
    expect(stats.disconnects).toBeGreaterThan(beforeDisconnects);
    // 旧场景节点被 stop（环境音节点 + 可能的音效节点）
    expect(stats.stops).toBeGreaterThan(0);
  });

  it('supports every audio scene key and clears ambience for null', () => {
    const { manager, stats } = createManager();
    manager.unlock();
    for (const scene of AUDIO_SCENE_KEYS) {
      manager.setScene(scene);
      expect(manager.getScene()).toBe(scene);
    }
    const stopsBefore = stats.stops;
    manager.setScene(null);
    expect(manager.getScene()).toBeNull();
    expect(stats.stops).toBeGreaterThan(stopsBefore);
  });

  it('suspends on hide and resumes when visible, only while unlocked', () => {
    const { manager, stats } = createManager();
    manager.suspend();
    expect(stats.suspend).toBe(0);

    manager.unlock();
    manager.suspend();
    expect(stats.suspend).toBe(1);
    expect(manager.getContextState()).toBe('suspended');

    manager.resume();
    expect(stats.resume).toBe(2);
    expect(manager.getContextState()).toBe('running');
  });

  it('closes the context on dispose and can be unlocked again for a fresh context', () => {
    const { manager, stats } = createManager();
    manager.unlock();
    manager.setScene('campus');

    manager.dispose();
    expect(stats.close).toBe(1);
    expect(manager.getContextState()).toBe('none');
    expect(manager.isUnlocked()).toBe(false);
    expect(stats.disconnects).toBeGreaterThan(0);

    manager.unlock();
    expect(stats.contexts).toBe(2);
    expect(manager.isUnlocked()).toBe(true);
  });

  it('degrades silently when Web Audio is unavailable', () => {
    const manager = new AudioManager({
      createContext: () => {
        throw new Error('no audio');
      },
      loadPersistedSettings: () => ({ ...DEFAULT_SETTINGS }),
      persistSettings: () => undefined,
    });
    expect(() => {
      manager.unlock();
      manager.setScene('library');
      manager.playCue('door');
      manager.suspend();
      manager.dispose();
    }).not.toThrow();
    expect(manager.getContextState()).toBe('none');
  });
});

describe('AudioManager mute and settings persistence', () => {
  it('restores persisted mute/volume without creating a context', () => {
    const { manager, stats, persist } = createManager({ muted: true, volume: 0.25 });
    expect(manager.isMuted()).toBe(true);
    expect(manager.getVolume()).toBe(0.25);
    expect(stats.contexts).toBe(0);
    expect(persist).not.toHaveBeenCalled();
  });

  it('toggles mute, updates the master gain and persists to storage', () => {
    const { manager, persist, getPersisted } = createManager();
    manager.unlock();

    manager.setMuted(true);
    expect(manager.isMuted()).toBe(true);
    expect(getPersisted().muted).toBe(true);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(persist.mock.calls[0]?.[0]).toMatchObject({ muted: true });

    manager.setMuted(false);
    expect(manager.isMuted()).toBe(false);
    expect(getPersisted().muted).toBe(false);
    expect(persist).toHaveBeenCalledTimes(2);
  });

  it('clamps volume into [0, 1] and persists it', () => {
    const { manager, getPersisted } = createManager();
    manager.setVolume(2);
    expect(manager.getVolume()).toBe(1);
    manager.setVolume(-1);
    expect(manager.getVolume()).toBe(0);
    manager.setVolume(Number.NaN);
    expect(manager.getVolume()).toBe(0.6);
    expect(getPersisted().volume).toBe(0.6);
  });

  it('suppresses cues while muted or before unlock, and plays them once unlocked', () => {
    const { manager, stats } = createManager();
    manager.playCue('ui_click');
    expect(stats.oscillators).toBe(0);

    manager.unlock();
    manager.setMuted(true);
    const mutedOsc = stats.oscillators;
    manager.playCue('interact_prompt');
    expect(stats.oscillators).toBe(mutedOsc);

    manager.setMuted(false);
    manager.playCue('interact_prompt');
    expect(stats.oscillators).toBeGreaterThan(mutedOsc);
  });

  it('synthesizes every cue kind with oscillators or noise bursts', () => {
    const { manager, stats } = createManager();
    manager.unlock();
    const oscBefore = stats.oscillators;
    const noiseBefore = stats.bufferSources;

    manager.playCue('ui_click');
    manager.playCue('interact_prompt');
    manager.playCue('door');
    manager.playCue('footstep');
    manager.playCue('dialogue_advance');
    manager.playCue('fragment');

    expect(stats.oscillators).toBeGreaterThan(oscBefore);
    expect(stats.bufferSources).toBeGreaterThan(noiseBefore);
  });

  it('exposes a replaceable BGM placeholder source', () => {
    const { manager } = createManager();
    expect(manager.getBgmSource().kind).toBe('synth');
    manager.setBgmSource({ kind: 'file', label: 'bgm_campus.ogg（占位）' });
    expect(manager.getBgmSource()).toEqual({ kind: 'file', label: 'bgm_campus.ogg（占位）' });
  });
});
