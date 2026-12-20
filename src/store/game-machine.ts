import type { SessionResponse } from '../api/auth';
import type {
  CurrentPlaythroughResponse,
  PlaythroughState,
} from '../api/playthrough';
import type { PlaythroughProgress } from '../api/progress';

export type GameMode = 'lobby' | 'roaming' | 'dialogue' | 'ending';

export interface GameError {
  code: string;
  message: string;
  requestId: string | null;
  status: number;
}

export interface PendingChoice {
  playthroughId: string;
  nodeId: string;
  choiceId: string;
  expectedVersion: number;
  idempotencyKey: string;
}

export type VisibleNode = NonNullable<PlaythroughState['visibleNode']>;

export type ProgressStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface GameState {
  mode: GameMode;
  session: SessionResponse | null;
  playthrough: PlaythroughState | null;
  completedNotice: VisibleNode | null;
  pendingChoice: PendingChoice | null;
  error: GameError | null;
  loading: boolean;
  progress: PlaythroughProgress | null;
  progressStatus: ProgressStatus;
  progressError: GameError | null;
}

export type GameEvent =
  | { type: 'LOADING'; loading: boolean }
  | {
      type: 'SESSION_LOADED';
      session: SessionResponse;
      currentPlaythrough: CurrentPlaythroughResponse | null;
    }
  | { type: 'CURRENT_LOADED'; currentPlaythrough: CurrentPlaythroughResponse }
  | { type: 'SNAPSHOT_LOADED'; playthrough: PlaythroughState }
  | { type: 'SESSION_CLEARED' }
  | { type: 'ERROR'; error: GameError | null }
  | { type: 'CHOICE_PENDING'; pendingChoice: PendingChoice }
  | { type: 'CHOICE_CLEARED' }
  | { type: 'PROGRESS_LOADING' }
  | { type: 'PROGRESS_LOADED'; progress: PlaythroughProgress }
  | { type: 'PROGRESS_FAILED'; error: GameError }
  | { type: 'NOTICE_DISMISSED' };

export const initialGameState: GameState = {
  mode: 'lobby',
  session: null,
  playthrough: null,
  completedNotice: null,
  pendingChoice: null,
  error: null,
  loading: false,
  progress: null,
  progressStatus: 'idle',
  progressError: null,
};

export function completedNoticeOf(
  playthrough: PlaythroughState | null,
): VisibleNode | null {
  const visibleNode = playthrough?.visibleNode ?? null;
  return visibleNode?.nodeType === 'completed' ? visibleNode : null;
}

/**
 * 模式只由服务端快照推导；前端不根据选项、碎片或节点 ID 计算剧情状态。
 */
export function deriveMode(
  playthrough: PlaythroughState | null,
  completedNotice: VisibleNode | null,
): GameMode {
  if (!playthrough) {
    return 'lobby';
  }
  if (playthrough.status === 'ended') {
    return 'ending';
  }
  if (completedNotice || playthrough.currentNodeId !== null) {
    return 'dialogue';
  }
  return 'roaming';
}

export function reduceGameState(state: GameState, event: GameEvent): GameState {
  switch (event.type) {
    case 'LOADING':
      return { ...state, loading: event.loading };
    case 'SESSION_LOADED': {
      const playthrough = event.currentPlaythrough?.playthrough ?? null;
      const completedNotice = completedNoticeOf(playthrough);
      return {
        ...state,
        mode: deriveMode(playthrough, completedNotice),
        session: event.session,
        playthrough,
        completedNotice,
        pendingChoice: null,
        error: null,
        loading: false,
      };
    }
    case 'CURRENT_LOADED': {
      const playthrough = event.currentPlaythrough.playthrough;
      const completedNotice = completedNoticeOf(playthrough);
      return {
        ...state,
        mode: deriveMode(playthrough, completedNotice),
        playthrough,
        completedNotice,
        pendingChoice: null,
        error: null,
        loading: false,
      };
    }
    case 'SNAPSHOT_LOADED': {
      const completedNotice = completedNoticeOf(event.playthrough);
      return {
        ...state,
        mode: deriveMode(event.playthrough, completedNotice),
        playthrough: event.playthrough,
        completedNotice,
        pendingChoice: null,
        error: null,
        loading: false,
      };
    }
    case 'SESSION_CLEARED':
      return { ...initialGameState };
    case 'ERROR':
      return { ...state, error: event.error, loading: false };
    case 'CHOICE_PENDING':
      return {
        ...state,
        pendingChoice: event.pendingChoice,
        error: null,
        loading: true,
      };
    case 'CHOICE_CLEARED':
      return { ...state, pendingChoice: null, loading: false };
    case 'PROGRESS_LOADING':
      return { ...state, progressStatus: 'loading', progressError: null };
    case 'PROGRESS_LOADED':
      return {
        ...state,
        progress: event.progress,
        progressStatus: 'ready',
        progressError: null,
      };
    case 'PROGRESS_FAILED':
      // 图鉴失败只记录在图鉴状态中，不覆盖主流程 error（例如对话/漫游请求错误）
      return {
        ...state,
        progressStatus: 'error',
        progressError: event.error,
      };
    case 'NOTICE_DISMISSED':
      return {
        ...state,
        completedNotice: null,
        mode: deriveMode(state.playthrough, null),
      };
    default: {
      const exhaustive: never = event;
      return exhaustive;
    }
  }
}
