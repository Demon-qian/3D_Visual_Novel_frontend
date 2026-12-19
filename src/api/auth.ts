import type { components } from './schema';
import {
  clearCsrfCookieName,
  request,
  setCsrfCookieName,
} from './client';

export type LoginRequest = components['schemas']['LoginDto'];
export type SessionResponse = components['schemas']['SessionResponseDto'];
export type SessionUser = components['schemas']['SessionUserDto'];

function applySession(response: SessionResponse): SessionResponse {
  setCsrfCookieName(response.csrfCookieName);
  return response;
}

export async function fetchSession(signal?: AbortSignal): Promise<SessionResponse> {
  const response = await request<SessionResponse>('/auth/session', {
    method: 'GET',
    signal,
  });
  return applySession(response);
}

export async function login(
  body: LoginRequest,
  signal?: AbortSignal,
): Promise<SessionResponse> {
  const response = await request<SessionResponse>('/auth/login', {
    method: 'POST',
    body,
    signal,
  });
  return applySession(response);
}

export async function logout(signal?: AbortSignal): Promise<void> {
  await request<null>('/auth/logout', { method: 'POST', signal });
  clearCsrfCookieName();
}
