import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { RoamingPanel } from '../components/RoamingPanel';
import { PreviewRoamingStage } from '../components/PreviewRoamingStage';
import type { PlaythroughState } from '../api/playthrough';
import { RoamingController, type RendererLike } from '../three/roaming-controller';
import { useGameStore } from '../store/useGameStore';
import { useAppStore } from '../store/useAppStore';
import { makeLayout } from './layout-fixture';

const { fetchLocationsMock, fetchLocationLayoutMock, fetchProgressMock } =
  vi.hoisted(() => ({
    fetchLocationsMock: vi.fn(),
    fetchLocationLayoutMock: vi.fn(),
    fetchProgressMock: vi.fn(),
  }));

vi.mock('../api/locations', () => ({
  fetchLocations: fetchLocationsMock,
  fetchLocationLayout: fetchLocationLayoutMock,
}));

vi.mock('../api/progress', () => ({
  fetchProgress: fetchProgressMock,
}));

function playthrough(layout = makeLayout(), version = 1): PlaythroughState {
  return {
    playthroughId: '1',
    status: 'active',
    version,
    location: { id: 'loc_library', name: '图书馆', description: null },
    layout,
    currentNodeId: null,
    endingNodeId: null,
    endingType: null,
    visibleNode: null,
    visibleChoices: [],
    fragments: [],
    newFragmentIds: [],
  };
}

function setRoamingState(layout = makeLayout()): void {
  useGameStore.setState({
    mode: 'roaming',
    session: {
      authenticated: true,
      user: { id: '1', username: 'demo_player', displayName: null },
      csrfCookieName: 'vn_csrf',
    },
    playthrough: playthrough(layout),
    completedNotice: null,
    pendingChoice: null,
    error: null,
    loading: false,
  });
}

function emptyProgress() {
  return {
    hasActivePlaythrough: false,
    playthroughId: null,
    status: null,
    currentLocationId: null,
    collectedFragmentCount: 0,
    totalFragmentCount: 0,
    fragments: [],
    locations: [],
  };
}

interface FakeRenderer {
  setSize: Mock<RendererLike['setSize']>;
  setPixelRatio: Mock<RendererLike['setPixelRatio']>;
  render: Mock<RendererLike['render']>;
  dispose: Mock<RendererLike['dispose']>;
  forceContextLoss: Mock<NonNullable<RendererLike['forceContextLoss']>>;
}

function createFakeRenderer(): FakeRenderer {
  return {
    setSize: vi.fn<RendererLike['setSize']>(),
    setPixelRatio: vi.fn<RendererLike['setPixelRatio']>(),
    render: vi.fn<RendererLike['render']>(),
    dispose: vi.fn<RendererLike['dispose']>(),
    forceContextLoss: vi.fn<NonNullable<RendererLike['forceContextLoss']>>(),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  fetchLocationsMock.mockResolvedValue([]);
  fetchLocationLayoutMock.mockResolvedValue(makeLayout());
  fetchProgressMock.mockResolvedValue(emptyProgress());
});

afterEach(() => {
  cleanup();
  useGameStore.getState().reset();
  vi.restoreAllMocks();
});

describe('RoamingPanel lifecycle', () => {
  it('creates a fresh canvas per mount and releases WebGL contexts under StrictMode', () => {
    vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
    setRoamingState();
    const renderers: ReturnType<typeof createFakeRenderer>[] = [];
    const createRenderer = vi.fn(() => {
      const renderer = createFakeRenderer();
      renderers.push(renderer);
      return renderer;
    });

    const view = render(
      <StrictMode>
        <RoamingPanel createRenderer={createRenderer} />
      </StrictMode>,
    );

    expect(renderers).toHaveLength(2);
    const stage = screen.getByTestId('roaming-canvas');
    expect(stage.querySelectorAll('canvas')).toHaveLength(1);
    expect(renderers[0]?.forceContextLoss).toHaveBeenCalledTimes(1);
    expect(renderers[0]?.dispose).toHaveBeenCalledTimes(1);
    expect(renderers[1]?.dispose).not.toHaveBeenCalled();

    view.unmount();

    expect(renderers[1]?.forceContextLoss).toHaveBeenCalledTimes(1);
    expect(renderers[1]?.dispose).toHaveBeenCalledTimes(1);
    expect(stage.querySelectorAll('canvas')).toHaveLength(0);
  });

  it('lists other locations in the menu fallback and switches with enterLocation', async () => {
    fetchLocationsMock.mockResolvedValue([
      { id: 'loc_library', name: '图书馆', description: null },
      { id: 'loc_old_building', name: '旧教学楼', description: null },
    ]);
    setRoamingState();
    const enterLocation = vi.spyOn(useGameStore.getState(), 'enterLocation');
    enterLocation.mockResolvedValue(undefined);

    render(<RoamingPanel createRenderer={createFakeRenderer} />);

    fireEvent.click(screen.getByRole('button', { name: '菜单' }));
    const switchButton = await screen.findByRole('button', { name: '旧教学楼' });
    expect(screen.queryByRole('button', { name: '图书馆' })).toBeNull();
    fireEvent.click(switchButton);

    expect(enterLocation).toHaveBeenCalledWith('loc_old_building');
    enterLocation.mockRestore();
  });

  it('shows the light HUD with minimap and menu button', () => {
    setRoamingState(
      makeLayout({
        portals: [
          {
            id: 'portal_test_exit',
            bounds: { minX: -1, minY: 0, minZ: -1, maxX: 1, maxY: 2, maxZ: 1 },
            prompt: '离开测试地点',
            targetLocationId: 'loc_campus',
          },
        ],
      }),
    );
    render(<RoamingPanel createRenderer={createFakeRenderer} />);

    expect(screen.getByTestId('minimap')).toBeTruthy();
    expect(screen.getByRole('button', { name: '菜单' })).toBeTruthy();
  });

  it('renders the stage in preview mode with interaction disabled and never shows an E prompt', () => {
    render(
      <PreviewRoamingStage
        layout={makeLayout()}
        locationId="loc_campus"
        locationName="校园"
        createRenderer={createFakeRenderer}
      />,
    );
    expect(screen.getByTestId('roaming-canvas')).toBeTruthy();
    expect(screen.getAllByText(/预览模式/).length).toBeGreaterThan(0);
    // 预览态即使玩家在触发区/门户内，也不显示“按 E”交互提示
    expect(screen.queryByText('离开测试地点')).toBeNull();
    expect(screen.queryByText('查看公告栏')).toBeNull();
  });

  it('shows a readable error when the renderer cannot be created', async () => {
    setRoamingState();
    const createRenderer = vi.fn((): RendererLike => {
      throw new Error('WebGL 不可用');
    });

    render(<RoamingPanel createRenderer={createRenderer} />);

    expect((await screen.findByRole('alert')).textContent).toBe('WebGL 不可用');
    expect(
      screen.getByTestId('roaming-canvas').querySelectorAll('canvas'),
    ).toHaveLength(0);
  });

  it('shows a readable error instead of crashing for an unsupported layout', async () => {
    setRoamingState(makeLayout({ schemaVersion: 2 }));
    const createRenderer = vi.fn(createFakeRenderer);

    render(<RoamingPanel createRenderer={createRenderer} />);

    expect((await screen.findByRole('alert')).textContent).toMatch(
      /schemaVersion/,
    );
    expect(createRenderer).not.toHaveBeenCalled();
  });
});

describe('RoamingPanel stage six map and sprint hints', () => {
  it('toggles the full-screen map with M and closes it with Escape', () => {
    setRoamingState();
    render(<RoamingPanel createRenderer={createFakeRenderer} />);

    expect(screen.queryByRole('dialog', { name: '全屏地图' })).toBeNull();
    fireEvent.keyDown(window, { code: 'KeyM' });
    expect(screen.getByRole('dialog', { name: '全屏地图' })).toBeTruthy();

    fireEvent.keyDown(window, { code: 'KeyM' });
    expect(screen.queryByRole('dialog', { name: '全屏地图' })).toBeNull();

    fireEvent.keyDown(window, { code: 'KeyM' });
    fireEvent.keyDown(window, { code: 'Escape' });
    expect(screen.queryByRole('dialog', { name: '全屏地图' })).toBeNull();
  });

  it('shows Shift sprint and M map in the HUD control hint', () => {
    setRoamingState();
    render(<RoamingPanel createRenderer={createFakeRenderer} />);
    expect(screen.getByText(/Shift/)).toBeTruthy();
    expect(screen.getByText(/M\b/)).toBeTruthy();
  });
});

describe('RoamingPanel full-viewport stage layout', () => {
  it('fits the canvas and renderer to the full-viewport stage', () => {
    vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientWidth', {
      configurable: true,
      get: () => 1440,
    });
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientHeight', {
      configurable: true,
      get: () => 900,
    });
    setRoamingState();
    const renderers: ReturnType<typeof createFakeRenderer>[] = [];
    const createRenderer = vi.fn(() => {
      const renderer = createFakeRenderer();
      renderers.push(renderer);
      return renderer;
    });

    render(<RoamingPanel createRenderer={createRenderer} />);

    const stage = screen.getByTestId('roaming-stage');
    expect(stage.className).toContain('fixed');
    expect(stage.className).toContain('inset-0');
    expect(stage.className).toContain('h-screen');
    expect(stage.className).toContain('w-screen');
    expect(stage.className).not.toContain('rounded');
    expect(stage.className).not.toContain('h-[420px]');
    expect(screen.getByTestId('roaming-canvas').className).toContain('h-full');
    expect(screen.getByTestId('roaming-canvas').className).toContain('w-full');
    // 渲染器尺寸随画布（视口）同步，而不是固定 420px 小舞台
    expect(renderers[0]?.setSize).toHaveBeenCalledWith(1440, 900, false);
    // 原卡片标题块（布局版本/version）不再占用独立布局空间
    expect(screen.queryByText(/布局版本/)).toBeNull();
    expect(screen.queryByText(/version 1/)).toBeNull();
  });

  it('renders preview stage full-viewport as well', () => {
    render(
      <PreviewRoamingStage
        layout={makeLayout()}
        locationId="loc_campus"
        locationName="校园"
        createRenderer={createFakeRenderer}
      />,
    );
    const stage = screen.getByTestId('roaming-stage');
    expect(stage.className).toContain('fixed');
    expect(stage.className).toContain('h-screen');
    expect(stage.className).toContain('w-screen');
    expect(screen.queryByText(/布局版本/)).toBeNull();
  });

  it('opens the map overlay and the gallery panel from the right-side HUD shortcuts', async () => {
    setRoamingState();
    render(<RoamingPanel createRenderer={createFakeRenderer} />);

    fireEvent.click(screen.getByRole('button', { name: '地图' }));
    expect(screen.getByRole('dialog', { name: '全屏地图' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '关闭地图' }));
    expect(screen.queryByRole('dialog', { name: '全屏地图' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '图鉴' }));
    expect(screen.getByRole('complementary', { name: '右上菜单' })).toBeTruthy();
    expect(await screen.findByText(/碎片图鉴/)).toBeTruthy();
  });
});

describe('RoamingPanel stage six camera placeholder and settings', () => {
  beforeEach(() => {
    useAppStore.setState({
      settings: { muted: false, volume: 0.6, quality: 'medium', cameraMode: 'first' },
    });
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('shows the third-person notice only when entering third and clears it when toggling back to first', () => {
    setRoamingState();
    render(<RoamingPanel createRenderer={createFakeRenderer} />);

    expect(screen.getByText(/V\b/)).toBeTruthy();
    expect(screen.getByText(/视角（预留\/开发中）/)).toBeTruthy();
    const viewButton = screen.getByRole('button', { name: /V 视角/ });
    fireEvent.click(viewButton);
    expect(screen.getByRole('status').textContent).toContain('第三人称视角开发中');
    // 视角状态位记录为 third，但实际渲染仍为第一人称（不重构场景）
    expect(useAppStore.getState().settings.cameraMode).toBe('third');

    // 切回 first 不再弹“开发中”，提示被清除，且只有一个提示节点
    fireEvent.click(viewButton);
    expect(useAppStore.getState().settings.cameraMode).toBe('first');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('toggles camera mode via the V key through the store (single source of truth)', () => {
    setRoamingState();
    render(<RoamingPanel createRenderer={createFakeRenderer} />);

    fireEvent.keyDown(window, { code: 'KeyV' });
    expect(useAppStore.getState().settings.cameraMode).toBe('third');
    expect(screen.getByRole('status').textContent).toContain('第三人称视角开发中');

    fireEvent.keyDown(window, { code: 'KeyV' });
    expect(useAppStore.getState().settings.cameraMode).toBe('first');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('ignores the V key in read-only preview mode', () => {
    render(
      <PreviewRoamingStage
        layout={makeLayout()}
        locationId="loc_campus"
        locationName="校园"
        createRenderer={createFakeRenderer}
      />,
    );

    fireEvent.keyDown(window, { code: 'KeyV' });
    expect(useAppStore.getState().settings.cameraMode).toBe('first');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('ignores the V view button in read-only preview mode without persisting or showing a notice', () => {
    render(
      <PreviewRoamingStage
        layout={makeLayout()}
        locationId="loc_campus"
        locationName="校园"
        createRenderer={createFakeRenderer}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /V 视角/ }));
    expect(useAppStore.getState().settings.cameraMode).toBe('first');
    expect(screen.queryByRole('status')).toBeNull();
    expect(localStorage.getItem('vn_stage6_settings')).toBeNull();
  });

  it('shows audio, quality and camera controls in the menu and persists changes', () => {
    setRoamingState();
    render(<RoamingPanel createRenderer={createFakeRenderer} />);

    fireEvent.click(screen.getByRole('button', { name: '菜单' }));
    const menu = screen.getByRole('complementary', { name: '右上菜单' });
    expect(menu.textContent).toContain('设置');
    expect(screen.getByRole('button', { name: '音效开' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '音效开' }));
    expect(useAppStore.getState().settings.muted).toBe(true);
    expect(screen.getByRole('button', { name: '已静音' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '低' }));
    expect(useAppStore.getState().settings.quality).toBe('low');
    expect(JSON.parse(localStorage.getItem('vn_stage6_settings') ?? '{}')).toMatchObject({
      muted: true,
      quality: 'low',
    });

    expect(screen.getByRole('button', { name: '视角切换' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: '视角切换' }).textContent).toContain('第三人称开发中');
    fireEvent.change(screen.getByRole('slider', { name: '音量' }), { target: { value: '30' } });
    expect(useAppStore.getState().settings.volume).toBeCloseTo(0.3, 5);
  });

  it('switches quality in the menu without disposing or rebuilding the WebGL controller', () => {
    const disposeSpy = vi.spyOn(RoamingController.prototype, 'dispose');
    const renderers: ReturnType<typeof createFakeRenderer>[] = [];
    const createRenderer = vi.fn(() => {
      const renderer = createFakeRenderer();
      renderers.push(renderer);
      return renderer;
    });
    setRoamingState();
    render(<RoamingPanel createRenderer={createRenderer} />);
    const canvasBefore = screen.getByTestId('roaming-canvas').querySelector('canvas');
    expect(canvasBefore).toBeTruthy();
    renderers[0]?.setPixelRatio.mockClear();

    fireEvent.click(screen.getByRole('button', { name: '菜单' }));
    fireEvent.click(screen.getByRole('button', { name: '低' }));

    expect(useAppStore.getState().settings.quality).toBe('low');
    expect(createRenderer).toHaveBeenCalledTimes(1);
    expect(renderers).toHaveLength(1);
    expect(renderers[0]?.dispose).not.toHaveBeenCalled();
    expect(renderers[0]?.forceContextLoss).not.toHaveBeenCalled();
    expect(disposeSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('roaming-canvas').querySelector('canvas')).toBe(canvasBefore);
    expect(renderers[0]?.setPixelRatio).toHaveBeenLastCalledWith(1);
  });
});

describe('RoamingPanel pointer lock and map overlay', () => {
  function attachCanvas(): HTMLCanvasElement {
    const host = screen.getByTestId('roaming-canvas');
    const canvas = host.querySelector('canvas');
    if (!canvas) {
      throw new Error('roaming canvas not mounted');
    }
    return canvas;
  }

  function lock(canvas: HTMLCanvasElement): void {
    Object.defineProperty(document, 'pointerLockElement', {
      value: canvas,
      configurable: true,
    });
    act(() => {
      document.dispatchEvent(new Event('pointerlockchange'));
    });
  }

  function unlock(): void {
    Object.defineProperty(document, 'pointerLockElement', {
      value: null,
      configurable: true,
    });
    act(() => {
      document.dispatchEvent(new Event('pointerlockchange'));
    });
  }

  afterEach(() => {
    Reflect.deleteProperty(document, 'pointerLockElement');
    Reflect.deleteProperty(document, 'exitPointerLock');
    Reflect.deleteProperty(document, 'hidden');
  });

  it('releases pointer lock and pauses movement when M opens the map while locked', () => {
    const exitPointerLock = vi.fn(() => {
      unlock();
    });
    Object.defineProperty(document, 'exitPointerLock', {
      value: exitPointerLock,
      configurable: true,
    });
    const releaseSpy = vi.spyOn(RoamingController.prototype, 'releasePointerLock');
    setRoamingState();
    render(<RoamingPanel createRenderer={createFakeRenderer} />);
    const canvas = attachCanvas();
    lock(canvas);
    expect(screen.queryByText('点击画面锁定视角后开始漫游')).toBeNull();

    fireEvent.keyDown(window, { code: 'KeyM' });

    expect(screen.getByRole('dialog', { name: '全屏地图' })).toBeTruthy();
    expect(releaseSpy).toHaveBeenCalledTimes(1);
    expect(exitPointerLock).toHaveBeenCalledTimes(1);
    // 释放指针锁定后显示未锁定提示，关闭按钮可点击并关闭地图
    expect(screen.getByText('点击画面锁定视角后开始漫游')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '关闭地图' }));
    expect(screen.queryByRole('dialog', { name: '全屏地图' })).toBeNull();
  });

  it('pauses E interaction and movement while the map is open, then resumes after closing', () => {
    const frames: Array<(time: number) => void> = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
    const runFrame = (time: number): void => {
      const callback = frames.pop();
      act(() => {
        callback?.(time);
      });
    };
    const interactTrigger = vi.spyOn(useGameStore.getState(), 'interactTrigger');
    interactTrigger.mockResolvedValue(undefined);
    setRoamingState();
    render(<RoamingPanel createRenderer={createFakeRenderer} />);
    const canvas = attachCanvas();
    lock(canvas);
    runFrame(1000);
    runFrame(1100);

    fireEvent.keyDown(window, { code: 'KeyE' });
    expect(interactTrigger).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { code: 'KeyM' });
    expect(screen.getByRole('dialog', { name: '全屏地图' })).toBeTruthy();
    // 即使锁定仍存在（例如浏览器未立刻释放），地图打开时 E 也不应触发交互
    lock(canvas);
    runFrame(1200);
    fireEvent.keyDown(window, { code: 'KeyE' });
    expect(interactTrigger).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '关闭地图' }));
    expect(screen.queryByRole('dialog', { name: '全屏地图' })).toBeNull();
    runFrame(1300);
    fireEvent.keyDown(window, { code: 'KeyE' });
    expect(interactTrigger).toHaveBeenCalledTimes(2);
    interactTrigger.mockRestore();
  });

  it('throttles HUD player updates while moving continuously and pauses them while the map is open', () => {
    const frames: Array<(time: number) => void> = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
    let now = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const runFrame = (time: number, at: number): void => {
      now = at;
      const callback = frames.pop();
      act(() => {
        callback?.(time);
      });
    };
    const playerPoints = (): string =>
      screen.getByTestId('minimap').querySelector('polygon')?.getAttribute('points') ?? '';

    setRoamingState();
    render(<RoamingPanel createRenderer={createFakeRenderer} />);
    const canvas = attachCanvas();
    lock(canvas);

    // 持续移动 30 帧（每帧 16ms，共 480ms）：HUD 更新按 100ms 时间门控，最多约 6 次变化
    fireEvent.keyDown(window, { code: 'KeyW' });
    runFrame(1000, 1000);
    const seen = new Set<string>([playerPoints()]);
    for (let index = 1; index <= 30; index += 1) {
      runFrame(1000 + index * 16, 1000 + index * 16);
      seen.add(playerPoints());
    }
    expect(seen.size).toBeLessThanOrEqual(7);
    expect(seen.size).toBeGreaterThan(1);

    // 打开地图后（暂停）继续按 W 帧推进：先让被节流的最后一次位置更新落地，再确认不再变化
    fireEvent.keyDown(window, { code: 'KeyM' });
    expect(screen.getByRole('dialog', { name: '全屏地图' })).toBeTruthy();
    runFrame(1600, 1600);
    const pausedPoints = playerPoints();
    for (let index = 31; index <= 40; index += 1) {
      runFrame(1000 + index * 16, 1000 + index * 16);
    }
    expect(playerPoints()).toBe(pausedPoints);

    // 关闭地图后恢复移动
    fireEvent.keyDown(window, { code: 'Escape' });
    for (let index = 41; index <= 50; index += 1) {
      runFrame(1000 + index * 16, 1000 + index * 16);
    }
    expect(playerPoints()).not.toBe(pausedPoints);
  });

  it('closes the map with M or Escape and does not re-lock the canvas while the map is open', () => {
    setRoamingState();
    render(<RoamingPanel createRenderer={createFakeRenderer} />);
    const canvas = attachCanvas();
    const requestPointerLock = vi.fn(() => Promise.resolve());
    canvas.requestPointerLock = requestPointerLock;

    fireEvent.keyDown(window, { code: 'KeyM' });
    expect(screen.getByRole('dialog', { name: '全屏地图' })).toBeTruthy();
    // 地图打开（暂停）时点击画布不应重新锁定视角
    canvas.dispatchEvent(new MouseEvent('click'));
    expect(requestPointerLock).not.toHaveBeenCalled();

    fireEvent.keyDown(window, { code: 'KeyM' });
    expect(screen.queryByRole('dialog', { name: '全屏地图' })).toBeNull();
    // 地图关闭后点击画布可以恢复锁定
    canvas.dispatchEvent(new MouseEvent('click'));
    expect(requestPointerLock).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { code: 'KeyM' });
    expect(screen.getByRole('dialog', { name: '全屏地图' })).toBeTruthy();
    fireEvent.keyDown(window, { code: 'Escape' });
    expect(screen.queryByRole('dialog', { name: '全屏地图' })).toBeNull();
  });
});
