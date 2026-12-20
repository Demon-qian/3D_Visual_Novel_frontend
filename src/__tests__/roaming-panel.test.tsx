import { StrictMode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { RoamingPanel } from '../components/RoamingPanel';
import type { PlaythroughState } from '../api/playthrough';
import type { RendererLike } from '../three/roaming-controller';
import { useGameStore } from '../store/useGameStore';
import { makeLayout } from './layout-fixture';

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
  // 地点列表默认离线失败（只隐藏切换入口），需要时在用例内覆盖 fetch
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
});

afterEach(() => {
  cleanup();
  useGameStore.getState().reset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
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

  it('lists other locations and switches with enterLocation', async () => {
    const enterLocation = vi.fn().mockResolvedValue(undefined);
    useGameStore.setState({ enterLocation });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve([
          { id: 'loc_library', name: '图书馆', description: null },
          { id: 'loc_old_building', name: '旧教学楼', description: null },
        ]),
      }),
    );
    setRoamingState();

    render(<RoamingPanel createRenderer={createFakeRenderer} />);

    const switchButton = await screen.findByRole('button', { name: '旧教学楼' });
    expect(screen.queryByRole('button', { name: '图书馆' })).toBeNull();
    fireEvent.click(switchButton);

    expect(enterLocation).toHaveBeenCalledWith('loc_old_building');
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
