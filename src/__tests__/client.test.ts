import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  API_EVENTS,
  ApiError,
  buildApiUrl,
  fetchHealth,
  request,
} from '../api/client';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('buildApiUrl', () => {
  it('joins a relative API base and path without duplicate slashes', () => {
    expect(buildApiUrl('/health', '/api')).toBe('/api/health');
    expect(buildApiUrl('health', '/api/')).toBe('/api/health');
  });

  it('keeps an absolute base url intact', () => {
    expect(buildApiUrl('/health', 'http://localhost:3000/api/')).toBe(
      'http://localhost:3000/api/health',
    );
  });
});

describe('fetchHealth', () => {
  it('requests /api/health through the configured base url and returns the typed body', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ status: 'ok', service: '3d-visual-novel-backend' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchHealth();

    expect(result).toEqual({ status: 'ok', service: '3d-visual-novel-backend' });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/health',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('throws a readable error when the backend responds with an error status', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: () => Promise.resolve({}),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchHealth()).rejects.toMatchObject({
      status: 503,
      code: 'HTTP_503',
      message: '请求失败: HTTP 503',
      requestId: null,
    });
  });
});

describe('request', () => {
  it('sends JSON bodies and parses the standard error body', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      json: () => Promise.resolve({ code: 'ILLEGAL_CHOICE', message: '非法选项', requestId: 'req-422' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      request('/playthroughs/current/choices', {
        method: 'POST',
        body: { choiceId: 'choice-1', expectedVersion: 2, idempotencyKey: 'key-1' },
      }),
    ).rejects.toMatchObject({
      status: 422,
      code: 'ILLEGAL_CHOICE',
      message: '非法选项',
      requestId: 'req-422',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/playthroughs/current/choices',
      expect.anything(),
    );
    const callArgs = fetchMock.mock.calls[0] as unknown[];
    const requestInit = callArgs[1] as
      | { method?: string; body?: string; headers?: Record<string, string> }
      | undefined;
    expect(requestInit?.method).toBe('POST');
    expect(requestInit?.headers?.['Content-Type']).toBe('application/json');
    expect(requestInit?.body).toBe(
      JSON.stringify({ choiceId: 'choice-1', expectedVersion: 2, idempotencyKey: 'key-1' }),
    );
  });

  it('dispatches the conflict event on 409', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: () => Promise.resolve({ code: 'VERSION_CONFLICT', message: '版本冲突', requestId: 'req-409' }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const listener = vi.fn();
    window.addEventListener(API_EVENTS.conflict, listener);

    await expect(request('/playthroughs/current')).rejects.toBeInstanceOf(ApiError);

    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(API_EVENTS.conflict, listener);
  });

  it('dispatches the unauthorized event on 401', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: () => Promise.resolve({ code: 'UNAUTHENTICATED', message: '未登录', requestId: 'req-401' }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const listener = vi.fn();
    window.addEventListener(API_EVENTS.unauthorized, listener);

    await expect(request('/me')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHENTICATED',
      requestId: 'req-401',
    });

    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(API_EVENTS.unauthorized, listener);
  });

  it('throws REQUEST_TIMEOUT when the request exceeds timeoutMs', async () => {
    const fetchMock = vi.fn(
      (_input: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')), {
            once: true,
          });
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(request('/slow', { timeoutMs: 5 })).rejects.toMatchObject({
      status: 0,
      code: 'REQUEST_TIMEOUT',
      message: '请求超时，请稍后重试',
    });
  });
});
