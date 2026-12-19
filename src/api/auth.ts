import type { components } from './schema';
import { request } from './client';

export type LoginRequest = components['schemas']['LoginDto'];
export type SessionResponse = components['schemas']['SessionResponseDto'];
export type SessionUser = components['schemas']['SessionUserDto'];

export function fetchSession(signal?: AbortSignal): Promise<SessionResponse> {
  return request<SessionResponse>('/auth/session', { method: 'GET', signal });
}

export function login(
  body: LoginRequest,
  signal?: AbortSignal,
): Promise<SessionResponse> {
  return request<SessionResponse>('/auth/login', {
    method: 'POST',
    body,
    signal,
  });
}

export async function logout(signal?: AbortSignal): Promise<void> {
  await request<null>('/auth/logout', { method: 'POST', signal });
}
