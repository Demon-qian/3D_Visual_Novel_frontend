import { fetchSession, type SessionResponse } from './auth';
import {
  fetchCurrentPlaythrough,
  type CurrentPlaythroughResponse,
} from './playthrough';

export interface SessionBootstrapResult {
  session: SessionResponse;
  currentPlaythrough: CurrentPlaythroughResponse | null;
}

/**
 * 应用启动时的会话恢复：先读会话，只有已认证才读取当前进度。
 * 不做登录、不写任何业务状态，失败由调用方按 ApiError 处理。
 */
export async function bootstrapSession(
  signal?: AbortSignal,
): Promise<SessionBootstrapResult> {
  const session = await fetchSession(signal);
  if (!session.authenticated) {
    return { session, currentPlaythrough: null };
  }
  const currentPlaythrough = await fetchCurrentPlaythrough(signal);
  return { session, currentPlaythrough };
}
