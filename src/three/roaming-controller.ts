import * as THREE from 'three';
import { moveWithCollision } from './collision';
import {
  checkLayoutSupport,
  collectSolids,
  EYE_HEIGHT,
  PLAYER_RADIUS,
  collectPortals,
  type Portal,
  type SceneLayout,
  type Solid,
  type TriggerZone,
} from './layout';
import {
  applyLook,
  clampFrameDelta,
  computeMoveDelta,
  createMoveInput,
  resolveMoveSpeed,
  type MoveInput,
} from './movement';
import { findActivePortal } from './portal';
import { buildScene, type BuiltScene } from './scene';
import type { GlbModelLoader } from './glb-props';
import { findActiveZone } from './trigger';
import type { QualityTier, CameraMode } from '../store/settings';
import { qualityProfile, resolvePixelRatio, resolveVisualEntry } from './visual-registry';

export interface RendererLike {
  setSize(width: number, height: number, updateStyle?: boolean): void;
  setPixelRatio(ratio: number): void;
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  dispose(): void;
  /** Three.js 的 dispose() 不释放 WebGL context；支持时在 dispose 阶段显式释放。 */
  forceContextLoss?: () => void;
  /** 高画质阴影开关（真实 WebGLRenderer 具备；测试替身可省略）。 */
  shadowMap?: { enabled: boolean };
}

export type RendererFactory = (canvas: HTMLCanvasElement) => RendererLike;

export interface RoamingHandlers {
  /** 请求进行中（loading / pendingChoice）时暂停移动与触发检测。 */
  isPaused: () => boolean;
  /** 只读预览态：仍可移动，但禁用门户/触发区交互。默认允许交互。 */
  isInteractable?: () => boolean;
  onActiveZoneChange: (zone: TriggerZone | null) => void;
  onInteract: (triggerId: string) => void;
  /** 阶段六：门户提示与交互（可选，旧调用方不传时行为不变）。 */
  onActivePortalChange?: (portal: Portal | null) => void;
  onPortalInteract?: (portal: Portal) => void;
  /** 阶段六：玩家位置/朝向回调（供小地图使用；高频调用，调用方自行节流）。 */
  onPlayerUpdate?: (state: { x: number; z: number; yaw: number }) => void;
  onLockChange?: (locked: boolean) => void;
  onError?: (message: string) => void;
  /** 阶段六：V 键占位开关（视角状态唯一来源是 store，控制器只负责转发按键）。 */
  onCameraModeToggle?: () => void;
  /** 阶段六第 6 步：GLB 道具加载失败/降级提示（null 表示已无提示）。 */
  onVisualNotice?: (notice: string | null) => void;
  /** 阶段六：漫游层事件音效提示（门户/触发区提示、开门、脚步等，由音频管理器合成）。 */
  onAudioCue?: (cue: 'interact_prompt' | 'door' | 'footstep') => void;
}

export interface RoamingControllerOptions {
  canvas: HTMLCanvasElement;
  layout: SceneLayout;
  handlers: RoamingHandlers;
  createRenderer?: RendererFactory;
  requestFrame?: (callback: (time: number) => void) => number;
  cancelFrame?: (handle: number) => void;
  /** 阶段六：画质档位（默认 medium），控制像素比上限等渲染预算。 */
  quality?: QualityTier;
  /** 阶段六：初始视角模式（默认 first；third 暂未实现，仅保留状态位）。 */
  cameraMode?: CameraMode;
  /** 阶段六：视觉注册表条目（默认按 layout 解析；测试/后续 GLB 可注入）。 */
  visualEntry?: ReturnType<typeof resolveVisualEntry>;
  /** 阶段六第 6 步：测试/离线注入 GLB 道具加载器（默认按需动态导入 GLTFLoader）。 */
  loadGlb?: GlbModelLoader;
}

const INTERACT_KEY = 'KeyE';
const VIEW_KEY = 'KeyV';

function createWebGLRenderer(canvas: HTMLCanvasElement): RendererLike {
  return new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
}

function isEditableTarget(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  if (!target) {
    return false;
  }
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable) {
    return true;
  }
  return false;
}

function setMoveKey(input: MoveInput, code: string, pressed: boolean): boolean {
  switch (code) {
    case 'KeyW':
      input.forward = pressed;
      return true;
    case 'KeyS':
      input.backward = pressed;
      return true;
    case 'KeyA':
      input.left = pressed;
      return true;
    case 'KeyD':
      input.right = pressed;
      return true;
    default:
      return false;
  }
}

/**
 * 漫游层控制器：只负责第一人称相机、输入、碰撞与触发区检测；
 * 剧情推进一律通过回调交给 store，不在此做任何剧情判定。
 */
export class RoamingController {
  private readonly canvas: HTMLCanvasElement;
  private readonly doc: Document;
  private readonly view: Window & typeof globalThis;
  private readonly handlers: RoamingHandlers;
  private readonly builtScene: BuiltScene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: RendererLike;
  private readonly solids: readonly Solid[];
  private readonly zones: readonly TriggerZone[];
  private readonly portals: readonly Portal[];
  private readonly input: MoveInput = createMoveInput();
  private readonly requestFrame: (callback: (time: number) => void) => number;
  private readonly cancelFrame: (handle: number) => void;
  private readonly player: { x: number; y: number; z: number; yaw: number; pitch: number };
  private activeZone: TriggerZone | null = null;
  private activePortal: Portal | null = null;
  /** 左右 Shift 分别记录，松开一侧不会误清另一侧；锁定时才生效。 */
  private readonly shiftKeys = new Set<string>();
  private quality: QualityTier;
  private readonly visualEntry: ReturnType<typeof resolveVisualEntry>;
  private cameraMode: CameraMode;
  private wasInActiveTarget = false;
  private lastFootstepAt = 0;
  private locked = false;
  private disposed = false;
  private frameHandle: number | null = null;
  private lastTime: number | null = null;
  private resizeObserver: ResizeObserver | null = null;

  constructor(options: RoamingControllerOptions) {
    const unsupported = checkLayoutSupport(options.layout);
    if (unsupported) {
      throw new Error(unsupported);
    }
    const doc = options.canvas.ownerDocument;
    const view = doc.defaultView;
    if (!view) {
      throw new Error('缺少窗口上下文，无法初始化漫游层');
    }
    this.canvas = options.canvas;
    this.doc = doc;
    this.view = view;
    this.handlers = options.handlers;
    this.quality = options.quality ?? 'medium';
    this.cameraMode = options.cameraMode ?? 'first';
    this.visualEntry = options.visualEntry ?? resolveVisualEntry(options.layout);
    this.renderer = (options.createRenderer ?? createWebGLRenderer)(options.canvas);
    this.builtScene = buildScene(options.layout, this.quality, this.visualEntry, {
      ...(options.loadGlb ? { loadModel: options.loadGlb } : {}),
      onVisualStateChange: (state) => {
        this.handlers.onVisualNotice?.(state.visualNotice);
      },
    });
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 500);
    this.camera.rotation.order = 'YXZ';
    this.solids = collectSolids(options.layout);
    this.zones = options.layout.triggerZones;
    this.portals = collectPortals(options.layout);
    const spawn = options.layout.spawn;
    this.player = { x: spawn.x, y: spawn.y, z: spawn.z, yaw: spawn.yaw, pitch: 0 };
    this.requestFrame =
      options.requestFrame ?? ((callback) => view.requestAnimationFrame(callback));
    this.cancelFrame =
      options.cancelFrame ?? ((handle) => view.cancelAnimationFrame(handle));

    this.renderer.setPixelRatio(
      resolvePixelRatio(this.quality, view.devicePixelRatio || 1),
    );
    if (this.renderer.shadowMap) {
      this.renderer.shadowMap.enabled = qualityProfile(this.quality).shadows;
    }
    this.handleResize();
    this.syncCamera();

    this.canvas.addEventListener('click', this.handleCanvasClick);
    this.doc.addEventListener('pointerlockchange', this.handleLockChange);
    this.doc.addEventListener('pointerlockerror', this.handleLockError);
    this.doc.addEventListener('mousemove', this.handleMouseMove);
    this.doc.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.view.addEventListener('keydown', this.handleKeyDown);
    this.view.addEventListener('keyup', this.handleKeyUp);
    this.view.addEventListener('blur', this.handleBlur);
    this.view.addEventListener('resize', this.handleResize);
    if (typeof view.ResizeObserver === 'function') {
      this.resizeObserver = new view.ResizeObserver(() => {
        this.handleResize();
      });
      this.resizeObserver.observe(this.canvas);
    }

    this.emitPlayerUpdate();
    this.renderer.render(this.builtScene.scene, this.camera);
    this.scheduleFrame();
  }

  private emitPlayerUpdate(): void {
    this.handlers.onPlayerUpdate?.({
      x: this.player.x,
      z: this.player.z,
      yaw: this.player.yaw,
    });
  }

  getPlayerPosition(): { x: number; y: number; z: number } {
    return { x: this.player.x, y: this.player.y, z: this.player.z };
  }

  getLook(): { yaw: number; pitch: number } {
    return { yaw: this.player.yaw, pitch: this.player.pitch };
  }

  getActiveZone(): TriggerZone | null {
    return this.activeZone;
  }

  getActivePortal(): Portal | null {
    return this.activePortal;
  }

  isPointerLocked(): boolean {
    return this.locked;
  }

  /** 阶段六：当前视角模式（V 键预留接口；third 暂只记录状态，渲染仍为第一人称）。 */
  getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  /** 只同步状态位；提示文案与开关动作由 store / HUD 唯一状态源负责，避免双份定时器。 */
  setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  /**
   * 阶段六：运行时切换画质——只更新像素比、阴影开关与场景细节/雾，
   * 不重建 renderer/scene/controller，保留玩家位置、输入与相机状态。
   */
  setQuality(quality: QualityTier): void {
    if (this.disposed || quality === this.quality) {
      return;
    }
    this.quality = quality;
    const profile = qualityProfile(quality);
    this.renderer.setPixelRatio(
      resolvePixelRatio(quality, this.view.devicePixelRatio || 1),
    );
    if (this.renderer.shadowMap) {
      this.renderer.shadowMap.enabled = profile.shadows;
    }
    this.builtScene.setQuality?.(quality);
  }

  /** 阶段六：视觉注册表条目（当前为程序化 box 回退；后续 GLB 替换只改注册表）。 */
  getVisualEntry(): ReturnType<typeof resolveVisualEntry> {
    return this.visualEntry;
  }

  /** 释放指针锁定（打开全屏地图等需要鼠标操作的 UI 时调用）；未锁定或无 API 时安全无操作。 */
  releasePointerLock(): void {
    if (this.doc.pointerLockElement === this.canvas && typeof this.doc.exitPointerLock === 'function') {
      this.doc.exitPointerLock();
    }
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    if (this.frameHandle !== null) {
      this.cancelFrame(this.frameHandle);
      this.frameHandle = null;
    }
    this.canvas.removeEventListener('click', this.handleCanvasClick);
    this.doc.removeEventListener('pointerlockchange', this.handleLockChange);
    this.doc.removeEventListener('pointerlockerror', this.handleLockError);
    this.doc.removeEventListener('mousemove', this.handleMouseMove);
    this.doc.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.view.removeEventListener('keydown', this.handleKeyDown);
    this.view.removeEventListener('keyup', this.handleKeyUp);
    this.view.removeEventListener('blur', this.handleBlur);
    this.view.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.releasePointerLock();
    this.locked = false;
    this.clearInput();
    this.builtScene.dispose();
    this.renderer.forceContextLoss?.();
    this.renderer.dispose();
  }

  private readonly handleFrame = (time: number): void => {
    this.frameHandle = null;
    if (this.disposed) {
      return;
    }
    const deltaSeconds =
      this.lastTime === null ? 0 : clampFrameDelta((time - this.lastTime) / 1000);
    this.lastTime = time;
    let moved = false;
    if (this.locked && !this.handlers.isPaused()) {
      const delta = computeMoveDelta(
        this.input,
        this.player.yaw,
        deltaSeconds,
        resolveMoveSpeed(this.locked && this.shiftKeys.size > 0),
      );
      if (delta.dx !== 0 || delta.dz !== 0) {
        const beforeX = this.player.x;
        const beforeZ = this.player.z;
        const next = moveWithCollision(
          { x: this.player.x, z: this.player.z },
          delta,
          this.solids,
          this.player.y,
          PLAYER_RADIUS,
        );
        this.player.x = next.x;
        this.player.z = next.z;
        moved = Math.abs(next.x - beforeX) > 0.0001 || Math.abs(next.z - beforeZ) > 0.0001;
      }
    }
    this.updateActiveZone();
    this.updateActivePortal();
    this.updateAudioCues(moved);
    this.syncCamera();
    this.emitPlayerUpdate();
    this.renderer.render(this.builtScene.scene, this.camera);
    this.scheduleFrame();
  };

  private scheduleFrame(): void {
    if (this.disposed || this.frameHandle !== null) {
      return;
    }
    this.frameHandle = this.requestFrame(this.handleFrame);
  }

  private syncCamera(): void {
    // 视角模式与相机位置解耦：third 预留位后续只替换此处，触发判定/移动/碰撞不受影响
    this.camera.position.set(this.player.x, this.player.y + EYE_HEIGHT, this.player.z);
    this.camera.rotation.set(this.player.pitch, this.player.yaw, 0);
  }

  private updateAudioCues(moved: boolean): void {
    const inActiveTarget = Boolean(this.activePortal || this.activeZone);
    // 暂停（地图打开/请求中）或只读预览态不播交互提示与脚步，避免误导或叠加音效
    if (this.handlers.isPaused() || !this.isInteractable()) {
      this.wasInActiveTarget = inActiveTarget;
      return;
    }
    if (inActiveTarget && !this.wasInActiveTarget) {
      this.handlers.onAudioCue?.('interact_prompt');
    }
    this.wasInActiveTarget = inActiveTarget;
    if (moved && typeof performance !== 'undefined') {
      const now = performance.now();
      if (now - this.lastFootstepAt >= 420) {
        this.lastFootstepAt = now;
        this.handlers.onAudioCue?.('footstep');
      }
    }
  }

  private isInteractable(): boolean {
    return this.handlers.isInteractable?.() !== false;
  }

  private updateActiveZone(): void {
    const zone = findActiveZone(this.zones, this.player);
    if ((zone?.id ?? null) === (this.activeZone?.id ?? null)) {
      return;
    }
    this.activeZone = zone;
    // 只读预览态不回调、不显示交互提示；避免“可交互”误导
    if (this.isInteractable()) {
      this.handlers.onActiveZoneChange(zone);
    }
    this.syncHighlight();
  }

  private updateActivePortal(): void {
    const portal = findActivePortal(this.portals, this.player);
    if ((portal?.id ?? null) === (this.activePortal?.id ?? null)) {
      return;
    }
    this.activePortal = portal;
    if (this.isInteractable()) {
      this.handlers.onActivePortalChange?.(portal);
    }
    this.syncHighlight();
  }

  /** 交互高亮：门户优先于触发区，与 E 交互排序一致；预览态始终不亮高亮。 */
  private syncHighlight(): void {
    if (!this.isInteractable()) {
      this.builtScene.setHighlight?.(null);
      return;
    }
    if (this.activePortal) {
      this.builtScene.setHighlight?.({ kind: 'portal', id: this.activePortal.id });
    } else if (this.activeZone) {
      this.builtScene.setHighlight?.({ kind: 'zone', id: this.activeZone.id });
    } else {
      this.builtScene.setHighlight?.(null);
    }
  }

  private clearInput(): void {
    this.input.forward = false;
    this.input.backward = false;
    this.input.left = false;
    this.input.right = false;
    this.shiftKeys.clear();
  }

  private tryInteract(): boolean {
    if (this.disposed || !this.locked || this.handlers.isPaused()) {
      return false;
    }
    if (!this.isInteractable()) {
      return false;
    }
    // 阶段六：门户优先于触发区（两者重叠时由控制器排序，见方案 2.1）
    const portal = this.activePortal;
    if (portal) {
      this.handlers.onPortalInteract?.(portal);
      return true;
    }
    const zone = this.activeZone;
    if (!zone) {
      return false;
    }
    this.handlers.onInteract(zone.id);
    return true;
  }

  private requestPointerLock(): void {
    const canvas = this.canvas;
    if (typeof canvas.requestPointerLock !== 'function') {
      this.handlers.onError?.('当前浏览器不支持鼠标锁定，无法漫游');
      return;
    }
    try {
      const result: unknown = canvas.requestPointerLock();
      if (result instanceof Promise) {
        void result.catch(() => {
          this.handlers.onError?.('鼠标锁定失败，请再次点击画面');
        });
      }
    } catch {
      this.handlers.onError?.('鼠标锁定失败，请再次点击画面');
    }
  }

  private readonly handleCanvasClick = (): void => {
    if (this.disposed) {
      return;
    }
    if (this.locked) {
      this.tryInteract();
      return;
    }
    // 暂停态（全屏地图打开 / 请求进行中）禁止重新锁定，避免地图下方误锁
    if (this.handlers.isPaused()) {
      return;
    }
    this.requestPointerLock();
  };

  private readonly handleLockChange = (): void => {
    if (this.disposed) {
      return;
    }
    const locked = this.doc.pointerLockElement === this.canvas;
    if (locked === this.locked) {
      return;
    }
    this.locked = locked;
    // 无论锁定还是解锁都清空输入，防止松开 Shift 的 keyup 丢在切换期间残留冲刺
    this.clearInput();
    this.handlers.onLockChange?.(locked);
  };

  private readonly handleLockError = (): void => {
    if (this.disposed) {
      return;
    }
    this.handlers.onError?.('鼠标锁定失败，请再次点击画面');
  };

  private readonly handleMouseMove = (event: MouseEvent): void => {
    if (this.disposed || !this.locked) {
      return;
    }
    const next = applyLook(
      this.player.yaw,
      this.player.pitch,
      event.movementX,
      event.movementY,
    );
    this.player.yaw = next.yaw;
    this.player.pitch = next.pitch;
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.disposed || isEditableTarget(event)) {
      return;
    }
    if (event.code === INTERACT_KEY) {
      if (!event.repeat && this.tryInteract()) {
        event.preventDefault();
      }
      return;
    }
    if (event.code === VIEW_KEY) {
      // 阶段六 V 键预留：只触发 store 的动作（单一状态源），预览态/地图打开/请求中不响应
      if (event.repeat || this.handlers.isPaused() || !this.isInteractable()) {
        return;
      }
      this.handlers.onCameraModeToggle?.();
      return;
    }
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      this.shiftKeys.add(event.code);
      return;
    }
    if (setMoveKey(this.input, event.code, true) && this.locked) {
      event.preventDefault();
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    if (this.disposed || isEditableTarget(event)) {
      return;
    }
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      this.shiftKeys.delete(event.code);
      return;
    }
    if (setMoveKey(this.input, event.code, false) && this.locked) {
      event.preventDefault();
    }
  };

  private readonly handleBlur = (): void => {
    this.clearInput();
  };

  private readonly handleVisibilityChange = (): void => {
    if (this.doc.hidden) {
      this.clearInput();
      this.lastTime = null;
    }
  };

  private readonly handleResize = (): void => {
    if (this.disposed) {
      return;
    }
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width <= 0 || height <= 0) {
      return;
    }
    this.renderer.setPixelRatio(
      resolvePixelRatio(this.quality, this.view.devicePixelRatio || 1),
    );
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  };
}
