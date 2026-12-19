import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchSession, login, logout } from '../api/auth';
import {
  createPlaythrough,
  enterLocation,
  fetchCurrentPlaythrough,
  interactTrigger,
  submitChoice,
} from '../api/playthrough';
import { bootstrapSession } from '../api/session-bootstrap';

interface MockResponse {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}

function jsonResponse(body: unknown, status = 200): MockResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  };
}

function requestInitOf(fetchMock: ReturnType<typeof vi.fn>, index = 0): RequestInit {
  const call = fetchMock.mock.calls[index] as unknown[] | undefined;
  return (call?.[1] ?? {});
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('auth API wrappers', () => {
  it('reads the current session without a request body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ authenticated: false, user: null }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchSession()).resolves.toEqual({ authenticated: false, user: null });
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/session', expect.anything());
    expect(requestInitOf(fetchMock).method).toBe('GET');
    expect(requestInitOf(fetchMock).body).toBeUndefined();
  });

  it('sends login credentials as JSON and resolves the session response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        authenticated: true,
        user: { id: '1', username: 'demo_player', displayName: null },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      login({ username: 'demo_player', password: 'secret' }),
    ).resolves.toMatchObject({ authenticated: true });
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/login', expect.anything());
    expect(requestInitOf(fetchMock).method).toBe('POST');
    expect(requestInitOf(fetchMock).body).toBe(
      JSON.stringify({ username: 'demo_player', password: 'secret' }),
    );
  });

  it('logs out against the 204 endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 204,
      json: () => Promise.resolve(null),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(logout()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', expect.anything());
    expect(requestInitOf(fetchMock).method).toBe('POST');
  });
});

describe('playthrough API wrappers', () => {
  it('reads the current playthrough', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ hasActivePlaythrough: false, playthrough: null }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchCurrentPlaythrough()).resolves.toEqual({
      hasActivePlaythrough: false,
      playthrough: null,
    });
    expect(fetchMock).toHaveBeenCalledWith('/api/playthroughs/current', expect.anything());
  });

  it('creates, enters, triggers and submits with the expected payloads', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ version: 1 }));
    vi.stubGlobal('fetch', fetchMock);

    await createPlaythrough();
    await enterLocation({ locationId: 'loc_library', expectedVersion: 1 });
    await interactTrigger('zone_library_notice', { expectedVersion: 2 });
    await submitChoice({
      nodeId: 'node_library_01',
      choiceId: 'choice_library_01_take',
      expectedVersion: 3,
      idempotencyKey: 'key-0001',
    });

    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/playthroughs/new', expect.anything());
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/playthroughs/enter-location',
      expect.anything(),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/triggers/zone_library_notice/interact',
      expect.anything(),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      '/api/playthroughs/current/choices',
      expect.anything(),
    );
    expect(requestInitOf(fetchMock, 0).body).toBeUndefined();
    expect(requestInitOf(fetchMock, 1).body).toBe(
      JSON.stringify({ locationId: 'loc_library', expectedVersion: 1 }),
    );
    expect(requestInitOf(fetchMock, 2).body).toBe(JSON.stringify({ expectedVersion: 2 }));
    expect(requestInitOf(fetchMock, 3).body).toBe(
      JSON.stringify({
        nodeId: 'node_library_01',
        choiceId: 'choice_library_01_take',
        expectedVersion: 3,
        idempotencyKey: 'key-0001',
      }),
    );
  });
});

describe('bootstrapSession', () => {
  it('does not read the playthrough when the session is unauthenticated', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ authenticated: false, user: null }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(bootstrapSession()).resolves.toEqual({
      session: { authenticated: false, user: null },
      currentPlaythrough: null,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/session', expect.anything());
  });

  it('reads the current playthrough after an authenticated session', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          authenticated: true,
          user: { id: '1', username: 'demo_player', displayName: null },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ hasActivePlaythrough: false, playthrough: null }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await bootstrapSession();

    expect(result.session.authenticated).toBe(true);
    expect(result.currentPlaythrough).toEqual({
      hasActivePlaythrough: false,
      playthrough: null,
    });
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/auth/session', expect.anything());
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/playthroughs/current',
      expect.anything(),
    );
  });
});
