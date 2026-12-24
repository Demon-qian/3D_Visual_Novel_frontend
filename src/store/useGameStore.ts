import { create } from 'zustand';
import { ApiError } from '../api/client';
import { login as loginApi, logout as logoutApi } from '../api/auth';
import {
  createPlaythrough,
  enterLocation as enterLocationApi,
  fetchCurrentPlaythrough,
  interactTrigger as interactTriggerApi,
  submitChoice as submitChoiceApi,
} from '../api/playthrough';
import { fetchProgress } from '../api/progress';
import { fetchLocationLayout } from '../api/locations';
import { bootstrapSession } from '../api/session-bootstrap';
import { audioManager } from '../audio/audio-manager';
import {
  initialGameState,
  reduceGameState,
  type GameError,
  type GameEvent,
  type GameState,
  type PendingChoice,
} from './game-machine';

export interface GameStore extends GameState {
  bootstrap: (signal?: AbortSignal) => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshCurrent: () => Promise<void>;
  loadProgress: () => Promise<void>;
  loadPreview: (signal?: AbortSignal) => Promise<void>;
  startNew: () => Promise<void>;
  enterLocation: (locationId: string) => Promise<void>;
  interactTrigger: (triggerId: string) => Promise<void>;
  submitChoice: (nodeId: string, choiceId: string) => Promise<void>;
  retryPendingChoice: () => Promise<void>;
  returnToLobby: () => void;
  dismissCompletedNotice: () => void;
  clearError: () => void;
  reset: () => void;
}

function toGameError(error: unknown): GameError {
  if (error instanceof ApiError) {
    return {
      code: error.code,
      message: error.message,
      requestId: error.requestId,
      status: error.status,
    };
  }
  return {
    code: 'NETWORK_ERROR',
    message: error instanceof Error ? error.message : '网络请求失败',
    requestId: null,
    status: 0,
  };
}

function createIdempotencyKey(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }
  return `choice_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function isRetryableChoiceError(error: GameError): boolean {
  return error.status === 0 || error.status >= 500;
}

function noPlaythroughError(): ApiError {
  return new ApiError(422, {
    code: 'INVALID_STATE',
    message: '当前没有进行中的游戏',
  });
}

export const PREVIEW_LOCATION_ID = 'loc_campus';

export const useGameStore = create<GameStore>((set, get) => {
  const dispatch = (event: GameEvent): void => {
    set((state) => reduceGameState(state, event));
  };

  const fail = (error: unknown, clearPending = false): void => {
    const gameError = toGameError(error);
    if (gameError.status === 401) {
      dispatch({ type: 'SESSION_CLEARED' });
    } else if (clearPending) {
      dispatch({ type: 'CHOICE_CLEARED' });
    }
    dispatch({ type: 'ERROR', error: gameError });
  };

  const refreshCurrent = async (): Promise<void> => {
    dispatch({ type: 'LOADING', loading: true });
    try {
      const current = await fetchCurrentPlaythrough();
      dispatch({ type: 'CURRENT_LOADED', currentPlaythrough: current });
    } catch (error) {
      fail(error);
    }
  };

  const executeChoice = async (pendingChoice: PendingChoice): Promise<void> => {
    try {
      const playthrough = await submitChoiceApi(pendingChoice);
      dispatch({ type: 'SNAPSHOT_LOADED', playthrough });
      audioManager.playCue('dialogue_advance');
      if (playthrough.newFragmentIds.length > 0) {
        audioManager.playCue('fragment');
      }
    } catch (error) {
      const gameError = toGameError(error);
      if (gameError.status === 409) {
        dispatch({ type: 'CHOICE_CLEARED' });
        await refreshCurrent();
        return;
      }
      if (gameError.status === 401) {
        dispatch({ type: 'CHOICE_CLEARED' });
        fail(error);
        return;
      }
      if (isRetryableChoiceError(gameError)) {
        dispatch({ type: 'ERROR', error: gameError });
        return;
      }
      fail(error, true);
    }
  };

  let bootstrapSequence = 0;

  return {
    ...initialGameState,

    bootstrap: async (signal): Promise<void> => {
      const sequence = ++bootstrapSequence;
      dispatch({ type: 'LOADING', loading: true });
      try {
        const result = await bootstrapSession(signal);
        if (sequence !== bootstrapSequence) {
          return;
        }
        dispatch({
          type: 'SESSION_LOADED',
          session: result.session,
          currentPlaythrough: result.currentPlaythrough,
        });
      } catch (error) {
        if (signal?.aborted || sequence !== bootstrapSequence) {
          if (sequence === bootstrapSequence) {
            dispatch({ type: 'LOADING', loading: false });
          }
          return;
        }
        fail(error);
      }
    },

    login: async (username, password): Promise<void> => {
      dispatch({ type: 'LOADING', loading: true });
      try {
        const session = await loginApi({ username, password });
        try {
          const current = await fetchCurrentPlaythrough();
          dispatch({
            type: 'SESSION_LOADED',
            session,
            currentPlaythrough: current,
          });
        } catch (error) {
          dispatch({
            type: 'SESSION_LOADED',
            session,
            currentPlaythrough: null,
          });
          fail(error);
        }
      } catch (error) {
        fail(error);
      }
    },

    logout: async (): Promise<void> => {
      dispatch({ type: 'LOADING', loading: true });
      try {
        await logoutApi();
        dispatch({ type: 'SESSION_CLEARED' });
        audioManager.close();
      } catch (error) {
        fail(error);
      }
    },

    refreshCurrent,

    loadProgress: async (): Promise<void> => {
      if (!get().session?.authenticated) {
        return;
      }
      dispatch({ type: 'PROGRESS_LOADING' });
      try {
        const progress = await fetchProgress();
        dispatch({ type: 'PROGRESS_LOADED', progress });
      } catch (error) {
        const gameError = toGameError(error);
        if (gameError.status === 401) {
          // 会话失效交给统一流程处理，图鉴不再保留旧数据
          dispatch({ type: 'SESSION_CLEARED' });
          return;
        }
        // 图鉴失败只进入 progressStatus/progressError，不覆盖主流程 error
        dispatch({ type: 'PROGRESS_FAILED', error: gameError });
      }
    },

    /**
     * 阶段六：未开局（无 active 存档，含 ended）时只读预加载校园当前布局。
     * 只调用只读 GET /api/locations/:locationId/layout，不创建 playthrough、不写 checkpoint。
     */
    loadPreview: async (signal): Promise<void> => {
      const { session, playthrough, previewStatus } = get();
      if (!session?.authenticated || playthrough?.status === 'active') {
        return;
      }
      if (previewStatus === 'loading' || previewStatus === 'ready') {
        return;
      }
      dispatch({ type: 'PREVIEW_LOADING' });
      try {
        const layout = await fetchLocationLayout(PREVIEW_LOCATION_ID, signal);
        // await 后二次校验：加载中可能已开始新游戏/继续游戏/退出登录或已卸载
        if (signal?.aborted) {
          dispatch({ type: 'PREVIEW_CANCELLED' });
          return;
        }
        const current = get();
        if (
          current.session?.authenticated !== true ||
          current.playthrough?.status === 'active'
        ) {
          return;
        }
        dispatch({
          type: 'PREVIEW_LOADED',
          preview: { locationId: PREVIEW_LOCATION_ID, layout },
        });
      } catch (error) {
        if (signal?.aborted) {
          dispatch({ type: 'PREVIEW_CANCELLED' });
          return;
        }
        const gameError = toGameError(error);
        if (gameError.status === 401) {
          dispatch({ type: 'SESSION_CLEARED' });
          return;
        }
        if (get().playthrough?.status === 'active') {
          return;
        }
        dispatch({ type: 'PREVIEW_FAILED', error: gameError });
      }
    },

    startNew: async (): Promise<void> => {
      dispatch({ type: 'LOADING', loading: true });
      try {
        const playthrough = await createPlaythrough();
        dispatch({ type: 'SNAPSHOT_LOADED', playthrough });
        audioManager.unlock();
      } catch (error) {
        if (toGameError(error).status === 409) {
          await refreshCurrent();
          return;
        }
        fail(error);
      }
    },

    enterLocation: async (locationId): Promise<void> => {
      const playthrough = get().playthrough;
      // 只读预览态（未开局或 ended）禁止写接口；开始新游戏后 preview 自动清除
      if (!playthrough || get().preview !== null || playthrough.status !== 'active') {
        fail(noPlaythroughError());
        return;
      }
      dispatch({ type: 'LOADING', loading: true });
      try {
        const next = await enterLocationApi({
          playthroughId: playthrough.playthroughId,
          locationId,
          expectedVersion: playthrough.version,
        });
        dispatch({ type: 'SNAPSHOT_LOADED', playthrough: next });
        audioManager.playCue('door');
      } catch (error) {
        if (toGameError(error).status === 409) {
          await refreshCurrent();
          return;
        }
        fail(error);
      }
    },

    interactTrigger: async (triggerId): Promise<void> => {
      const playthrough = get().playthrough;
      if (!playthrough || get().preview !== null || playthrough.status !== 'active') {
        fail(noPlaythroughError());
        return;
      }
      dispatch({ type: 'LOADING', loading: true });
      try {
        const next = await interactTriggerApi(triggerId, {
          playthroughId: playthrough.playthroughId,
          expectedVersion: playthrough.version,
        });
        dispatch({ type: 'SNAPSHOT_LOADED', playthrough: next });
      } catch (error) {
        if (toGameError(error).status === 409) {
          await refreshCurrent();
          return;
        }
        fail(error);
      }
    },

    submitChoice: async (nodeId, choiceId): Promise<void> => {
      audioManager.playCue('ui_click');
      const playthrough = get().playthrough;
      if (!playthrough || get().preview !== null || playthrough.status !== 'active') {
        fail(noPlaythroughError());
        return;
      }
      const existing = get().pendingChoice;
      const pendingChoice: PendingChoice =
        existing &&
        existing.playthroughId === playthrough.playthroughId &&
        existing.nodeId === nodeId &&
        existing.choiceId === choiceId
          ? existing
          : {
              playthroughId: playthrough.playthroughId,
              nodeId,
              choiceId,
              expectedVersion: playthrough.version,
              idempotencyKey: createIdempotencyKey(),
            };
      dispatch({ type: 'CHOICE_PENDING', pendingChoice });
      await executeChoice(pendingChoice);
    },

    retryPendingChoice: async (): Promise<void> => {
      const pendingChoice = get().pendingChoice;
      if (!pendingChoice) {
        return;
      }
      dispatch({ type: 'CHOICE_PENDING', pendingChoice });
      await executeChoice(pendingChoice);
    },

    returnToLobby: (): void => {
      const session = get().session;
      if (session) {
        dispatch({
          type: 'SESSION_LOADED',
          session,
          currentPlaythrough: null,
        });
        void get().loadProgress();
      } else {
        dispatch({ type: 'SESSION_CLEARED' });
      }
    },

    dismissCompletedNotice: (): void => {
      dispatch({ type: 'NOTICE_DISMISSED' });
    },

    clearError: (): void => {
      dispatch({ type: 'ERROR', error: null });
    },

    reset: (): void => {
      set(initialGameState);
    },
  };
});
