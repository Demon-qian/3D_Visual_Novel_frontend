import { StrictMode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { RoamingPanel } from '../components/RoamingPanel';
import { PreviewRoamingStage } from '../components/PreviewRoamingStage';
import type { PlaythroughState } from '../api/playthrough';
import type { RendererLike } from '../three/roaming-controller';
import { useGameStore } from '../store/useGameStore';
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
