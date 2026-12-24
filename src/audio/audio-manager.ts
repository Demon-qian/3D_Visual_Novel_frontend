import {
  loadSettings,
  saveSettings,
  type AudioSceneKey,
  type GameSettings,
} from '../store/settings';

/**
 * 阶段六程序化音频管理器（决策 A：Web Audio 合成 + BGM 占位，不加载外部音频文件）。
 *
 * 生命周期约定：
 * - 首次用户交互后（点击画布/登录成功/开始新游戏）才创建并 resume AudioContext（浏览器自动播放策略）；
 * - 退出登录/组件卸载调用 dispose() 关闭上下文；页面隐藏 suspend()，恢复可见 resume()；
 * - 静音/音量持久化到 localStorage（仅存设置，不存会话）。
 */

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, time: number): void;
  linearRampToValueAtTime(value: number, time: number): void;
  exponentialRampToValueAtTime(value: number, time: number): void;
  cancelScheduledValues(time: number): void;
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): AudioNodeLike;
  disconnect(): void;
}

export interface AudioGainLike extends AudioNodeLike {
  gain: AudioParamLike;
}

export interface AudioOscillatorLike extends AudioNodeLike {
  type: OscillatorType;
  frequency: AudioParamLike;
  detune: AudioParamLike;
  start(time?: number): void;
  stop(time?: number): void;
}

export interface AudioFilterLike extends AudioNodeLike {
  type: BiquadFilterType;
  frequency: AudioParamLike;
  Q: AudioParamLike;
}

export interface AudioBufferLike {
  getChannelData(channel: number): Float32Array;
}

export interface AudioBufferSourceLike extends AudioNodeLike {
  buffer: AudioBufferLike | null;
  loop: boolean;
  start(time?: number): void;
  stop(time?: number): void;
}

export interface AudioContextLike {
  state: 'suspended' | 'running' | 'closed';
  currentTime: number;
  sampleRate: number;
  destination: AudioNodeLike;
  createGain(): AudioGainLike;
  createOscillator(): AudioOscillatorLike;
  createBiquadFilter(): AudioFilterLike;
  createBufferSource(): AudioBufferSourceLike;
  createBuffer(channels: number, length: number, sampleRate: number): AudioBufferLike;
  resume(): Promise<void> | void;
  suspend(): Promise<void> | void;
  close(): Promise<void> | void;
}

export type AudioContextFactory = () => AudioContextLike;

export type AudioCue =
  | 'ui_click'
  | 'interact_prompt'
  | 'door'
  | 'footstep'
  | 'dialogue_advance'
  | 'fragment';

/** BGM 来源接口占位：后续换音频文件只替换来源实现，不改调用方。 */
export interface BgmSource {
  kind: 'synth' | 'file';
  label: string;
}

export interface AudioManagerOptions {
  createContext?: AudioContextFactory;
  /** 测试注入；默认读写 localStorage。 */
  loadPersistedSettings?: () => GameSettings;
  persistSettings?: (settings: GameSettings) => void;
}

const DEFAULT_VOLUME = 0.6;
const GAIN_FLOOR = 0.0001;

function defaultCreateContext(): AudioContextLike {
  const view = globalThis as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };
  const Ctor = view.AudioContext ?? view.webkitAudioContext;
  if (!Ctor) {
    throw new Error('当前浏览器不支持 Web Audio，音频已禁用');
  }
  return new Ctor();
}

/** 每个场景的环境音与 BGM 占位配方（纯合成，无外部文件）。 */
interface SceneRecipe {
  noiseGain: number;
  noiseFilterHz: number;
  noiseQ: number;
  padNotes: readonly number[];
  padGain: number;
  droneHz: number | null;
  droneGain: number;
}

const SCENE_RECIPES: Record<AudioSceneKey, SceneRecipe> = {
  campus: {
    noiseGain: 0.05,
    noiseFilterHz: 620,
    noiseQ: 0.7,
    padNotes: [220, 277.18, 329.63],
    padGain: 0.018,
    droneHz: null,
    droneGain: 0,
  },
  library: {
    noiseGain: 0.018,
    noiseFilterHz: 320,
    noiseQ: 0.6,
    padNotes: [196, 246.94, 293.66],
    padGain: 0.012,
    droneHz: 60,
    droneGain: 0.022,
  },
  old_building: {
    noiseGain: 0.03,
    noiseFilterHz: 460,
    noiseQ: 0.9,
    padNotes: [174.61, 220, 261.63],
    padGain: 0.014,
    droneHz: 55,
    droneGain: 0.03,
  },
  rooftop: {
    noiseGain: 0.075,
    noiseFilterHz: 880,
    noiseQ: 1.1,
    padNotes: [233.08, 293.66, 349.23],
    padGain: 0.016,
    droneHz: null,
    droneGain: 0,
  },
  dialogue: {
    noiseGain: 0.012,
    noiseFilterHz: 300,
    noiseQ: 0.6,
    padNotes: [196, 233.08, 293.66],
    padGain: 0.014,
    droneHz: null,
    droneGain: 0,
  },
  ending: {
    noiseGain: 0.01,
    noiseFilterHz: 360,
    noiseQ: 0.5,
    padNotes: [261.63, 329.63, 392],
    padGain: 0.02,
    droneHz: null,
    droneGain: 0,
  },
};

export const AUDIO_SCENE_KEYS: readonly AudioSceneKey[] = [
  'campus',
  'library',
  'old_building',
  'rooftop',
  'dialogue',
  'ending',
];

export class AudioManager {
  private readonly createContext: AudioContextFactory;
  private readonly loadPersistedSettings: () => GameSettings;
  private readonly persistSettings: (settings: GameSettings) => void;
  private settings: GameSettings;
  private context: AudioContextLike | null = null;
  private master: AudioGainLike | null = null;
  private ambienceNodes: AudioNodeLike[] = [];
  private noiseBuffer: AudioBufferLike | null = null;
  private scene: AudioSceneKey | null = null;
  private unlocked = false;
  private bgmSource: BgmSource = { kind: 'synth', label: '程序化和弦占位（BGM 占位）' };

  constructor(options: AudioManagerOptions = {}) {
    this.createContext = options.createContext ?? defaultCreateContext;
    this.loadPersistedSettings = options.loadPersistedSettings ?? loadSettings;
    this.persistSettings =
      options.persistSettings ??
      ((settings) => {
        saveSettings(settings);
      });
    this.settings = this.loadPersistedSettings();
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  isMuted(): boolean {
    return this.settings.muted;
  }

  getVolume(): number {
    return this.settings.volume;
  }

  getScene(): AudioSceneKey | null {
    return this.scene;
  }

  getBgmSource(): BgmSource {
    return this.bgmSource;
  }

  /** 预留：后续换音频文件时只替换来源实现，不改调用方。 */
  setBgmSource(source: BgmSource): void {
    this.bgmSource = source;
  }

  getContextState(): AudioContextLike['state'] | 'none' {
    return this.context ? this.context.state : 'none';
  }

  /**
   * 首次用户交互后调用：创建/恢复 AudioContext 并启动当前场景环境音。
   * 静音状态下也允许创建上下文（保持恢复后的状态一致），只是主增益为 0。
   */
  unlock(): void {
    this.unlocked = true;
    this.ensureContext();
    this.resumeContext();
  }

  setScene(scene: AudioSceneKey | null): void {
    if (scene === this.scene) {
      return;
    }
    this.scene = scene;
    if (!this.unlocked) {
      return;
    }
    this.ensureContext();
    this.stopAmbience();
    if (scene) {
      this.startAmbience(scene);
    }
  }

  /** 退出登录/会话清空/组件卸载：关闭上下文并释放全部节点，再次进入时重新按需创建。 */
  close(): void {
    this.dispose();
  }

  dispose(): void {
    this.stopAmbience();
    const context = this.context;
    this.context = null;
    this.master = null;
    this.noiseBuffer = null;
    this.unlocked = false;
    if (context) {
      try {
        void context.close();
      } catch {
        // 关闭失败不影响清理
      }
    }
  }

  /** 页面隐藏：暂停上下文；恢复可见时 resume（仍处于 unlocked 才恢复）。 */
  suspend(): void {
    if (!this.context || this.context.state !== 'running') {
      return;
    }
    try {
      void this.context.suspend();
    } catch {
      // 忽略
    }
  }

  resume(): void {
    if (!this.context || !this.unlocked || this.context.state !== 'suspended') {
      return;
    }
    this.resumeContext();
  }

  /** 切换静音并持久化；主增益即时跟进。 */
  setMuted(muted: boolean): void {
    this.updateSettings({ ...this.settings, muted });
  }

  setVolume(volume: number): void {
    const clamped = Math.min(1, Math.max(0, Number.isFinite(volume) ? volume : DEFAULT_VOLUME));
    this.updateSettings({ ...this.settings, volume: clamped });
  }

  playCue(cue: AudioCue): void {
    if (!this.unlocked || this.settings.muted || !this.context) {
      return;
    }
    const context = this.context;
    const now = context.currentTime;
    switch (cue) {
      case 'ui_click':
        this.tone(context, 'triangle', 880, 660, 0.05, 0.09, now);
        break;
      case 'interact_prompt':
        this.tone(context, 'sine', 660, 660, 0.07, 0.1, now);
        this.tone(context, 'sine', 990, 990, 0.07, 0.1, now + 0.08);
        break;
      case 'door':
        this.noiseBurst(context, 180, 1.2, 0.16, 0.16, now);
        this.tone(context, 'sine', 90, 55, 0.16, 0.22, now);
        break;
      case 'footstep':
        this.noiseBurst(context, 420, 1.4, 0.07, 0.1, now);
        break;
      case 'dialogue_advance':
        this.tone(context, 'sine', 520, 480, 0.06, 0.09, now);
        break;
      case 'fragment':
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
          this.tone(context, 'triangle', freq, freq, 0.07, 0.16, now + index * 0.09);
        });
        break;
    }
  }

  private updateSettings(next: GameSettings): void {
    this.settings = next;
    this.persistSettings(next);
    this.applyMasterGain();
  }

  private applyMasterGain(): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master) {
      return;
    }
    const target = this.settings.muted ? 0 : this.settings.volume;
    const now = context.currentTime;
    try {
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(target, now);
    } catch {
      master.gain.value = target;
    }
  }

  private ensureContext(): void {
    if (this.context) {
      return;
    }
    try {
      const context = this.createContext();
      this.context = context;
      const master = context.createGain();
      master.gain.value = this.settings.muted ? 0 : this.settings.volume;
      master.connect(context.destination);
      this.master = master;
      if (this.scene) {
        this.startAmbience(this.scene);
      }
    } catch {
      // Web Audio 不可用（或构造失败）时静默降级，不影响 3D 漫游
      this.context = null;
      this.master = null;
    }
  }

  private resumeContext(): void {
    const context = this.context;
    if (!context || context.state === 'running' || context.state === 'closed') {
      return;
    }
    try {
      const result = context.resume();
      if (result instanceof Promise) {
        void result.catch(() => {
          // 自动播放策略未满足时忽略，下次用户交互会再次尝试
        });
      }
    } catch {
      // 忽略
    }
  }

  private getAmbienceGain(): AudioGainLike | null {
    const context = this.context;
    const master = this.master;
    if (!context || !master) {
      return null;
    }
    const gain = context.createGain();
    gain.gain.value = 1;
    gain.connect(master);
    this.ambienceNodes.push(gain);
    return gain;
  }

  private startAmbience(scene: AudioSceneKey): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master) {
      return;
    }
    const recipe = SCENE_RECIPES[scene];
    const now = context.currentTime;
    const ambienceGain = this.getAmbienceGain();
    if (!ambienceGain) {
      return;
    }

    // 环境底噪（白噪声 → 低通滤波 → 增益，淡入）
    const noise = this.getNoiseBuffer();
    if (noise) {
      const source = context.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = recipe.noiseFilterHz;
      filter.Q.value = recipe.noiseQ;
      const gain = context.createGain();
      gain.gain.setValueAtTime(GAIN_FLOOR, now);
      gain.gain.linearRampToValueAtTime(recipe.noiseGain, now + 1.2);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(ambienceGain);
      source.start(now);
      this.ambienceNodes.push(source, filter, gain);
    }

    // BGM 占位：慢速和弦 pad
    for (const note of recipe.padNotes) {
      const osc = context.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = note;
      const gain = context.createGain();
      gain.gain.setValueAtTime(GAIN_FLOOR, now);
      gain.gain.linearRampToValueAtTime(recipe.padGain, now + 2);
      osc.connect(gain);
      gain.connect(ambienceGain);
      osc.start(now);
      this.ambienceNodes.push(osc, gain);
    }

    if (recipe.droneHz !== null) {
      const drone = context.createOscillator();
      drone.type = 'sawtooth';
      drone.frequency.value = recipe.droneHz;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = recipe.droneHz * 3;
      filter.Q.value = 0.5;
      const gain = context.createGain();
      gain.gain.setValueAtTime(GAIN_FLOOR, now);
      gain.gain.linearRampToValueAtTime(recipe.droneGain, now + 1.5);
      drone.connect(filter);
      filter.connect(gain);
      gain.connect(ambienceGain);
      drone.start(now);
      this.ambienceNodes.push(drone, filter, gain);
    }
  }

  private stopAmbience(): void {
    const nodes = this.ambienceNodes;
    this.ambienceNodes = [];
    for (const node of nodes) {
      try {
        const stoppable = node as unknown as { stop?: (time?: number) => void };
        stoppable.stop?.();
      } catch {
        // 已停止的节点忽略
      }
      try {
        node.disconnect();
      } catch {
        // 忽略
      }
    }
  }

  private getNoiseBuffer(): AudioBufferLike | null {
    const context = this.context;
    if (!context) {
      return null;
    }
    if (this.noiseBuffer) {
      return this.noiseBuffer;
    }
    try {
      const length = Math.max(1, Math.floor(context.sampleRate * 2));
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      // 简单确定性伪随机噪声（避免每次刷新听感差异过大）
      let seed = 123456789;
      for (let index = 0; index < length; index += 1) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        data[index] = (seed / 0x7fffffff) * 2 - 1;
      }
      this.noiseBuffer = buffer;
      return buffer;
    } catch {
      return null;
    }
  }

  private tone(
    context: AudioContextLike,
    type: OscillatorType,
    startHz: number,
    endHz: number,
    peakGain: number,
    duration: number,
    startAt: number,
  ): void {
    const master = this.master;
    if (!master) {
      return;
    }
    try {
      const osc = context.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(startHz, startAt);
      osc.frequency.exponentialRampToValueAtTime(Math.max(endHz, 1), startAt + duration);
      const gain = context.createGain();
      gain.gain.setValueAtTime(GAIN_FLOOR, startAt);
      gain.gain.linearRampToValueAtTime(peakGain, startAt + 0.008);
      gain.gain.exponentialRampToValueAtTime(GAIN_FLOOR, startAt + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(startAt);
      osc.stop(startAt + duration + 0.02);
    } catch {
      // 合成失败不影响主流程
    }
  }

  private noiseBurst(
    context: AudioContextLike,
    filterHz: number,
    q: number,
    peakGain: number,
    duration: number,
    startAt: number,
  ): void {
    const master = this.master;
    const noise = this.getNoiseBuffer();
    if (!master || !noise) {
      return;
    }
    try {
      const source = context.createBufferSource();
      source.buffer = noise;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterHz;
      filter.Q.value = q;
      const gain = context.createGain();
      gain.gain.setValueAtTime(GAIN_FLOOR, startAt);
      gain.gain.linearRampToValueAtTime(peakGain, startAt + 0.01);
      gain.gain.exponentialRampToValueAtTime(GAIN_FLOOR, startAt + duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start(startAt);
      source.stop(startAt + duration + 0.02);
    } catch {
      // 忽略
    }
  }
}

/** 全局单例：由 App/组件按需 unlock/setScene/dispose；测试可直接 new AudioManager。 */
export const audioManager = new AudioManager();
