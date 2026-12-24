import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { ApiError } from '../api/client';
import {
  bootstrapSession,
  type SessionBootstrapResult,
} from '../api/session-bootstrap';
import { fetchLocationLayout } from '../api/locations';
import { useAppStore } from '../store/useAppStore';
import { useGameStore } from '../store/useGameStore';

vi.mock('../api/session-bootstrap', () => ({
  bootstrapSession: vi.fn(),
}));

vi.mock('../api/locations', () => ({
  fetchLocationLayout: vi.fn(),
  fetchLocations: vi.fn(),
}));

const { fetchLocationsMock, fetchProgressMock } = vi.hoisted(() => ({
  fetchLocationsMock: vi.fn(),
  fetchProgressMock: vi.fn(),
}));

vi.mock('../api/locations', () => ({
  fetchLocationLayout: vi.fn(),
  fetchLocations: fetchLocationsMock,
}));

vi.mock('../api/progress', () => ({
  fetchProgress: fetchProgressMock,
}));

vi.mock('../three/roaming-controller', () => {
  class FakeRoamingController {
    dispose(): void {
      // 测试用替身：不创建真实 WebGL 上下文
    }
  }
  return { RoamingController: FakeRoamingController };
});

const bootstrapMock = vi.mocked(bootstrapSession);

const unauthenticated: SessionBootstrapResult = {
  session: { authenticated: false, user: null, csrfCookieName: 'vn_csrf' },
  currentPlaythrough: null,
};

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
        id: 'layout_library_v1',
        locationId: 'loc_library',
        layoutVersion: 1,
        schemaVersion: 1,
        compatibleFromVersion: 1,
        spawn: { x: 0, y: 0, z: 0, yaw: 0 },
        geometry: { buildings: [], colliders: [] },
        triggerZones: [], portals: [],
      },
      currentNodeId: 'node_library_01',
      endingNodeId: null,
      endingType: null,
      visibleNode: {
        id: 'node_library_01',
        nodeType: 'story',
        endingType: null,
        speaker: null,
        text: '公告栏上贴着一张褪色的社团招新海报。',
      },
      visibleChoices: [],
      fragments: [],
      newFragmentIds: [],
    },
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  bootstrapMock.mockResolvedValue(unauthenticated);
  fetchLocationsMock.mockResolvedValue([]);
  fetchProgressMock.mockResolvedValue({
    hasActivePlaythrough: false,
    playthroughId: null,
    status: null,
    currentLocationId: null,
    collectedFragmentCount: 0,
    totalFragmentCount: 0,
    fragments: [],
    locations: [],
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  bootstrapMock.mockReset();
  useAppStore.setState({ backendStatus: 'idle', backendMessage: null });
  useGameStore.getState().reset();
});

describe('App', () => {
  it('renders the baseline page and restores an unauthenticated session', async () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: '3D 视觉小说' })).toBeTruthy();
    expect(screen.getByText('工程底座已就绪')).toBeTruthy();
    expect(screen.getByRole('button', { name: '检查后端连接' })).toBeTruthy();
    expect(await screen.findByText('会话恢复：未登录')).toBeTruthy();
  });

  it('renders the login page as a full-viewport split layout without the outer shell', async () => {
    const { container } = render(<App />);

    const loginPage = await screen.findByRole('main', { name: '登录页' });
    expect(loginPage.className).toContain('min-h-screen');
    expect(loginPage.className).toContain('w-full');
    // 外层蓝黑大容器（max-w-5xl + rounded-2xl + bg-slate-900/70）不应在登录页出现
    expect(container.innerHTML).not.toContain('max-w-5xl');
    expect(container.innerHTML).not.toContain('bg-slate-900');
    // 左右分栏与登录表单内容保留
    expect(screen.getByRole('heading', { name: /走回那年夏天/ })).toBeTruthy();
    expect(screen.getByRole('form', { name: '登录' })).toBeTruthy();
  });

  it('renders the authenticated view full-viewport without the old baseline shell', async () => {
    bootstrapMock.mockResolvedValue(authenticated);
    const { container } = render(<App />);

    const main = await screen.findByRole('main', { name: '游戏主界面' });
    expect(main.className).toContain('min-h-screen');
    expect(main.className).toContain('w-screen');
    expect(main.className).not.toContain('max-w');
    expect(container.innerHTML).not.toContain('PROJECT BASELINE');
    expect(container.innerHTML).not.toContain('工程底座已就绪');
    expect(container.innerHTML).not.toContain('max-w-5xl');
    expect(container.innerHTML).not.toContain('max-w-[1120px]');
    expect(container.innerHTML).not.toContain('bg-slate-900');
    // 已登录应直接进入对话面板（当前存档停在 node_library_01），且对话页为全视口布局
    expect(
      screen.getByText('公告栏上贴着一张褪色的社团招新海报。'),
    ).toBeTruthy();
    const dialogue = screen.getByRole('region', { name: '对话' });
    expect(dialogue.className).toContain('vn-page');
    expect(dialogue.className).not.toContain('rounded-[10px]');
    expect(dialogue.className).not.toContain('mt-6');
  });

  it('shows a readable session bootstrap error', async () => {
    bootstrapMock.mockRejectedValue(
      new ApiError(401, { code: 'UNAUTHENTICATED', message: '未登录' }),
    );

    render(<App />);

    expect(await screen.findByText('UNAUTHENTICATED: 未登录')).toBeTruthy();
  });

  it('shows backend health result after clicking the check button', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ status: 'ok', service: '3d-visual-novel-backend' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '检查后端连接' }));

    expect(await screen.findByText('后端已连接')).toBeTruthy();
    expect(screen.getByText('ok · 3d-visual-novel-backend')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/health',
      expect.objectContaining({ method: 'GET' }),
    );
  });
});

describe('App stage six preview', () => {
  it('loads the read-only campus layout and shows preview mode when authenticated without an active save', async () => {
    const authenticatedNoSave: SessionBootstrapResult = {
      session: {
        authenticated: true,
        user: { id: '1', username: 'demo_player', displayName: '演示玩家' },
        csrfCookieName: 'vn_csrf',
      },
      currentPlaythrough: { hasActivePlaythrough: false, playthrough: null },
    };
    bootstrapMock.mockResolvedValue(authenticatedNoSave);
    vi.mocked(fetchLocationLayout).mockResolvedValue({
      id: 'layout_campus_v1',
      locationId: 'loc_campus',
      layoutVersion: 1,
      schemaVersion: 1,
      compatibleFromVersion: 1,
      spawn: { x: 0, y: 0, z: 0, yaw: Math.PI },
      geometry: { buildings: [], colliders: [] },
      triggerZones: [],
      portals: [],
    });

    render(<App />);

    expect(await screen.findByText(/预览模式 · 交互已禁用；开始新游戏后可探索/)).toBeTruthy();
    expect(fetchLocationLayout).toHaveBeenCalledWith('loc_campus', expect.any(AbortSignal));
    expect(screen.getByText(/校园 · loc_campus/)).toBeTruthy();
    // 预览舞台全视口铺满，不再被居中容器包裹
    const main = screen.getByRole('main', { name: '游戏主界面' });
    expect(main.className).toContain('h-screen');
    expect(main.className).toContain('w-screen');
    expect(screen.getByTestId('roaming-stage').className).toContain('fixed');
    expect(main.className).not.toContain('max-w');
  });

  it('shows a readable preview load failure with a retry action', async () => {
    const authenticatedNoSave: SessionBootstrapResult = {
      session: {
        authenticated: true,
        user: { id: '1', username: 'demo_player', displayName: null },
        csrfCookieName: 'vn_csrf',
      },
      currentPlaythrough: { hasActivePlaythrough: false, playthrough: null },
    };
    bootstrapMock.mockResolvedValue(authenticatedNoSave);
    vi.mocked(fetchLocationLayout).mockRejectedValue(
      new ApiError(404, { code: 'LOCATION_NOT_FOUND', message: '地点不存在' }),
    );

    render(<App />);

    expect(await screen.findByText(/校园预览加载失败/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '重新加载预览' }));
    expect(fetchLocationLayout).toHaveBeenCalledTimes(2);
  });
});

describe('App stage six ended save flow', () => {
  it('shows the ending page first, then loads read-only preview after returning to lobby', async () => {
    const ended: SessionBootstrapResult = {
      session: {
        authenticated: true,
        user: { id: '1', username: 'demo_player', displayName: '演示玩家' },
        csrfCookieName: 'vn_csrf',
      },
      currentPlaythrough: {
        hasActivePlaythrough: false,
        playthrough: {
          playthroughId: '1',
          status: 'ended',
          version: 6,
          location: { id: 'loc_library', name: '图书馆', description: null },
          layout: {
            id: 'layout_library_v4',
            locationId: 'loc_library',
            layoutVersion: 4,
            schemaVersion: 1,
            compatibleFromVersion: 1,
            spawn: { x: 0, y: 0, z: 0, yaw: Math.PI },
            geometry: { buildings: [], colliders: [] },
            triggerZones: [],
            portals: [],
          },
          currentNodeId: null,
          endingNodeId: 'ending_library_true',
          endingType: 'true',
          visibleNode: {
            id: 'ending_library_true',
            nodeType: 'ending',
            endingType: 'true',
            speaker: null,
            text: '拼齐的字迹连成完整的地址与约定时分。',
          },
          visibleChoices: [],
          fragments: [],
          newFragmentIds: [],
        },
      },
    };
    bootstrapMock.mockResolvedValue(ended);
    vi.mocked(fetchLocationLayout).mockResolvedValue({
      id: 'layout_campus_v1',
      locationId: 'loc_campus',
      layoutVersion: 1,
      schemaVersion: 1,
      compatibleFromVersion: 1,
      spawn: { x: 0, y: 0, z: 0, yaw: Math.PI },
      geometry: { buildings: [], colliders: [] },
      triggerZones: [],
      portals: [],
    });

    render(<App />);

    expect(await screen.findByText('拼齐的字迹连成完整的地址与约定时分。')).toBeTruthy();
    expect(fetchLocationLayout).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '返回大厅' }));

    expect(
      await screen.findByText(/预览模式 · 交互已禁用；开始新游戏后可探索/),
    ).toBeTruthy();
    expect(fetchLocationLayout).toHaveBeenCalledWith('loc_campus', expect.any(AbortSignal));
    // 返回大厅后不应触发任何写请求（无 fetch 调用除只读布局以外的写方法）
    expect(vi.mocked(fetchLocationLayout)).toHaveBeenCalledTimes(1);
  });
});
