import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { ApiError } from '../api/client';
import {
  bootstrapSession,
  type SessionBootstrapResult,
} from '../api/session-bootstrap';
import { useAppStore } from '../store/useAppStore';
import { useGameStore } from '../store/useGameStore';

vi.mock('../api/session-bootstrap', () => ({
  bootstrapSession: vi.fn(),
}));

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
        triggerZones: [],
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
  bootstrapMock.mockResolvedValue(unauthenticated);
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

  it('shows the authenticated user and current playthrough summary', async () => {
    bootstrapMock.mockResolvedValue(authenticated);

    render(<App />);

    expect(await screen.findByText('会话恢复：已登录：demo_player')).toBeTruthy();
    expect(
      screen.getByText('当前进度：进行中 · loc_library · version 2 · 节点 node_library_01'),
    ).toBeTruthy();
  });

  it('shows a readable session bootstrap error', async () => {
    bootstrapMock.mockRejectedValue(
      new ApiError(401, { code: 'UNAUTHENTICATED', message: '未登录' }),
    );

    render(<App />);

    expect(await screen.findByText('会话恢复失败：UNAUTHENTICATED: 未登录')).toBeTruthy();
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
