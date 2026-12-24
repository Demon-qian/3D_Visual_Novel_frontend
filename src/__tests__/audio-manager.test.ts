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
  const contexts: AudioContextLike[] = [];
  const persist = vi.fn((settings: GameSettings) => {
    persisted = settings;
  });
  const manager = new AudioManager({
    createContext: () => {
      const context = createFakeContext(stats);
      contexts.push(context);
      return context;
    },
    loadPersistedSettings: () => ({ ...persisted }),
    persistSettings: persist,
  });
  return { manager, stats, persist, contexts, getPersisted: () => persisted };
}

/** 等待串行操作链 + AudioContext 异步 resume/suspend 微任务落定。 */
function flush(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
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

  it('creates and resumes the context on unlock and does not accumulate contexts', async () => {
    const { manager, stats } = createManager();

    manager.unlock();
    await flush();
    expect(stats.contexts).toBe(1);
    expect(stats.resume).toBe(1);
    expect(manager.isUnlocked()).toBe(true);
    expect(manager.getContextState()).toBe('running');

    manager.unlock();
    manager.unlock();
    await flush();
    expect(stats.contexts).toBe(1);
    expect(stats.resume).toBe(1);
  });

  it('keeps unlocked=false when resume is rejected and retries successfully on the next gesture', async () => {
    const stats = createStats();
    let attempts = 0;
    let shouldFail = true;
    const manager = new AudioManager({
      createContext: () => {
        const context = createFakeContext(stats);
        const realResume = context.resume.bind(context);
        context.resume = () => {
          attempts += 1;
          if (shouldFail) {
            shouldFail = false;
            return Promise.reject(new Error('NotAllowedError'));
          }
          return realResume();
        };
        return context;
      },
      loadPersistedSettings: () => ({ ...DEFAULT_SETTINGS }),
      persistSettings: () => undefined,
    });

    manager.unlock();
    await flush();
    expect(attempts).toBe(1);
    expect(manager.isUnlocked()).toBe(false);
    // 未成功解锁时 cue 不应堆积
    const oscBefore = stats.oscillators;
    manager.playCue('ui_click');
    expect(stats.oscillators).toBe(oscBefore);

    manager.unlock();
    await flush();
    expect(attempts).toBe(2);
    expect(manager.isUnlocked()).toBe(true);
    expect(manager.getContextState()).toBe('running');
    manager.playCue('ui_click');
    expect(stats.oscillators).toBeGreaterThan(oscBefore);
  });

  it('does not play cues while the context is suspended', async () => {
    const { manager, stats } = createManager();
    manager.unlock();
    await flush();
    const oscBefore = stats.oscillators;
    manager.suspend();
    await flush();
    expect(manager.getContextState()).toBe('suspended');
    manager.playCue('ui_click');
    expect(stats.oscillators).toBe(oscBefore);
  });

  it('rebuilds the context when a closed context is encountered and restarts the current scene', async () => {
    const { manager, stats, contexts } = createManager();
    manager.setScene('campus');
    manager.unlock();
    await flush();
    expect(contexts).toHaveLength(1);
    expect(manager.getScene()).toBe('campus');
    const oscillatorsBefore = stats.oscillators;
    contexts[0]!.state = 'closed';

    manager.unlock();
    await flush();
    expect(stats.contexts).toBe(2);
    expect(manager.isUnlocked()).toBe(true);
    expect(manager.getContextState()).toBe('running');
    // 重建后 unlocked 复位并重新启动当前场景环境音
    expect(manager.getScene()).toBe('campus');
    expect(stats.oscillators).toBeGreaterThan(oscillatorsBefore);
  });

  it('starts ambience only after unlock and fades out old scene nodes on switch', async () => {
    const { manager, stats } = createManager();
    manager.setScene('campus');
    manager.unlock();
    await flush();
    expect(stats.bufferSources).toBeGreaterThan(0);

    const beforeOsc = stats.oscillators;
    const beforeStops = stats.stops;
    const beforeDisconnects = stats.disconnects;
    manager.setScene('library');

    expect(manager.getScene()).toBe('library');
    expect(stats.oscillators).toBeGreaterThan(beforeOsc);
    // 场景切换先淡出并定时停止（now + 0.25），旧节点延迟断开避免硬切爆音
    expect(stats.stops).toBeGreaterThan(beforeStops);
    expect(stats.disconnects).toBe(beforeDisconnects);
    await new Promise((resolve) => {
      setTimeout(resolve, 320);
    });
    expect(stats.disconnects).toBeGreaterThan(beforeDisconnects);
  });

  it('supports every audio scene key and clears ambience for null', async () => {
    const { manager, stats } = createManager();
    manager.unlock();
    await flush();
    for (const scene of AUDIO_SCENE_KEYS) {
      manager.setScene(scene);
      expect(manager.getScene()).toBe(scene);
    }
    const stopsBefore = stats.stops;
    manager.setScene(null);
    expect(manager.getScene()).toBeNull();
    expect(stats.stops).toBeGreaterThan(stopsBefore);
  });

  it('suspends on hide and resumes when visible, only while unlocked', async () => {
    const { manager, stats } = createManager();
    manager.suspend();
    await flush();
    expect(stats.suspend).toBe(0);

    manager.unlock();
    await flush();
    manager.suspend();
    await flush();
    expect(stats.suspend).toBe(1);
    expect(manager.getContextState()).toBe('suspended');

    manager.resume();
    await flush();
    expect(stats.resume).toBe(2);
    expect(manager.getContextState()).toBe('running');
  });

  it('serializes suspend/resume so the final state matches the latest intent', async () => {
    const { manager, stats } = createManager();
    manager.unlock();
    await flush();

    // 先隐藏再恢复：最终必须保持 running，不执行 suspend
    manager.suspend();
    manager.resume();
    await flush();
    expect(stats.suspend).toBe(0);
    expect(manager.getContextState()).toBe('running');

    // 先恢复再隐藏：最终必须 suspended
    manager.resume();
    manager.suspend();
    await flush();
    expect(manager.getContextState()).toBe('suspended');
    expect(stats.suspend).toBe(1);
  });

  it('closes the context on dispose, clears the scene and can be unlocked again without stale ambience', async () => {
    const { manager, stats } = createManager();
    manager.unlock();
    await flush();
    manager.setScene('campus');

    manager.dispose();
    expect(stats.close).toBe(1);
    expect(manager.getContextState()).toBe('none');
    expect(manager.isUnlocked()).toBe(false);
    expect(manager.getScene()).toBeNull();
    expect(stats.disconnects).toBeGreaterThan(0);

    // 退出后在登录页重新解锁：不再启动已清空场景的环境音
    const oscillatorsAfterDispose = stats.oscillators;
    const buffersAfterDispose = stats.bufferSources;
    manager.unlock();
    await flush();
    expect(stats.contexts).toBe(2);
    expect(manager.isUnlocked()).toBe(true);
    expect(manager.getScene()).toBeNull();
    expect(stats.oscillators).toBe(oscillatorsAfterDispose);
    expect(stats.bufferSources).toBe(buffersAfterDispose);

    const oscBefore = stats.oscillators;
    manager.playCue('ui_click');
    expect(stats.oscillators).toBeGreaterThan(oscBefore);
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

  it('toggles mute, updates the master gain and persists to storage', async () => {
    const { manager, persist, getPersisted } = createManager();
    manager.unlock();
    await flush();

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

  it('preserves non-audio settings (quality/cameraMode) when persisting mute or volume', () => {
    let persisted: GameSettings = {
      ...DEFAULT_SETTINGS,
      quality: 'low',
      cameraMode: 'third',
    };
    const manager = new AudioManager({
      createContext: () => createFakeContext(createStats()),
      loadPersistedSettings: () => ({ ...persisted }),
      persistSettings: (settings) => {
        persisted = settings;
      },
    });

    manager.setMuted(true);
    expect(persisted.muted).toBe(true);
    expect(persisted.quality).toBe('low');
    expect(persisted.cameraMode).toBe('third');

    manager.setVolume(0.3);
    expect(persisted.volume).toBeCloseTo(0.3, 5);
    expect(persisted.quality).toBe('low');
    expect(persisted.cameraMode).toBe('third');
  });

  it('suppresses cues while muted or before unlock, and plays them once unlocked', async () => {
    const { manager, stats } = createManager();
    manager.playCue('ui_click');
    expect(stats.oscillators).toBe(0);

    manager.unlock();
    await flush();
    manager.setMuted(true);
    const mutedOsc = stats.oscillators;
    manager.playCue('interact_prompt');
    expect(stats.oscillators).toBe(mutedOsc);

    manager.setMuted(false);
    manager.playCue('interact_prompt');
    expect(stats.oscillators).toBeGreaterThan(mutedOsc);
  });

  it('synthesizes every cue kind with oscillators or noise bursts', async () => {
    const { manager, stats } = createManager();
    manager.unlock();
    await flush();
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
