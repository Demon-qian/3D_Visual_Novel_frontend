import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApiUrl, fetchHealth } from '../api/client';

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

    await expect(fetchHealth()).rejects.toThrow('健康检查失败: HTTP 503');
  });
});
