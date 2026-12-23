import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import type { PlaythroughState } from '../api/playthrough';
import { initialGameState, reduceGameState } from '../store/game-machine';
import { useGameStore } from '../store/useGameStore';

vi.mock('../api/auth', () => ({
  login: vi.fn(),
  logout: vi.fn(),
}));

vi.mock('../api/session-bootstrap', () => ({
  bootstrapSession: vi.fn(),
}));

vi.mock('../api/progress', () => ({
  fetchProgress: vi.fn(),
}));

vi.mock('../api/locations', () => ({
  fetchLocationLayout: vi.fn(),
}));

vi.mock('../api/playthrough', () => ({
  createPlaythrough: vi.fn(),
  enterLocation: vi.fn(),
  fetchCurrentPlaythrough: vi.fn(),
  interactTrigger: vi.fn(),
  submitChoice: vi.fn(),
}));

import { login as loginApi, logout as logoutApi } from '../api/auth';
import { fetchProgress, type PlaythroughProgress } from '../api/progress';
import { fetchLocationLayout } from '../api/locations';
import type { SceneLayout } from '../three/layout';
import { bootstrapSession } from '../api/session-bootstrap';
import {
  createPlaythrough,
  enterLocation as enterLocationApi,
  fetchCurrentPlaythrough,
  interactTrigger as interactTriggerApi,
  submitChoice as submitChoiceApi,
} from '../api/playthrough';

const session = {
  authenticated: true,
  user: { id: '1', username: 'demo_player', displayName: null },
  csrfCookieName: 'vn_csrf',
};

function makePlaythrough(
  overrides: Partial<PlaythroughState> = {},
): PlaythroughState {
  return {
    playthroughId: '1',
    status: 'active',
    version: 1,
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

function current(playthrough: PlaythroughState | null) {
  return {
    hasActivePlaythrough: playthrough?.status === 'active',
    playthrough,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  useGameStore.setState(initialGameState);
});

afterEach(() => {
  useGameStore.getState().reset();
});

describe('useGameStore', () => {
  it('bootstraps an unauthenticated session into the lobby', async () => {
    vi.mocked(bootstrapSession).mockResolvedValue({
      session: { authenticated: false, user: null, csrfCookieName: 'vn_csrf' },
      currentPlaythrough: null,
    });

    await useGameStore.getState().bootstrap();

    expect(useGameStore.getState()).toMatchObject({
      mode: 'lobby',
      loading: false,
      error: null,
    });
    expect(useGameStore.getState().session?.authenticated).toBe(false);
  });

  it('loads the progress gallery and records failures without clobbering the main error', async () => {
    useGameStore.setState({ session });
    vi.mocked(fetchProgress).mockResolvedValue({
      hasActivePlaythrough: false,
      playthroughId: null,
      status: null,
      currentLocationId: null,
      collectedFragmentCount: 0,
      totalFragmentCount: 0,
      fragments: [],
      locations: [],
    });

    await useGameStore.getState().loadProgress();
    expect(useGameStore.getState()).toMatchObject({
      progress: { hasActivePlaythrough: false },
      progressStatus: 'ready',
      progressError: null,
    });

    const mainError = {
      code: 'INVALID_STATE',
      message: '主流程错误',
      requestId: 'req-1',
      status: 422,
    };
    useGameStore.setState({ error: mainError });
    vi.mocked(fetchProgress).mockRejectedValue(
      new ApiError(409, {
        code: 'LAYOUT_INCOMPATIBLE',
        message: '存档布局版本不在当前兼容范围内',
        requestId: 'req-progress',
      }),
    );
    await useGameStore.getState().loadProgress();

    expect(useGameStore.getState().progressStatus).toBe('error');
    expect(useGameStore.getState().progressError).toMatchObject({
      code: 'LAYOUT_INCOMPATIBLE',
      message: '存档布局版本不在当前兼容范围内',
      requestId: 'req-progress',
    });
    // 主流程错误保持不变
    expect(useGameStore.getState().error).toEqual(mainError);
  });

  it('tracks loading status while the progress request is in flight', async () => {
    useGameStore.setState({ session });
    const deferred: { resolve: (value: PlaythroughProgress) => void } = {
      resolve: () => undefined,
    };
    vi.mocked(fetchProgress).mockReturnValue(
      new Promise<PlaythroughProgress>((resolve) => {
        deferred.resolve = resolve;
      }),
    );

    const pending = useGameStore.getState().loadProgress();
    expect(useGameStore.getState().progressStatus).toBe('loading');
    expect(useGameStore.getState().progressError).toBeNull();

    deferred.resolve({
      hasActivePlaythrough: false,
      playthroughId: null,
      status: null,
      currentLocationId: null,
      collectedFragmentCount: 0,
      totalFragmentCount: 0,
      fragments: [],
      locations: [],
    });
    await pending;
    expect(useGameStore.getState().progressStatus).toBe('ready');
  });

  it('clears the session when the progress endpoint returns 401', async () => {
    useGameStore.setState({ session });
    vi.mocked(fetchProgress).mockRejectedValue(
      new ApiError(401, { code: 'UNAUTHENTICATED', message: '未登录' }),
    );

    await useGameStore.getState().loadProgress();

    expect(useGameStore.getState().session).toBeNull();
    expect(useGameStore.getState().progressStatus).toBe('idle');
  });

  it('skips loading progress before login', async () => {
    await useGameStore.getState().loadProgress();

    expect(fetchProgress).not.toHaveBeenCalled();
    expect(useGameStore.getState().progress).toBeNull();
    expect(useGameStore.getState().progressStatus).toBe('idle');
  });

  it('logs in and derives dialogue mode from the current snapshot', async () => {
    const playthrough = makePlaythrough({
      version: 2,
      currentNodeId: 'node_library_01',
    });
    vi.mocked(loginApi).mockResolvedValue(session);
    vi.mocked(fetchCurrentPlaythrough).mockResolvedValue(current(playthrough));

    await useGameStore.getState().login('demo_player', 'secret');

    expect(loginApi).toHaveBeenCalledWith({
      username: 'demo_player',
      password: 'secret',
    });
    expect(useGameStore.getState()).toMatchObject({
      mode: 'dialogue',
      session,
      loading: false,
      error: null,
    });
  });

  it('starts a new game and enters roaming mode', async () => {
    const playthrough = makePlaythrough();
    vi.mocked(createPlaythrough).mockResolvedValue(playthrough);

    await useGameStore.getState().startNew();

    expect(createPlaythrough).toHaveBeenCalledTimes(1);
    expect(useGameStore.getState()).toMatchObject({
      mode: 'roaming',
      playthrough,
      loading: false,
    });
  });

  it('submits a choice with one idempotency key and clears it after success', async () => {
    const initial = makePlaythrough({
      version: 2,
      currentNodeId: 'node_library_01',
    });
    const next = makePlaythrough({ version: 3, currentNodeId: 'node_library_02' });
    useGameStore.setState({
      ...initialGameState,
      session,
      playthrough: initial,
      mode: 'dialogue',
    });
    vi.mocked(submitChoiceApi).mockResolvedValue(next);

    await useGameStore
      .getState()
      .submitChoice('node_library_01', 'choice_library_01_take');

    const request = vi.mocked(submitChoiceApi).mock.calls[0]?.[0];
    expect(request).toMatchObject({
      playthroughId: '1',
      nodeId: 'node_library_01',
      choiceId: 'choice_library_01_take',
      expectedVersion: 2,
    });
    expect(request?.idempotencyKey).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    expect(useGameStore.getState()).toMatchObject({
      mode: 'dialogue',
      playthrough: next,
      pendingChoice: null,
      loading: false,
    });
  });

  it('keeps the pending choice for a network retry and reuses the same key', async () => {
    const initial = makePlaythrough({
      version: 2,
      currentNodeId: 'node_library_01',
    });
    useGameStore.setState({
      ...initialGameState,
      session,
      playthrough: initial,
      mode: 'dialogue',
    });
    vi.mocked(submitChoiceApi)
      .mockRejectedValueOnce(
        new ApiError(0, { code: 'NETWORK_ERROR', message: '网络失败' }),
      )
      .mockResolvedValueOnce(makePlaythrough({ version: 3 }));

    await useGameStore
      .getState()
      .submitChoice('node_library_01', 'choice_library_01_take');
    const pendingChoice = useGameStore.getState().pendingChoice;
    expect(pendingChoice).not.toBeNull();
    expect(useGameStore.getState().error?.code).toBe('NETWORK_ERROR');

    await useGameStore.getState().retryPendingChoice();

    expect(vi.mocked(submitChoiceApi).mock.calls[1]?.[0]).toEqual(pendingChoice);
    expect(useGameStore.getState().pendingChoice).toBeNull();
    expect(useGameStore.getState().error).toBeNull();
  });

  it('refetches the current snapshot after a 409 choice conflict', async () => {
    const initial = makePlaythrough({
      version: 2,
      currentNodeId: 'node_library_01',
    });
    const refreshed = makePlaythrough({ version: 3, currentNodeId: 'node_library_02' });
    useGameStore.setState({
      ...initialGameState,
      session,
      playthrough: initial,
      mode: 'dialogue',
    });
    vi.mocked(submitChoiceApi).mockRejectedValue(
      new ApiError(409, { code: 'VERSION_CONFLICT', message: '版本冲突' }),
    );
    vi.mocked(fetchCurrentPlaythrough).mockResolvedValue(current(refreshed));

    await useGameStore
      .getState()
      .submitChoice('node_library_01', 'choice_library_01_take');

    expect(fetchCurrentPlaythrough).toHaveBeenCalledTimes(1);
    expect(useGameStore.getState()).toMatchObject({
      mode: 'dialogue',
      playthrough: refreshed,
      pendingChoice: null,
      error: null,
    });
  });

  it('clears the session and returns to the lobby on 401', async () => {
    useGameStore.setState({
      ...initialGameState,
      session,
      playthrough: makePlaythrough(),
      mode: 'roaming',
    });
    vi.mocked(logoutApi).mockRejectedValue(
      new ApiError(401, { code: 'UNAUTHENTICATED', message: '未登录' }),
    );

    await useGameStore.getState().logout();

    expect(useGameStore.getState()).toMatchObject({
      mode: 'lobby',
      session: null,
      playthrough: null,
      error: { code: 'UNAUTHENTICATED', status: 401 },
    });
  });

  it('shows a completed trigger node as a dismissible dialogue notice', async () => {
    const completedNode = {
      id: 'node_library_done',
      nodeType: 'completed' as const,
      endingType: null,
      speaker: null,
      text: '公告栏已经查看过了',
    };
    const response = makePlaythrough({ visibleNode: completedNode });
    useGameStore.setState({
      ...initialGameState,
      session,
      playthrough: makePlaythrough(),
      mode: 'roaming',
    });
    vi.mocked(interactTriggerApi).mockResolvedValue(response);

    await useGameStore.getState().interactTrigger('zone_library_notice');

    expect(useGameStore.getState()).toMatchObject({
      mode: 'dialogue',
      completedNotice: completedNode,
    });
    useGameStore.getState().dismissCompletedNotice();
    expect(useGameStore.getState()).toMatchObject({
      mode: 'roaming',
      completedNotice: null,
    });
  });

  it('uses the current version for enter-location requests', async () => {
    const initial = makePlaythrough({ version: 4 });
    const next = makePlaythrough({ version: 5 });
    useGameStore.setState({
      ...initialGameState,
      session,
      playthrough: initial,
      mode: 'roaming',
    });
    vi.mocked(enterLocationApi).mockResolvedValue(next);

    await useGameStore.getState().enterLocation('loc_library');

    expect(enterLocationApi).toHaveBeenCalledWith({
      playthroughId: '1',
      locationId: 'loc_library',
      expectedVersion: 4,
    });
    expect(useGameStore.getState().playthrough).toEqual(next);
  });

  it('refetches the current snapshot after a 409 trigger conflict', async () => {
    const initial = makePlaythrough({ version: 1 });
    const refreshed = makePlaythrough({ version: 2 });
    useGameStore.setState({
      ...initialGameState,
      session,
      playthrough: initial,
      mode: 'roaming',
    });
    vi.mocked(interactTriggerApi).mockRejectedValue(
      new ApiError(409, { code: 'VERSION_CONFLICT', message: '版本冲突' }),
    );
    vi.mocked(fetchCurrentPlaythrough).mockResolvedValue(current(refreshed));

    await useGameStore.getState().interactTrigger('zone_library_notice');

    expect(fetchCurrentPlaythrough).toHaveBeenCalledTimes(1);
    expect(useGameStore.getState()).toMatchObject({
      mode: 'roaming',
      playthrough: refreshed,
      error: null,
      loading: false,
    });
  });

  it('shows a readable error and keeps the snapshot when a choice is rejected as illegal', async () => {
    const initial = makePlaythrough({
      version: 2,
      currentNodeId: 'node_library_01',
    });
    useGameStore.setState({
      ...initialGameState,
      session,
      playthrough: initial,
      mode: 'dialogue',
    });
    vi.mocked(submitChoiceApi).mockRejectedValue(
      new ApiError(422, {
        code: 'ILLEGAL_CHOICE',
        message: '选项不属于当前节点',
        requestId: 'req-illegal',
      }),
    );

    await useGameStore
      .getState()
      .submitChoice('node_library_01', 'choice_building_bb_01_read');

    expect(useGameStore.getState()).toMatchObject({
      mode: 'dialogue',
      playthrough: initial,
      pendingChoice: null,
      loading: false,
      error: {
        code: 'ILLEGAL_CHOICE',
        message: '选项不属于当前节点',
        requestId: 'req-illegal',
        status: 422,
      },
    });
  });

  it('keeps the session when returning to the lobby from an ending', () => {
    useGameStore.setState({
      ...initialGameState,
      session,
      playthrough: makePlaythrough({
        status: 'ended',
        endingNodeId: 'ending_library_true',
      }),
      mode: 'ending',
    });

    useGameStore.getState().returnToLobby();

    expect(useGameStore.getState()).toMatchObject({
      mode: 'lobby',
      session,
      playthrough: null,
      completedNotice: null,
      error: null,
    });
  });

  it('aborts a bootstrap request without leaving an error or loading state', async () => {
    const controller = new AbortController();
    vi.mocked(bootstrapSession).mockImplementation(
      (signal?: AbortSignal) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            reject(new ApiError(0, { code: 'REQUEST_ABORTED', message: '请求已取消' }));
          });
        }),
    );

    const pending = useGameStore.getState().bootstrap(controller.signal);
    controller.abort();
    await pending;

    expect(useGameStore.getState()).toMatchObject({
      error: null,
      loading: false,
      session: null,
      mode: 'lobby',
    });
  });
});

function previewLayout(): SceneLayout {
  return {
    id: 'layout_campus_v1',
    locationId: 'loc_campus',
    layoutVersion: 1,
    schemaVersion: 1,
    compatibleFromVersion: 1,
    spawn: { x: 0, y: 0, z: 0, yaw: Math.PI },
    geometry: { buildings: [], colliders: [] },
    triggerZones: [
      {
        id: 'zone_campus_notice',
        bounds: { minX: 3, minY: 0, minZ: 4, maxX: 9, maxY: 2, maxZ: 7 },
        prompt: '查看校园公告栏',
        entryNodeId: 'node_campus_notice_01',
        completedNodeId: 'node_campus_notice_done',
      },
    ],
    portals: [
      {
        id: 'portal_campus_library',
        bounds: { minX: -15, minY: 0, minZ: 8.4, maxX: -11, maxY: 2.2, maxZ: 10 },
        prompt: '进入图书馆',
        targetLocationId: 'loc_library',
      },
    ],
  };
}

describe('useGameStore preview sub-state (stage six)', () => {
  it('loads the read-only campus layout when there is no active playthrough', async () => {
    useGameStore.setState({ session, playthrough: null });
    vi.mocked(fetchLocationLayout).mockResolvedValue(previewLayout());

    await useGameStore.getState().loadPreview();

    expect(fetchLocationLayout).toHaveBeenCalledWith('loc_campus', undefined);
    expect(useGameStore.getState()).toMatchObject({
      preview: { locationId: 'loc_campus' },
      previewStatus: 'ready',
      previewError: null,
    });
    expect(useGameStore.getState().preview?.layout.id).toBe('layout_campus_v1');
  });

  it('treats an ended playthrough as no active save and loads the preview', async () => {
    useGameStore.setState({
      session,
      playthrough: makePlaythrough({
        status: 'ended',
        endingNodeId: 'ending_library_true',
        endingType: 'true',
      }),
      mode: 'ending',
    });
    vi.mocked(fetchLocationLayout).mockResolvedValue(previewLayout());

    await useGameStore.getState().loadPreview();

    expect(fetchLocationLayout).toHaveBeenCalledTimes(1);
    expect(useGameStore.getState().previewStatus).toBe('ready');
  });

  it('does not fetch the preview when an active playthrough exists', async () => {
    useGameStore.setState({ session, playthrough: makePlaythrough() });

    await useGameStore.getState().loadPreview();

    expect(fetchLocationLayout).not.toHaveBeenCalled();
    expect(useGameStore.getState().preview).toBeNull();
  });

  it('blocks write actions in preview mode and never calls write APIs', async () => {
    useGameStore.setState({
      session,
      playthrough: null,
      preview: { locationId: 'loc_campus', layout: previewLayout() },
      previewStatus: 'ready',
    });

    await useGameStore.getState().enterLocation('loc_library');
    await useGameStore.getState().interactTrigger('zone_campus_notice');
    await useGameStore.getState().submitChoice('node_campus_notice_01', 'choice_campus_notice_01_ok');

    expect(enterLocationApi).not.toHaveBeenCalled();
    expect(interactTriggerApi).not.toHaveBeenCalled();
    expect(submitChoiceApi).not.toHaveBeenCalled();
    expect(useGameStore.getState().error?.code).toBe('INVALID_STATE');
  });

  it('clears the preview sub-state once a new game starts', async () => {
    useGameStore.setState({
      session,
      playthrough: null,
      preview: { locationId: 'loc_campus', layout: previewLayout() },
      previewStatus: 'ready',
    });
    const created = makePlaythrough({
      location: { id: 'loc_campus', name: '校园', description: null },
    });
    vi.mocked(createPlaythrough).mockResolvedValue(created);

    await useGameStore.getState().startNew();

    expect(useGameStore.getState()).toMatchObject({
      mode: 'roaming',
      playthrough: created,
      preview: null,
      previewStatus: 'idle',
    });
  });

  it('records a preview load failure without clobbering the main error', async () => {
    useGameStore.setState({ session, playthrough: null });
    vi.mocked(fetchLocationLayout).mockRejectedValue(
      new ApiError(404, { code: 'LOCATION_NOT_FOUND', message: '地点不存在' }),
    );

    await useGameStore.getState().loadPreview();

    expect(useGameStore.getState()).toMatchObject({
      previewStatus: 'error',
      preview: null,
      error: null,
    });
    expect(useGameStore.getState().previewError).toMatchObject({
      code: 'LOCATION_NOT_FOUND',
      status: 404,
    });
  });
});

describe('useGameStore preview race conditions (stage six review)', () => {
  it('allows write actions after refreshCurrent resolves an active snapshot from preview', async () => {
    const active = makePlaythrough({ version: 2 });
    useGameStore.setState({
      ...initialGameState,
      session,
      playthrough: null,
      preview: { locationId: 'loc_campus', layout: previewLayout() },
      previewStatus: 'ready',
    });
    vi.mocked(fetchCurrentPlaythrough).mockResolvedValue(current(active));
    vi.mocked(enterLocationApi).mockResolvedValue(makePlaythrough({ version: 3 }));

    await useGameStore.getState().refreshCurrent();
    expect(useGameStore.getState()).toMatchObject({
      mode: 'roaming',
      preview: null,
      previewStatus: 'idle',
    });

    await useGameStore.getState().enterLocation('loc_library');
    expect(enterLocationApi).toHaveBeenCalledWith({
      playthroughId: '1',
      locationId: 'loc_library',
      expectedVersion: 2,
    });

    vi.mocked(interactTriggerApi).mockResolvedValue(makePlaythrough({ version: 4 }));
    await useGameStore.getState().interactTrigger('zone_library_notice');
    expect(interactTriggerApi).toHaveBeenCalledTimes(1);

    vi.mocked(submitChoiceApi).mockResolvedValue(
      makePlaythrough({ version: 5, currentNodeId: 'node_library_02' }),
    );
    await useGameStore
      .getState()
      .submitChoice('node_library_01', 'choice_library_01_take');
    expect(submitChoiceApi).toHaveBeenCalledTimes(1);
    expect(useGameStore.getState().error).toBeNull();
  });

  it('does not let a delayed preview response overwrite an active snapshot', async () => {
    let resolvePreview: (layout: SceneLayout) => void = () => undefined;
    useGameStore.setState({ session, playthrough: null });
    vi.mocked(fetchLocationLayout).mockReturnValue(
      new Promise<SceneLayout>((resolve) => {
        resolvePreview = resolve;
      }),
    );

    const pending = useGameStore.getState().loadPreview();
    // 加载中开始新游戏：active 快照生效
    const active = makePlaythrough({ version: 1 });
    vi.mocked(createPlaythrough).mockResolvedValue(active);
    await useGameStore.getState().startNew();
    expect(useGameStore.getState()).toMatchObject({
      mode: 'roaming',
      playthrough: active,
    });

    resolvePreview(previewLayout());
    await pending;

    expect(useGameStore.getState()).toMatchObject({
      preview: null,
      previewStatus: 'idle',
    });

    // 写操作仍可用
    vi.mocked(enterLocationApi).mockResolvedValue(makePlaythrough({ version: 2 }));
    await useGameStore.getState().enterLocation('loc_library');
    expect(enterLocationApi).toHaveBeenCalledTimes(1);
  });

  it('ignores PREVIEW_LOADED when an active snapshot is already loaded', () => {
    const active = makePlaythrough();
    const loaded = reduceGameState(
      {
        ...initialGameState,
        session,
        playthrough: active,
        mode: 'roaming',
      },
      {
        type: 'PREVIEW_LOADED',
        preview: { locationId: 'loc_campus', layout: previewLayout() },
      },
    );
    expect(loaded.preview).toBeNull();
    expect(loaded.previewStatus).toBe('idle');
  });

  it('does not dispatch PREVIEW_FAILED when the request was aborted', async () => {
    useGameStore.setState({ session, playthrough: null });
    vi.mocked(fetchLocationLayout).mockRejectedValue(
      new ApiError(0, { code: 'REQUEST_ABORTED', message: '请求已取消' }),
    );
    const controller = new AbortController();
    controller.abort();
    await useGameStore.getState().loadPreview(controller.signal);
    expect(useGameStore.getState()).toMatchObject({
      previewStatus: 'idle',
      previewError: null,
      error: null,
    });
  });
});
