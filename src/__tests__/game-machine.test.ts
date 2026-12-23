import { describe, expect, it } from 'vitest';
import type { PlaythroughState } from '../api/playthrough';
import {
  completedNoticeOf,
  deriveMode,
  initialGameState,
  reduceGameState,
  type GameState,
} from '../store/game-machine';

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

const current = (playthrough: PlaythroughState | null) => ({
  hasActivePlaythrough: playthrough?.status === 'active',
  playthrough,
});

describe('game machine', () => {
  it('derives modes only from the server snapshot', () => {
    expect(deriveMode(null, null)).toBe('lobby');
    expect(deriveMode(makePlaythrough(), null)).toBe('roaming');
    expect(
      deriveMode(makePlaythrough({ currentNodeId: 'node_library_01' }), null),
    ).toBe('dialogue');
    expect(
      deriveMode(
        makePlaythrough({
          status: 'ended',
          endingNodeId: 'ending_library_true',
          endingType: 'true',
        }),
        null,
      ),
    ).toBe('ending');
  });

  it('treats a completed trigger node as a read-only dialogue notice', () => {
    const completedNode = {
      id: 'node_library_done',
      nodeType: 'completed' as const,
      endingType: null,
      speaker: null,
      text: '公告栏已经查看过了',
    };
    const playthrough = makePlaythrough({ visibleNode: completedNode });
    const notice = completedNoticeOf(playthrough);

    expect(notice).toEqual(completedNode);
    expect(deriveMode(playthrough, notice)).toBe('dialogue');

    const loaded = reduceGameState(initialGameState, {
      type: 'SNAPSHOT_LOADED',
      playthrough,
    });
    expect(loaded.mode).toBe('dialogue');
    expect(loaded.completedNotice).toEqual(completedNode);

    const dismissed = reduceGameState(loaded, { type: 'NOTICE_DISMISSED' });
    expect(dismissed.mode).toBe('roaming');
    expect(dismissed.completedNotice).toBeNull();
  });

  it('loads a session and derives the current mode', () => {
    const state = reduceGameState(initialGameState, {
      type: 'SESSION_LOADED',
      session,
      currentPlaythrough: current(
        makePlaythrough({ currentNodeId: 'node_library_01' }),
      ),
    });

    expect(state).toMatchObject({
      mode: 'dialogue',
      session,
      loading: false,
      error: null,
      pendingChoice: null,
    });
    expect(state.playthrough?.currentNodeId).toBe('node_library_01');
  });

  it('clears session state and keeps errors visible', () => {
    const loaded: GameState = reduceGameState(initialGameState, {
      type: 'SESSION_LOADED',
      session,
      currentPlaythrough: current(makePlaythrough()),
    });
    const withError = reduceGameState(loaded, {
      type: 'ERROR',
      error: { code: 'NETWORK_ERROR', message: '网络失败', requestId: null, status: 0 },
    });

    expect(withError.error?.code).toBe('NETWORK_ERROR');
    expect(withError.loading).toBe(false);

    const cleared = reduceGameState(withError, { type: 'SESSION_CLEARED' });
    expect(cleared).toEqual(initialGameState);
  });

  it('tracks a pending choice until it is cleared or replaced by a snapshot', () => {
    const pendingChoice = {
      playthroughId: '1',
      nodeId: 'node_library_01',
      choiceId: 'choice_library_01_take',
      expectedVersion: 2,
      idempotencyKey: 'key-0001',
    };
    const pending = reduceGameState(initialGameState, {
      type: 'CHOICE_PENDING',
      pendingChoice,
    });
    expect(pending).toMatchObject({ pendingChoice, loading: true, error: null });

    const cleared = reduceGameState(pending, { type: 'CHOICE_CLEARED' });
    expect(cleared.pendingChoice).toBeNull();

    const snapshot = reduceGameState(pending, {
      type: 'SNAPSHOT_LOADED',
      playthrough: makePlaythrough({ version: 3 }),
    });
    expect(snapshot.pendingChoice).toBeNull();
    expect(snapshot.loading).toBe(false);
  });
});
