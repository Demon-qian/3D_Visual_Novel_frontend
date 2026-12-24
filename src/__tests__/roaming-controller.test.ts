import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import {
  PLAYER_RADIUS,
  type Portal,
  type SceneLayout,
  type TriggerZone,
} from '../three/layout';
import {
  RoamingController,
  type RendererLike,
  type RoamingControllerOptions,
  type RoamingHandlers,
} from '../three/roaming-controller';
import { makeLayout } from './layout-fixture';

interface FrameDriver {
  requestFrame: (callback: (time: number) => void) => number;
  cancelFrame: (handle: number) => void;
  run: (time: number) => void;
  cancelled: number[];
  pending: () => boolean;
}

function createFrameDriver(): FrameDriver {
  let callback: ((time: number) => void) | null = null;
  let handle = 0;
  const cancelled: number[] = [];
  return {
    requestFrame: (next) => {
      callback = next;
      handle += 1;
      return handle;
    },
    cancelFrame: (cancelledHandle) => {
      cancelled.push(cancelledHandle);
      callback = null;
    },
    run: (time) => {
      const current = callback;
      callback = null;
      current?.(time);
    },
    cancelled,
    pending: () => callback !== null,
  };
}

function createCanvas(width = 640, height = 360): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  Object.defineProperty(canvas, 'clientWidth', { value: width, configurable: true });
  Object.defineProperty(canvas, 'clientHeight', { value: height, configurable: true });
  document.body.appendChild(canvas);
  return canvas;
}

function setPointerLockElement(element: Element | null): void {
  Object.defineProperty(document, 'pointerLockElement', {
    value: element,
    configurable: true,
  });
  document.dispatchEvent(new Event('pointerlockchange'));
}

function pressKey(type: 'keydown' | 'keyup', code: string): void {
  window.dispatchEvent(new KeyboardEvent(type, { code }));
}

function mouseMove(movementX: number, movementY: number): void {
  const event = new MouseEvent('mousemove');
  Object.defineProperty(event, 'movementX', { value: movementX });
  Object.defineProperty(event, 'movementY', { value: movementY });
  document.dispatchEvent(event);
}

const controllers: RoamingController[] = [];

interface Harness {
  canvas: HTMLCanvasElement;
  frames: FrameDriver;
  renderer: {
    setSize: Mock<RendererLike['setSize']>;
    setPixelRatio: Mock<RendererLike['setPixelRatio']>;
    render: Mock<RendererLike['render']>;
    dispose: Mock<RendererLike['dispose']>;
    forceContextLoss: Mock<NonNullable<RendererLike['forceContextLoss']>>;
  };
  handlers: RoamingHandlers;
  onActiveZoneChange: Mock<(zone: TriggerZone | null) => void>;
  onInteract: Mock<(triggerId: string) => void>;
  onActivePortalChange: Mock<(portal: Portal | null) => void>;
  onPortalInteract: Mock<(portal: Portal) => void>;
  onLockChange: Mock<(locked: boolean) => void>;
  onError: Mock<(message: string) => void>;
  controller: RoamingController;
  setPaused: (value: boolean) => void;
}

function createHarness(layout: SceneLayout = makeLayout()): Harness {
  const canvas = createCanvas();
  const frames = createFrameDriver();
  const renderer = {
    setSize: vi.fn<RendererLike['setSize']>(),
    setPixelRatio: vi.fn<RendererLike['setPixelRatio']>(),
    render: vi.fn<RendererLike['render']>(),
    dispose: vi.fn<RendererLike['dispose']>(),
    forceContextLoss: vi.fn<NonNullable<RendererLike['forceContextLoss']>>(),
  };
  let paused = false;
  const onActiveZoneChange = vi.fn<(zone: TriggerZone | null) => void>();
  const onInteract = vi.fn<(triggerId: string) => void>();
  const onActivePortalChange = vi.fn<(portal: Portal | null) => void>();
  const onPortalInteract = vi.fn<(portal: Portal) => void>();
  const onLockChange = vi.fn<(locked: boolean) => void>();
  const onError = vi.fn<(message: string) => void>();
  const handlers: RoamingHandlers = {
    isPaused: () => paused,
    onActiveZoneChange,
    onInteract,
    onActivePortalChange,
    onPortalInteract,
    onLockChange,
    onError,
  };
  const options: RoamingControllerOptions = {
    canvas,
    layout,
    handlers,
    createRenderer: () => renderer,
    requestFrame: frames.requestFrame,
    cancelFrame: frames.cancelFrame,
  };
  const controller = new RoamingController(options);
  controllers.push(controller);
  return {
    canvas,
    frames,
    renderer,
    handlers,
    onActiveZoneChange,
    onInteract,
    onActivePortalChange,
    onPortalInteract,
    onLockChange,
    onError,
    controller,
    setPaused: (value) => {
      paused = value;
    },
  };
}

afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.dispose();
  }
  document.body.replaceChildren();
  Reflect.deleteProperty(document, 'pointerLockElement');
  Reflect.deleteProperty(document, 'exitPointerLock');
  Reflect.deleteProperty(document, 'hidden');
  vi.restoreAllMocks();
});

describe('roaming controller stage six camera and quality', () => {
  function createStageSixHarness(
    options: {
      quality?: 'high' | 'medium' | 'low';
      cameraMode?: 'first' | 'third';
      paused?: boolean;
      interactable?: boolean;
    } = {},
  ) {
    const canvas = createCanvas();
    const frames = createFrameDriver();
    const renderer = {
      setSize: vi.fn<RendererLike['setSize']>(),
      setPixelRatio: vi.fn<RendererLike['setPixelRatio']>(),
      render: vi.fn<RendererLike['render']>(),
      dispose: vi.fn<RendererLike['dispose']>(),
      forceContextLoss: vi.fn<NonNullable<RendererLike['forceContextLoss']>>(),
      shadowMap: { enabled: false },
    };
    let paused = options.paused ?? false;
    let interactable = options.interactable ?? true;
    const onCameraModeToggle = vi.fn();
    const onAudioCue = vi.fn();
    const onPortalInteract = vi.fn();
    const onInteract = vi.fn();
    const controller = new RoamingController({
      canvas,
      layout: makeLayout(),
      handlers: {
        isPaused: () => paused,
        isInteractable: () => interactable,
        onActiveZoneChange: vi.fn(),
        onInteract,
        onPortalInteract,
        onCameraModeToggle,
        onAudioCue,
      },
      createRenderer: () => renderer,
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
      ...(options.quality ? { quality: options.quality } : {}),
      ...(options.cameraMode ? { cameraMode: options.cameraMode } : {}),
    });
    controllers.push(controller);
    return {
      canvas,
      frames,
      renderer,
      controller,
      onCameraModeToggle,
      onAudioCue,
      onInteract,
      onPortalInteract,
      setPaused: (value: boolean) => {
        paused = value;
      },
      setInteractable: (value: boolean) => {
        interactable = value;
      },
    };
  }

  afterEach(() => {
    Reflect.deleteProperty(document, 'pointerLockElement');
    Reflect.deleteProperty(document, 'exitPointerLock');
  });

  it('forwards V key to the store toggle handler without keeping a second camera state source', () => {
    const { controller, onCameraModeToggle, setPaused, setInteractable } =
      createStageSixHarness();
    expect(controller.getCameraMode()).toBe('first');

    pressKey('keydown', 'KeyV');
    expect(onCameraModeToggle).toHaveBeenCalledTimes(1);
    // 控制器不自作主张改状态/发提示，唯一状态源是 store（由调用方切换后回写）
    expect(controller.getCameraMode()).toBe('first');

    // 长按 repeat 不重复触发
    const repeat = new KeyboardEvent('keydown', { code: 'KeyV', repeat: true });
    window.dispatchEvent(repeat);
    expect(onCameraModeToggle).toHaveBeenCalledTimes(1);

    // 暂停（地图打开/请求中）或预览态不响应 V 键
    setPaused(true);
    pressKey('keydown', 'KeyV');
    expect(onCameraModeToggle).toHaveBeenCalledTimes(1);
    setPaused(false);
    setInteractable(false);
    pressKey('keydown', 'KeyV');
    expect(onCameraModeToggle).toHaveBeenCalledTimes(1);

    // setCameraMode 只同步状态位，不弹提示
    controller.setCameraMode('third');
    expect(controller.getCameraMode()).toBe('third');
    controller.setCameraMode('first');
    expect(controller.getCameraMode()).toBe('first');
    expect(onCameraModeToggle).toHaveBeenCalledTimes(1);
  });

  it('keeps movement, trigger detection and E interaction independent of camera mode option', () => {
    const third = createStageSixHarness({ cameraMode: 'third' });
    setPointerLockElement(third.canvas);
    pressKey('keydown', 'KeyW');
    third.frames.run(1000);
    third.frames.run(1100);
    expect(third.controller.getPlayerPosition().z).toBeCloseTo(-0.4, 5);

    pressKey('keydown', 'KeyE');
    expect(third.onInteract).toHaveBeenCalledWith('zone_test');
  });

  it('applies the quality tier pixel ratio cap and shadow switch', () => {
    const low = createStageSixHarness({ quality: 'low' });
    expect(low.renderer.setPixelRatio).toHaveBeenLastCalledWith(1);
    expect(low.renderer.shadowMap.enabled).toBe(false);

    const high = createStageSixHarness({ quality: 'high' });
    expect(high.renderer.setPixelRatio).toHaveBeenLastCalledWith(
      Math.min(Math.max(window.devicePixelRatio || 1, 1), 2),
    );
    expect(high.renderer.shadowMap.enabled).toBe(true);

    const medium = createStageSixHarness({ quality: 'medium' });
    expect(medium.renderer.setPixelRatio).toHaveBeenLastCalledWith(
      Math.min(Math.max(window.devicePixelRatio || 1, 1), 1.5),
    );
    expect(medium.renderer.shadowMap.enabled).toBe(false);
  });

  it('switches quality in place without disposing renderer or resetting player state', () => {
    const { canvas, frames, renderer, controller } = createStageSixHarness({
      quality: 'high',
    });
    setPointerLockElement(canvas);
    pressKey('keydown', 'KeyW');
    frames.run(1000);
    frames.run(1100);
    const movedZ = controller.getPlayerPosition().z;
    expect(movedZ).toBeCloseTo(-0.4, 5);
    renderer.setPixelRatio.mockClear();

    controller.setQuality('low');
    expect(renderer.dispose).not.toHaveBeenCalled();
    expect(renderer.forceContextLoss).not.toHaveBeenCalled();
    expect(renderer.setPixelRatio).toHaveBeenCalledWith(1);
    expect(renderer.shadowMap.enabled).toBe(false);
    // 玩家位置与输入状态保持不变（不重建控制器/canvas）
    expect(controller.getPlayerPosition().z).toBeCloseTo(movedZ, 5);
    expect(document.body.contains(canvas)).toBe(true);

    frames.run(1200);
    expect(controller.getPlayerPosition().z).toBeLessThan(movedZ);

    controller.setQuality('medium');
    expect(renderer.setPixelRatio).toHaveBeenLastCalledWith(
      Math.min(Math.max(window.devicePixelRatio || 1, 1), 1.5),
    );
    expect(renderer.dispose).not.toHaveBeenCalled();
  });

  it('updates pixel ratio again on window resize according to current quality', () => {
    const { renderer, controller } = createStageSixHarness({ quality: 'high' });
    controller.setQuality('low');
    renderer.setPixelRatio.mockClear();
    window.dispatchEvent(new Event('resize'));
    expect(renderer.setPixelRatio).toHaveBeenCalledWith(1);
  });

  it('resolves the visual registry entry for the layout', () => {
    const { controller } = createStageSixHarness();
    const entry = controller.getVisualEntry();
    expect(entry.locationId).toBe('loc_test');
    expect(entry.assetKey).toBeNull();
  });

  it('gates audio cues while paused or previewing', () => {
    const paused = createStageSixHarness({ paused: true });
    paused.frames.run(1000);
    expect(paused.onAudioCue).not.toHaveBeenCalled();

    const preview = createStageSixHarness({ interactable: false });
    preview.frames.run(1000);
    expect(preview.onAudioCue).not.toHaveBeenCalled();

    const normal = createStageSixHarness();
    normal.frames.run(1000);
    expect(normal.onAudioCue).toHaveBeenCalledWith('interact_prompt');
  });

  it('emits audio cues for entering a portal and for movement footsteps', () => {
    const layout = makeLayout({
      portals: [
        {
          id: 'portal_test_exit',
          bounds: { minX: 2, minY: 0, minZ: 2, maxX: 4, maxY: 2, maxZ: 4 },
          prompt: '离开测试地点',
          targetLocationId: 'loc_campus',
        },
      ],
    });
    const canvas = createCanvas();
    const frames = createFrameDriver();
    const onAudioCue = vi.fn();
    const onPortalInteract = vi.fn();
    const controller = new RoamingController({
      canvas,
      layout,
      handlers: {
        isPaused: () => false,
        onActiveZoneChange: vi.fn(),
        onInteract: vi.fn(),
        onPortalInteract,
        onAudioCue,
      },
      createRenderer: () => ({
        setSize: vi.fn(),
        setPixelRatio: vi.fn(),
        render: vi.fn(),
        dispose: vi.fn(),
      }),
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });
    controllers.push(controller);
    // spawn 在 zone_test 内：第一帧进入交互目标触发提示音
    frames.run(1000);
    expect(onAudioCue).toHaveBeenCalledWith('interact_prompt');

    setPointerLockElement(canvas);
    pressKey('keydown', 'KeyW');
    frames.run(1100);
    frames.run(1200);
    frames.run(1300);
    expect(onAudioCue).toHaveBeenCalledWith('footstep');
  });

  it('disposes scene resources through controller.dispose', () => {
    const { controller, renderer, frames } = createStageSixHarness({ quality: 'low' });
    controller.dispose();
    expect(renderer.forceContextLoss).toHaveBeenCalledTimes(1);
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
    expect(frames.pending()).toBe(false);
  });
});

describe('roaming controller stage six map pause', () => {
  it('blocks movement, E interaction and canvas re-lock while paused (map open)', () => {
    const { canvas, frames, controller, onInteract, setPaused } = createHarness();
    const requestPointerLock = vi.fn(() => Promise.resolve());
    canvas.requestPointerLock = requestPointerLock;
    setPointerLockElement(canvas);
    frames.run(1000);
    setPaused(true);

    pressKey('keydown', 'KeyW');
    frames.run(1100);
    frames.run(1200);
    expect(controller.getPlayerPosition().z).toBeCloseTo(0, 6);

    pressKey('keydown', 'KeyE');
    expect(onInteract).not.toHaveBeenCalled();

    // 全屏地图打开时（暂停）点击画布不应重新锁定视角
    setPointerLockElement(null);
    canvas.dispatchEvent(new MouseEvent('click'));
    expect(requestPointerLock).not.toHaveBeenCalled();
  });

  it('releases pointer lock only when currently locked to the canvas', () => {
    const { canvas, controller } = createHarness();
    const exitPointerLock = vi.fn();
    Object.defineProperty(document, 'exitPointerLock', {
      value: exitPointerLock,
      configurable: true,
    });

    controller.releasePointerLock();
    expect(exitPointerLock).not.toHaveBeenCalled();

    setPointerLockElement(canvas);
    controller.releasePointerLock();
    expect(exitPointerLock).toHaveBeenCalledTimes(1);
  });

  it('clears residual sprint state when locking and ignores keys from form fields', () => {
    const { canvas, frames, controller } = createHarness();
    // 未锁定时按 Shift 不应残留：锁定后清空输入，走动仍为普通速度
    pressKey('keydown', 'ShiftLeft');
    setPointerLockElement(canvas);
    pressKey('keydown', 'KeyW');
    frames.run(1000);
    frames.run(1100);
    expect(controller.getPlayerPosition().z).toBeCloseTo(-0.4, 5);

    pressKey('keyup', 'KeyW');
    frames.run(1200);
    frames.run(1300);
    expect(controller.getPlayerPosition().z).toBeCloseTo(-0.4, 5);

    // 左右 Shift 各自记录：按住两侧再松开一侧时仍保持冲刺
    pressKey('keydown', 'ShiftLeft');
    pressKey('keydown', 'ShiftRight');
    pressKey('keyup', 'ShiftLeft');
    pressKey('keydown', 'KeyW');
    const before = controller.getPlayerPosition().z;
    frames.run(1400);
    const after = controller.getPlayerPosition().z;
    expect(before - after).toBeCloseTo(0.72, 5);
    pressKey('keyup', 'KeyW');
    pressKey('keyup', 'ShiftRight');
  });

  it('ignores movement and sprint keys dispatched from form fields', () => {
    const { canvas, frames, controller } = createHarness();
    setPointerLockElement(canvas);
    const input = document.createElement('input');
    document.body.appendChild(input);

    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
    frames.run(1000);
    frames.run(1100);

    expect(controller.getPlayerPosition().z).toBeCloseTo(0, 6);

    // 正常窗口按键仍然生效
    pressKey('keydown', 'KeyW');
    frames.run(1200);
    frames.run(1300);
    expect(controller.getPlayerPosition().z).toBeCloseTo(-0.8, 5);
  });
});

describe('roaming controller lifecycle', () => {
  it('renders once, keeps requesting frames and releases everything on dispose', () => {
    const { frames, renderer, controller } = createHarness();

    expect(renderer.setPixelRatio).toHaveBeenCalled();
    expect(renderer.render).toHaveBeenCalledTimes(1);
    expect(frames.pending()).toBe(true);

    frames.run(1000);
    expect(renderer.render).toHaveBeenCalledTimes(2);

    controller.dispose();

    expect(frames.cancelled).toHaveLength(1);
    expect(frames.pending()).toBe(false);
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
    expect(renderer.forceContextLoss).toHaveBeenCalledTimes(1);
    const loseOrder = renderer.forceContextLoss.mock.invocationCallOrder.at(0) ?? 0;
    const disposeOrder = renderer.dispose.mock.invocationCallOrder.at(0) ?? 0;
    expect(loseOrder).toBeGreaterThan(0);
    expect(loseOrder).toBeLessThan(disposeOrder);

    const renderCount = renderer.render.mock.calls.length;
    frames.run(1100);
    expect(renderer.render).toHaveBeenCalledTimes(renderCount);
  });

  it('throws for an unsupported layout schema', () => {
    const canvas = createCanvas();

    expect(
      () =>
        new RoamingController({
          canvas,
          layout: makeLayout({ schemaVersion: 2 }),
          handlers: {
            isPaused: () => false,
            onActiveZoneChange: vi.fn(),
            onInteract: vi.fn(),
          },
          createRenderer: () => ({
            setSize: vi.fn(),
            setPixelRatio: vi.fn(),
            render: vi.fn(),
            dispose: vi.fn(),
          }),
          requestFrame: () => 1,
          cancelFrame: () => undefined,
        }),
    ).toThrow(/schemaVersion/);
  });

  it('updates the renderer size on window resize', () => {
    const { renderer } = createHarness();
    renderer.setSize.mockClear();

    window.dispatchEvent(new Event('resize'));

    expect(renderer.setSize).toHaveBeenCalledWith(640, 360, false);
  });

  it('exits pointer lock and stops listening after dispose', () => {
    const { canvas, controller, onInteract } = createHarness();
    const exitPointerLock = vi.fn();
    Object.defineProperty(document, 'exitPointerLock', {
      value: exitPointerLock,
      configurable: true,
    });
    const requestPointerLock = vi.fn(() => Promise.resolve());
    canvas.requestPointerLock = requestPointerLock;
    setPointerLockElement(canvas);
    controller.dispose();

    expect(exitPointerLock).toHaveBeenCalledTimes(1);

    pressKey('keydown', 'KeyE');
    canvas.dispatchEvent(new MouseEvent('click'));

    expect(onInteract).not.toHaveBeenCalled();
    expect(requestPointerLock).not.toHaveBeenCalled();
  });
});

describe('roaming controller movement', () => {
  it('does not move without pointer lock', () => {
    const { frames, controller } = createHarness();

    pressKey('keydown', 'KeyW');
    frames.run(1000);
    frames.run(1100);

    expect(controller.getPlayerPosition().z).toBeCloseTo(0, 6);
  });

  it('moves forward on the second frame once locked', () => {
    const { canvas, frames, controller } = createHarness();
    setPointerLockElement(canvas);

    pressKey('keydown', 'KeyW');
    frames.run(1000);
    expect(controller.getPlayerPosition().z).toBeCloseTo(0, 6);
    frames.run(1100);

    expect(controller.getPlayerPosition().z).toBeCloseTo(-0.4, 5);
  });

  it('clamps long frames instead of teleporting', () => {
    const { canvas, frames, controller } = createHarness();
    setPointerLockElement(canvas);

    pressKey('keydown', 'KeyW');
    frames.run(1000);
    frames.run(1100);
    frames.run(1_000_000);

    expect(controller.getPlayerPosition().z).toBeCloseTo(-0.8, 5);
  });

  it('stops at colliders', () => {
    const layout = makeLayout({
      geometry: {
        buildings: [],
        colliders: [
          {
            id: 'wall',
            type: 'box',
            bounds: { minX: -5, maxX: 5, minY: 0, maxY: 3, minZ: -2, maxZ: -1 },
          },
        ],
      },
    });
    const { canvas, frames, controller } = createHarness(layout);
    setPointerLockElement(canvas);

    pressKey('keydown', 'KeyW');
    frames.run(1000);
    frames.run(1100);
    frames.run(1200);
    frames.run(1300);

    expect(controller.getPlayerPosition().z).toBeCloseTo(-1 + PLAYER_RADIUS, 5);
  });

  it('freezes movement while a request is in flight', () => {
    const { canvas, frames, controller, setPaused } = createHarness();
    setPointerLockElement(canvas);
    setPaused(true);

    pressKey('keydown', 'KeyW');
    frames.run(1000);
    frames.run(1100);

    expect(controller.getPlayerPosition().z).toBeCloseTo(0, 6);
  });

  it('clears pressed keys on blur and on unlock', () => {
    const { canvas, frames, controller, onLockChange } = createHarness();
    setPointerLockElement(canvas);
    pressKey('keydown', 'KeyW');
    window.dispatchEvent(new Event('blur'));
    frames.run(1000);
    frames.run(1100);
    expect(controller.getPlayerPosition().z).toBeCloseTo(0, 6);

    pressKey('keydown', 'KeyW');
    setPointerLockElement(null);
    expect(onLockChange).toHaveBeenLastCalledWith(false);
    frames.run(1200);
    frames.run(1300);
    expect(controller.getPlayerPosition().z).toBeCloseTo(0, 6);
  });

  it('clears pressed keys and resets frame timing when the page becomes hidden', () => {
    const { canvas, frames, controller } = createHarness();
    setPointerLockElement(canvas);

    pressKey('keydown', 'KeyW');
    frames.run(1000);
    frames.run(1100);
    expect(controller.getPlayerPosition().z).toBeCloseTo(-0.4, 5);

    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    frames.run(1200);
    frames.run(1300);
    expect(controller.getPlayerPosition().z).toBeCloseTo(-0.4, 5);

    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    pressKey('keydown', 'KeyW');
    frames.run(1_000_000);
    expect(controller.getPlayerPosition().z).toBeCloseTo(-0.4, 5);
    frames.run(1_000_100);
    expect(controller.getPlayerPosition().z).toBeCloseTo(-0.8, 5);
  });

  it('turns the camera with the mouse only while locked', () => {
    const { canvas, controller } = createHarness();

    mouseMove(100, 0);
    expect(controller.getLook().yaw).toBeCloseTo(0, 6);

    setPointerLockElement(canvas);
    mouseMove(100, 0);

    expect(controller.getLook().yaw).toBeLessThan(0);
  });
});

describe('roaming controller triggers', () => {
  it('reports the active zone and clears it after leaving', () => {
    const { canvas, frames, controller, onActiveZoneChange } = createHarness();

    frames.run(1000);
    expect(onActiveZoneChange).toHaveBeenCalledTimes(1);
    expect(onActiveZoneChange.mock.calls[0]?.[0]?.id).toBe('zone_test');
    expect(controller.getActiveZone()?.id).toBe('zone_test');

    setPointerLockElement(canvas);
    pressKey('keydown', 'KeyS');
    frames.run(1100);
    frames.run(1200);
    frames.run(1300);

    expect(controller.getActiveZone()).toBeNull();
    expect(onActiveZoneChange).toHaveBeenLastCalledWith(null);
  });

  it('interacts on E while locked inside a zone', () => {
    const { canvas, frames, onInteract } = createHarness();
    setPointerLockElement(canvas);
    frames.run(1000);

    pressKey('keydown', 'KeyE');

    expect(onInteract).toHaveBeenCalledWith('zone_test');
  });

  it('ignores E when unlocked, outside a zone or paused', () => {
    const unlocked = createHarness();
    unlocked.frames.run(1000);
    pressKey('keydown', 'KeyE');
    expect(unlocked.onInteract).not.toHaveBeenCalled();

    const outside = createHarness(
      makeLayout({
        triggerZones: [
          {
            id: 'zone_far',
            bounds: { minX: 20, minY: 0, minZ: 20, maxX: 22, maxY: 2, maxZ: 22 },
            prompt: '远处',
            entryNodeId: 'node_entry',
            completedNodeId: 'node_done',
          },
        ],
      }),
    );
    setPointerLockElement(outside.canvas);
    outside.frames.run(1000);
    pressKey('keydown', 'KeyE');
    expect(outside.onInteract).not.toHaveBeenCalled();

    const paused = createHarness();
    setPointerLockElement(paused.canvas);
    paused.setPaused(true);
    paused.frames.run(1000);
    pressKey('keydown', 'KeyE');
    expect(paused.onInteract).not.toHaveBeenCalled();
  });

  it('requests pointer lock on click and interacts on click while locked', () => {
    const { canvas, frames, onInteract } = createHarness();
    const requestPointerLock = vi.fn(() => Promise.resolve());
    canvas.requestPointerLock = requestPointerLock;

    canvas.dispatchEvent(new MouseEvent('click'));
    expect(requestPointerLock).toHaveBeenCalledTimes(1);
    expect(onInteract).not.toHaveBeenCalled();

    setPointerLockElement(canvas);
    frames.run(1000);
    canvas.dispatchEvent(new MouseEvent('click'));

    expect(onInteract).toHaveBeenCalledWith('zone_test');
  });

  it('reports an error when pointer lock is unavailable', () => {
    const { canvas, onError } = createHarness();

    canvas.dispatchEvent(new MouseEvent('click'));

    expect(onError).toHaveBeenCalledWith('当前浏览器不支持鼠标锁定，无法漫游');
  });
});

describe('roaming controller portals', () => {
  it('reports the active portal and prefers it over a trigger zone on E', () => {
    const layout = makeLayout({
      portals: [
        {
          id: 'portal_test_exit',
          bounds: { minX: -1, minY: 0, minZ: -1, maxX: 1, maxY: 2, maxZ: 1 },
          prompt: '离开测试地点',
          targetLocationId: 'loc_campus',
        },
      ],
    });
    const { canvas, frames, controller, onInteract, onActivePortalChange, onPortalInteract } =
      createHarness(layout);
    setPointerLockElement(canvas);
    frames.run(1000);

    expect(onActivePortalChange).toHaveBeenCalledTimes(1);
    expect(controller.getActivePortal()?.id).toBe('portal_test_exit');
    expect(controller.getActiveZone()?.id).toBe('zone_test');

    pressKey('keydown', 'KeyE');

    expect(onPortalInteract).toHaveBeenCalledTimes(1);
    expect(onPortalInteract.mock.calls[0]?.[0].targetLocationId).toBe('loc_campus');
    expect(onInteract).not.toHaveBeenCalled();
  });

  it('falls back to the trigger zone when not inside a portal', () => {
    const { canvas, frames, onInteract, onPortalInteract } = createHarness();
    setPointerLockElement(canvas);
    frames.run(1000);

    pressKey('keydown', 'KeyE');

    expect(onPortalInteract).not.toHaveBeenCalled();
    expect(onInteract).toHaveBeenCalledWith('zone_test');
  });
});

describe('roaming controller preview interaction gate', () => {
  it('allows movement while interaction is disabled and blocks E', () => {
    const canvas = createCanvas();
    const frames = createFrameDriver();
    const onInteract = vi.fn();
    const onPortalInteract = vi.fn();
    const renderer = {
      setSize: vi.fn<RendererLike['setSize']>(),
      setPixelRatio: vi.fn<RendererLike['setPixelRatio']>(),
      render: vi.fn<RendererLike['render']>(),
      dispose: vi.fn<RendererLike['dispose']>(),
      forceContextLoss: vi.fn<NonNullable<RendererLike['forceContextLoss']>>(),
    };
    const controller = new RoamingController({
      canvas,
      layout: makeLayout(),
      handlers: {
        isPaused: () => false,
        isInteractable: () => false,
        onActiveZoneChange: vi.fn(),
        onInteract,
        onPortalInteract,
      },
      createRenderer: () => renderer,
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });
    controllers.push(controller);
    setPointerLockElement(canvas);

    pressKey('keydown', 'KeyW');
    frames.run(1000);
    frames.run(1100);
    expect(controller.getPlayerPosition().z).toBeCloseTo(-0.4, 5);

    pressKey('keydown', 'KeyE');
    expect(onInteract).not.toHaveBeenCalled();
    expect(onPortalInteract).not.toHaveBeenCalled();

    // 点击锁定画面时也不触发交互
    canvas.dispatchEvent(new MouseEvent('click'));
    expect(onInteract).not.toHaveBeenCalled();
    expect(onPortalInteract).not.toHaveBeenCalled();
  });

  it('never highlights markers or reports active zone/portal callbacks while previewing', () => {
    const canvas = createCanvas();
    const frames = createFrameDriver();
    const onActiveZoneChange = vi.fn();
    const onActivePortalChange = vi.fn();
    const layout = makeLayout({
      portals: [
        {
          id: 'portal_test_exit',
          bounds: { minX: -1, minY: 0, minZ: -1, maxX: 1, maxY: 2, maxZ: 1 },
          prompt: '离开测试地点',
          targetLocationId: 'loc_campus',
        },
      ],
    });
    const controller = new RoamingController({
      canvas,
      layout,
      handlers: {
        isPaused: () => false,
        isInteractable: () => false,
        onActiveZoneChange,
        onActivePortalChange,
        onInteract: vi.fn(),
        onPortalInteract: vi.fn(),
      },
      createRenderer: () => ({
        setSize: vi.fn(),
        setPixelRatio: vi.fn(),
        render: vi.fn(),
        dispose: vi.fn(),
      }),
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });
    controllers.push(controller);
    const builtScene = (
      controller as unknown as {
        builtScene: { setHighlight: (target: unknown) => void };
      }
    ).builtScene;
    const highlightSpy = vi.spyOn(builtScene, 'setHighlight');
    setPointerLockElement(canvas);

    pressKey('keydown', 'KeyW');
    frames.run(1000);
    frames.run(1100);
    frames.run(1200);

    // 即使玩家站在门户与触发区内，预览态也不亮高亮、不回调“可交互”
    expect(onActiveZoneChange).not.toHaveBeenCalled();
    expect(onActivePortalChange).not.toHaveBeenCalled();
    expect(highlightSpy.mock.calls.every(([target]) => target === null)).toBe(true);
  });

  it('reports player position updates when onPlayerUpdate is provided', () => {
    const canvas = createCanvas();
    const frames = createFrameDriver();
    const onPlayerUpdate = vi.fn();
    const controller = new RoamingController({
      canvas,
      layout: makeLayout(),
      handlers: {
        isPaused: () => false,
        onActiveZoneChange: vi.fn(),
        onInteract: vi.fn(),
        onPlayerUpdate,
      },
      createRenderer: () => ({
        setSize: vi.fn(),
        setPixelRatio: vi.fn(),
        render: vi.fn(),
        dispose: vi.fn(),
      }),
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });
    controllers.push(controller);

    expect(onPlayerUpdate).toHaveBeenCalled();
    const last = onPlayerUpdate.mock.calls.at(-1)?.[0] as
      | { x: number; z: number; yaw: number }
      | undefined;
    expect(last).toMatchObject({ x: 0, z: 0 });
    expect(typeof last?.yaw).toBe('number');
  });
});

describe('roaming controller stage six movement', () => {
  it('sprints while Shift is held and stops sprinting after keyup', () => {
    const canvas = createCanvas();
    const frames = createFrameDriver();
    const controller = new RoamingController({
      canvas,
      layout: makeLayout(),
      handlers: {
        isPaused: () => false,
        onActiveZoneChange: vi.fn(),
        onInteract: vi.fn(),
      },
      createRenderer: () => ({
        setSize: vi.fn(),
        setPixelRatio: vi.fn(),
        render: vi.fn(),
        dispose: vi.fn(),
      }),
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });
    controllers.push(controller);
    setPointerLockElement(canvas);
    pressKey('keydown', 'KeyW');
    frames.run(1000);
    frames.run(1100);
    expect(controller.getPlayerPosition().z).toBeCloseTo(-0.4, 5);

    pressKey('keydown', 'ShiftLeft');
    frames.run(1200);
    const sprinted = controller.getPlayerPosition().z;
    expect(-0.4 - sprinted).toBeCloseTo(0.72, 5);

    pressKey('keyup', 'ShiftLeft');
    frames.run(1300);
    const walked = controller.getPlayerPosition().z;
    expect(sprinted - walked).toBeCloseTo(0.4, 5);
  });

  it('does not tunnel through a wall while sprinting', () => {
    const layout = makeLayout({
      geometry: {
        buildings: [],
        colliders: [
          {
            id: 'wall',
            type: 'box',
            bounds: { minX: -5, maxX: 5, minY: 0, maxY: 3, minZ: -2, maxZ: -1 },
          },
        ],
      },
    });
    const { canvas, frames, controller } = createHarness(layout);
    setPointerLockElement(canvas);
    pressKey('keydown', 'ShiftLeft');
    pressKey('keydown', 'KeyW');
    frames.run(1000);
    frames.run(1100);
    frames.run(1200);
    frames.run(1300);

    expect(controller.getPlayerPosition().z).toBeCloseTo(-1 + PLAYER_RADIUS, 5);
  });
});
