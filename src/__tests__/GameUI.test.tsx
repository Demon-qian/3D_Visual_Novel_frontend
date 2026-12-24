import { StrictMode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { clearCsrfCookieName, getCsrfCookieName } from '../api/client';
import type { PlaythroughState } from '../api/playthrough';
import { initialGameState } from '../store/game-machine';
import type { GameStore } from '../store/useGameStore';
import { useAppStore } from '../store/useAppStore';

const actions = {
  bootstrap: vi.fn().mockResolvedValue(undefined),
  login: vi.fn().mockResolvedValue(undefined),
  logout: vi.fn().mockResolvedValue(undefined),
  refreshCurrent: vi.fn().mockResolvedValue(undefined),
  loadProgress: vi.fn().mockResolvedValue(undefined),
  loadPreview: vi.fn().mockResolvedValue(undefined),
  startNew: vi.fn().mockResolvedValue(undefined),
  enterLocation: vi.fn().mockResolvedValue(undefined),
  interactTrigger: vi.fn().mockResolvedValue(undefined),
  submitChoice: vi.fn().mockResolvedValue(undefined),
  retryPendingChoice: vi.fn().mockResolvedValue(undefined),
  returnToLobby: vi.fn(),
  dismissCompletedNotice: vi.fn(),
  clearError: vi.fn(),
  reset: vi.fn(),
};

let fakeState: GameStore;

vi.mock('../store/useGameStore', () => ({
  useGameStore: (selector: (state: GameStore) => unknown): unknown =>
    selector(fakeState),
}));

const { controllerInstances } = vi.hoisted(() => ({
  controllerInstances: [] as { disposed: number }[],
}));

// 漫游控制器的真实生命周期由 roaming-controller 单测覆盖，这里只验证 UI 接线与卸载清理。
vi.mock('../three/roaming-controller', () => {
  class FakeRoamingController {
    disposed = 0;

    constructor() {
      controllerInstances.push(this);
    }

    dispose(): void {
      this.disposed += 1;
    }
  }

  return { RoamingController: FakeRoamingController };
});

function setState(overrides: Partial<GameStore> = {}): void {
  fakeState = {
    ...initialGameState,
    ...actions,
    ...overrides,
  };
}

const session = {
  authenticated: true,
  user: { id: '1', username: 'demo_player', displayName: null },
  csrfCookieName: 'vn_csrf',
};

function playthrough(
  overrides: Partial<PlaythroughState> = {},
): PlaythroughState {
  return {
    playthroughId: '1',
    status: 'active',
    version: 2,
    location: { id: 'loc_library', name: '图书馆', description: null },
    layout: {
      id: 'layout_library_v1',
      locationId: 'loc_library',
      layoutVersion: 1,
      schemaVersion: 1,
      compatibleFromVersion: 1,
      spawn: { x: 0, y: 0, z: 0, yaw: 0 },
      geometry: { buildings: [], colliders: [] },
      triggerZones: [
        {
          id: 'zone_library_notice',
          bounds: { minX: -1, minY: 0, minZ: -1, maxX: 1, maxY: 2, maxZ: 1 },
          prompt: '查看公告栏',
          entryNodeId: 'node_library_01',
          completedNodeId: 'node_library_done',
        },
      ], portals: [],
    },
    currentNodeId: null,
    endingNodeId: null,
    endingType: null,
    visibleNode: null,
    visibleChoices: [],
    fragments: [],
    newFragmentIds: [],
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  clearCsrfCookieName();
  controllerInstances.length = 0;
  // 漫游面板会请求地点列表；这里保持离线，静默失败即可
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
  useAppStore.setState({ backendStatus: 'idle', backendMessage: null });
  setState();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('game UI', () => {
  it('shows the login form and submits credentials', async () => {
    render(<App />);

    fireEvent.change(screen.getByRole('textbox', { name: '用户名' }), {
      target: { value: 'demo_player' },
    });
    fireEvent.change(screen.getByLabelText('密码'), {
      target: { value: 'secret' },
    });
    fireEvent.click(screen.getByRole('button', { name: /进入档案/ }));

    expect(actions.login).toHaveBeenCalledWith('demo_player', 'secret');
    expect(await screen.findByText('当前模式：大厅')).toBeTruthy();
    // 阶段六内容口径：4 地点 / 5 碎片 / 32 剧情节点 / 2 结局 / 内容 2.3.0
    expect(screen.getByText('04')).toBeTruthy();
    expect(screen.getByText('32')).toBeTruthy();
    expect(screen.getByText('内容 2.3.0 · 阶段六')).toBeTruthy();
  });

  it('shows lobby actions for an authenticated player', () => {
    setState({ session, mode: 'lobby' });
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '开始新游戏' }));
    fireEvent.click(screen.getByRole('button', { name: '继续游戏' }));
    fireEvent.click(screen.getByRole('button', { name: '刷新图鉴' }));
    fireEvent.click(screen.getByRole('button', { name: '退出登录' }));

    expect(actions.startNew).toHaveBeenCalledTimes(1);
    expect(actions.refreshCurrent).toHaveBeenCalledTimes(1);
    expect(actions.loadProgress).toHaveBeenCalled();
    expect(actions.logout).toHaveBeenCalledTimes(1);
  });

  it('renders the fragment gallery and location progress in the lobby', () => {
    setState({
      session,
      mode: 'lobby',
      progressStatus: 'ready',
      progress: {
        hasActivePlaythrough: true,
        playthroughId: '1',
        status: 'active',
        currentLocationId: 'loc_library',
        collectedFragmentCount: 1,
        totalFragmentCount: 2,
        fragments: [
          {
            id: 'frag_library_notice',
            name: '褪色社团海报',
            description: '边缘被胶带反复修补的招新海报。',
            sortOrder: 1,
            collected: true,
          },
          {
            id: 'frag_chalk_note',
            name: '半块粉笔与字条',
            description: null,
            sortOrder: 2,
            collected: false,
          },
        ],
        locations: [
          {
            id: 'loc_library',
            name: '图书馆',
            description: null,
            visited: true,
            completedZones: 1,
            totalZones: 1,
            zones: [
              {
                id: 'zone_library_notice',
                prompt: '查看公告栏',
                entryNodeId: 'node_library_01',
                completedNodeId: 'node_library_done',
                completed: true,
              },
            ],
          },
          {
            id: 'loc_old_building',
            name: '旧教学楼',
            description: null,
            visited: false,
            completedZones: 0,
            totalZones: 1,
            zones: [
              {
                id: 'zone_building_blackboard',
                prompt: '走近黑板',
                entryNodeId: 'node_building_bb_01',
                completedNodeId: 'node_building_bb_done',
                completed: false,
              },
            ],
          },
        ],
      },
    });
    render(<App />);

    expect(screen.getByText('碎片图鉴（1 / 2）')).toBeTruthy();
    expect(screen.getByText('褪色社团海报')).toBeTruthy();
    expect(screen.getByText('边缘被胶带反复修补的招新海报。')).toBeTruthy();
    expect(screen.getAllByText('未收集').length).toBeGreaterThan(0);
    expect(screen.getByText('已到访')).toBeTruthy();
    expect(screen.getByText('未到访')).toBeTruthy();
    expect(screen.getByTestId('location-progress-loc_library').textContent).toContain('1 / 1');
    expect(screen.getByTestId('location-progress-loc_old_building').textContent).toContain('0 / 1');
    // 已确认静态稿：地点卡不列 prompt
    expect(screen.queryByText(/查看公告栏/)).toBeNull();
    expect(screen.queryByText(/走近黑板/)).toBeNull();
  });

  it('shows a readable progress error with retry instead of staying on loading', () => {
    setState({
      session,
      mode: 'lobby',
      progressStatus: 'error',
      progressError: {
        code: 'LAYOUT_INCOMPATIBLE',
        message: '存档布局版本不在当前兼容范围内',
        requestId: 'req-42',
        status: 409,
      },
    });
    render(<App />);

    expect(
      screen.getByText('图鉴加载失败：存档布局版本不在当前兼容范围内'),
    ).toBeTruthy();
    expect(screen.getByText('错误码 LAYOUT_INCOMPATIBLE · 请求 req-42')).toBeTruthy();
    expect(screen.queryByText('图鉴加载中…')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '重新加载图鉴' }));
    expect(actions.loadProgress).toHaveBeenCalledTimes(1);
  });

  it('shows the loading placeholder while idle', () => {
    setState({ session, mode: 'lobby', progressStatus: 'idle' });
    render(<App />);

    expect(screen.getByText('图鉴加载中…')).toBeTruthy();
  });

  it('shows the roaming stage with light HUD and menu actions', async () => {
    setState({
      session,
      mode: 'roaming',
      playthrough: playthrough(),
    });
    render(<App />);

    expect(await screen.findByTestId('roaming-canvas')).toBeTruthy();
    expect(screen.getByText(/图书馆 · loc_library/)).toBeTruthy();
    expect(screen.getByText('点击画面锁定视角后开始漫游')).toBeTruthy();
    expect(screen.getByTestId('minimap')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '菜单' }));
    expect(screen.getByRole('complementary', { name: '右上菜单' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /开始新游戏/ }));
    fireEvent.click(screen.getByRole('button', { name: '菜单' }));
    fireEvent.click(screen.getByRole('button', { name: /继续游戏/ }));
    fireEvent.click(screen.getByRole('button', { name: '菜单' }));
    fireEvent.click(screen.getByRole('button', { name: /退出登录/ }));

    expect(actions.startNew).toHaveBeenCalledTimes(1);
    expect(actions.refreshCurrent).toHaveBeenCalledTimes(1);
    expect(actions.logout).toHaveBeenCalledTimes(1);
  });

  it('shows preview HUD with continue disabled and start-new available in the menu', async () => {
    setState({
      session,
      mode: 'lobby',
      playthrough: null,
      preview: {
        locationId: 'loc_campus',
        layout: {
          id: 'layout_campus_v1',
          locationId: 'loc_campus',
          layoutVersion: 1,
          schemaVersion: 1,
          compatibleFromVersion: 1,
          spawn: { x: 0, y: 0, z: 0, yaw: Math.PI },
          geometry: { buildings: [], colliders: [] },
          triggerZones: [],
          portals: [],
        },
      },
      previewStatus: 'ready',
    });
    render(<App />);

    expect(await screen.findByTestId('roaming-canvas')).toBeTruthy();
    expect(screen.getAllByText(/预览模式/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: '菜单' }));
    expect(screen.getByRole('button', { name: /继续游戏/ }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /开始新游戏/ }));
    expect(actions.startNew).toHaveBeenCalledTimes(1);
  });

  it('disposes roaming controllers on unmount under StrictMode', async () => {
    setState({
      session,
      mode: 'roaming',
      playthrough: playthrough(),
    });
    const view = render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

    await screen.findByTestId('roaming-canvas');
    expect(controllerInstances.length).toBeGreaterThan(0);

    view.unmount();

    for (const instance of controllerInstances) {
      expect(instance.disposed).toBe(1);
    }
  });

  it('shows dialogue choices and submits the selected option', () => {
    setState({
      session,
      mode: 'dialogue',
      playthrough: playthrough({
        currentNodeId: 'node_library_01',
        visibleNode: {
          id: 'node_library_01',
          nodeType: 'story',
          endingType: null,
          speaker: '旁白',
          text: '公告栏上贴着褪色的海报。',
        },
        visibleChoices: [
          { id: 'choice_library_01_take', text: '取下纸条', sortOrder: 0 },
        ],
      }),
    });
    render(<App />);

    expect(screen.getByText('公告栏上贴着褪色的海报。')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '取下纸条' }));

    expect(actions.submitChoice).toHaveBeenCalledWith(
      'node_library_01',
      'choice_library_01_take',
    );
  });

  it('disables choices while a choice request is pending', () => {
    setState({
      session,
      mode: 'dialogue',
      playthrough: playthrough({
        currentNodeId: 'node_library_01',
        visibleNode: {
          id: 'node_library_01',
          nodeType: 'story',
          endingType: null,
          speaker: null,
          text: '公告栏',
        },
        visibleChoices: [
          { id: 'choice_library_01_take', text: '取下纸条', sortOrder: 0 },
        ],
      }),
      pendingChoice: {
        playthroughId: '1',
        nodeId: 'node_library_01',
        choiceId: 'choice_library_01_take',
        expectedVersion: 2,
        idempotencyKey: 'key-1',
      },
    });
    render(<App />);

    expect(screen.getByRole('button', { name: '取下纸条' })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('renders the dialogue page full-viewport with wide text and choices layout', () => {
    setState({
      session,
      mode: 'dialogue',
      playthrough: playthrough({
        currentNodeId: 'node_library_01',
        visibleNode: {
          id: 'node_library_01',
          nodeType: 'story',
          endingType: null,
          speaker: '旁白',
          text: '公告栏上贴着褪色的海报。',
        },
        visibleChoices: [
          { id: 'choice_library_01_take', text: '取下纸条', sortOrder: 0 },
        ],
      }),
    });
    const { container } = render(<App />);
    const dialogue = screen.getByRole('region', { name: '对话' });
    expect(dialogue.className).toContain('vn-page');
    expect(dialogue.className).not.toContain('max-w');
    // 宽幅剧情区不再限制为 880px 小卡片，宽屏使用左右分栏
    expect(container.innerHTML).not.toContain('max-w-[880px]');
    expect(container.innerHTML).not.toContain('max-w-[1120px]');
    expect(container.innerHTML).toContain('lg:grid-cols-');
  });

  it('renders the completed-trigger notice full-viewport instead of a centered card', () => {
    setState({
      session,
      mode: 'dialogue',
      playthrough: playthrough({
        currentNodeId: null,
        visibleNode: {
          id: 'node_building_bb_done',
          nodeType: 'completed',
          endingType: null,
          speaker: null,
          text: '黑板上的旧痕已被完整记录。',
        },
      }),
      completedNotice: {
        id: 'node_building_bb_done',
        nodeType: 'completed',
        endingType: null,
        speaker: null,
        text: '黑板上的旧痕已被完整记录。',
      },
    });
    const { container } = render(<App />);
    const dialogue = screen.getByRole('region', { name: '对话' });
    expect(dialogue.className).toContain('vn-page');
    expect(screen.getByText('黑板上的旧痕已被完整记录。')).toBeTruthy();
    expect(screen.getByRole('button', { name: '返回漫游' })).toBeTruthy();
    expect(container.innerHTML).not.toContain('max-w-[720px]');
    expect(container.innerHTML).not.toContain('max-w-[1120px]');
  });

  it('renders the ending page full-viewport', () => {
    setState({
      session,
      mode: 'ending',
      playthrough: playthrough({
        status: 'ended',
        endingNodeId: 'ending_library_true',
        endingType: 'true',
        visibleNode: {
          id: 'ending_library_true',
          nodeType: 'ending',
          endingType: 'true',
          speaker: null,
          text: '你推开了图书馆深处的门。',
        },
      }),
    });
    const { container } = render(<App />);
    const ending = screen.getByRole('region', { name: '结局' });
    expect(ending.className).toContain('vn-page');
    expect(container.innerHTML).not.toContain('max-w-[720px]');
    expect(container.innerHTML).not.toContain('max-w-[1120px]');
  });

  it('renders the lobby/gallery page full-viewport with a responsive page grid', () => {
    const fragmentProgress = {
      hasActivePlaythrough: false,
      playthroughId: null,
      status: null,
      currentLocationId: null,
      collectedFragmentCount: 1,
      totalFragmentCount: 2,
      fragments: [
        { id: 'frag_1', name: '海报', description: '一张旧海报', collected: true, sourceLocationId: 'loc_library' },
        { id: 'frag_2', name: '粉笔', description: null, collected: false, sourceLocationId: 'loc_library' },
      ],
      locations: [
        { id: 'loc_campus', name: '校园', visited: true, completedZones: 1, totalZones: 1, zones: [] },
        { id: 'loc_library', name: '图书馆', visited: false, completedZones: 0, totalZones: 1, zones: [] },
        { id: 'loc_old_building', name: '旧教学楼', visited: false, completedZones: 0, totalZones: 2, zones: [] },
        { id: 'loc_rooftop', name: '天台', visited: false, completedZones: 0, totalZones: 2, zones: [] },
      ],
    } as never;
    setState({
      session,
      mode: 'lobby',
      playthrough: null,
      progress: fragmentProgress,
      progressStatus: 'ready',
    });
    const { container } = render(<App />);
    const lobby = screen.getByRole('region', { name: '大厅' });
    expect(lobby.className).toContain('vn-page');
    expect(container.innerHTML).not.toContain('max-w-[1120px]');
    // 全视口图鉴页使用多列自适应网格（而不是窄面板)
    expect(container.innerHTML).toContain('xl:grid-cols-4');
    expect(container.innerHTML).toContain('2xl:grid-cols-5');
    expect(screen.getByText('碎片图鉴（1 / 2）')).toBeTruthy();
  });

  it('shows the ending and lobby/new-game actions', () => {
    setState({
      session,
      mode: 'ending',
      playthrough: playthrough({
        status: 'ended',
        endingNodeId: 'ending_library_true',
        endingType: 'true',
        visibleNode: {
          id: 'ending_library_true',
          nodeType: 'ending',
          endingType: 'true',
          speaker: null,
          text: '你推开了图书馆深处的门。',
        },
      }),
    });
    render(<App />);

    expect(screen.getByText('你推开了图书馆深处的门。')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '返回大厅' }));
    fireEvent.click(screen.getByRole('button', { name: '开始新游戏' }));

    expect(actions.returnToLobby).toHaveBeenCalledTimes(1);
    expect(actions.startNew).toHaveBeenCalledTimes(1);
  });

  it('shows the error banner with a pending-choice retry button', () => {
    setState({
      session,
      mode: 'dialogue',
      error: { code: 'NETWORK_ERROR', message: '网络失败', requestId: null, status: 0 },
      pendingChoice: {
        playthroughId: '1',
        nodeId: 'node_library_01',
        choiceId: 'choice_library_01_take',
        expectedVersion: 2,
        idempotencyKey: 'key-1',
      },
    });
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '重试上次选项' }));
    fireEvent.click(screen.getByRole('button', { name: '关闭' }));

    expect(actions.retryPendingChoice).toHaveBeenCalledTimes(1);
    expect(actions.clearError).toHaveBeenCalledTimes(1);
  });

  it('aborts bootstrap on unmount and does not leak csrf state under StrictMode', () => {
    const view = render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

    expect(actions.bootstrap).toHaveBeenCalled();
    const firstSignal = actions.bootstrap.mock.calls[0]?.[0] as AbortSignal;
    expect(firstSignal).toBeInstanceOf(AbortSignal);
    expect(getCsrfCookieName()).toBeNull();
    expect(fakeState.error).toBeNull();

    view.unmount();
    expect(firstSignal.aborted).toBe(true);
  });
});
