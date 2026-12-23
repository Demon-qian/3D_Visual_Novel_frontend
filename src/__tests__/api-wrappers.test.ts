import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearCsrfCookieName, request } from '../api/client';
import { fetchSession, login, logout } from '../api/auth';
import {
  createPlaythrough,
  enterLocation,
  fetchCurrentPlaythrough,
  interactTrigger,
  submitChoice,
} from '../api/playthrough';
import { bootstrapSession } from '../api/session-bootstrap';
import { fetchLocationLayout, fetchLocations } from '../api/locations';
import { fetchProgress, isPlaythroughProgress } from '../api/progress';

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

const validPlaythroughState = {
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
};

afterEach(() => {
  vi.unstubAllGlobals();
  clearCsrfCookieName();
  document.cookie = 'custom_csrf=; Max-Age=0; path=/';
});

describe('auth API wrappers', () => {
  it('reads the current session without a request body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        authenticated: false,
        user: null,
        csrfCookieName: 'vn_csrf',
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchSession()).resolves.toEqual({
      authenticated: false,
      user: null,
      csrfCookieName: 'vn_csrf',
    });
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/session', expect.anything());
    expect(requestInitOf(fetchMock).method).toBe('GET');
    expect(requestInitOf(fetchMock).body).toBeUndefined();
  });

  it('sends login credentials as JSON and resolves the session response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        authenticated: true,
        user: { id: '1', username: 'demo_player', displayName: null },
        csrfCookieName: 'vn_csrf',
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      login({ username: 'demo_player', password: 'secret' }),
    ).resolves.toMatchObject({ authenticated: true, csrfCookieName: 'vn_csrf' });
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/login', expect.anything());
    expect(requestInitOf(fetchMock).method).toBe('POST');
    expect(requestInitOf(fetchMock).body).toBe(
      JSON.stringify({ username: 'demo_player', password: 'secret' }),
    );
  });

  it('uses the CSRF cookie name returned by the session response for later writes', async () => {
    document.cookie = 'custom_csrf=custom-token; path=/';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          authenticated: true,
          user: { id: '1', username: 'demo_player', displayName: null },
          csrfCookieName: 'custom_csrf',
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await fetchSession();
    await request('/playthroughs/new', { method: 'POST', body: {} });

    const writeCall = fetchMock.mock.calls[1] as unknown[];
    const writeInit = writeCall[1] as
      | { headers?: Record<string, string> }
      | undefined;
    expect(writeInit?.headers?.['X-CSRF-Token']).toBe('custom-token');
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
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(validPlaythroughState));
    vi.stubGlobal('fetch', fetchMock);

    await createPlaythrough();
    await enterLocation({ playthroughId: '1', locationId: 'loc_library', expectedVersion: 1 });
    await interactTrigger('zone_library_notice', { playthroughId: '1', expectedVersion: 2 });
    await submitChoice({
      playthroughId: '1',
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
      JSON.stringify({
        playthroughId: '1',
        locationId: 'loc_library',
        expectedVersion: 1,
      }),
    );
    expect(requestInitOf(fetchMock, 2).body).toBe(
      JSON.stringify({ playthroughId: '1', expectedVersion: 2 }),
    );
    expect(requestInitOf(fetchMock, 3).body).toBe(
      JSON.stringify({
        playthroughId: '1',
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
      jsonResponse({
        authenticated: false,
        user: null,
        csrfCookieName: 'vn_csrf',
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(bootstrapSession()).resolves.toEqual({
      session: {
        authenticated: false,
        user: null,
        csrfCookieName: 'vn_csrf',
      },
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
          csrfCookieName: 'vn_csrf',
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

describe('runtime response guards', () => {
  it('rejects an invalid session response with INVALID_RESPONSE', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ authenticated: true, user: null }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchSession()).rejects.toMatchObject({
      status: 500,
      code: 'INVALID_RESPONSE',
      message: '服务端响应结构不合法',
    });
  });

  it('rejects an invalid current playthrough response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ hasActivePlaythrough: 'yes', playthrough: null }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchCurrentPlaythrough()).rejects.toMatchObject({
      status: 500,
      code: 'INVALID_RESPONSE',
    });
  });

  it('fetches the location list', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse([{ id: 'loc_library', name: '图书馆', description: null }]),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchLocations()).resolves.toEqual([
      { id: 'loc_library', name: '图书馆', description: null },
    ]);
    expect(fetchMock).toHaveBeenCalledWith('/api/locations', expect.anything());
  });

  it('fetches the progress gallery and rejects malformed payloads', async () => {
    const progress = {
      hasActivePlaythrough: true,
      playthroughId: '1',
      status: 'active',
      currentLocationId: 'loc_library',
      collectedFragmentCount: 1,
      totalFragmentCount: 1,
      fragments: [
        {
          id: 'frag_library_notice',
          name: '褪色社团海报',
          description: null,
          sortOrder: 1,
          collected: true,
        },
      ],
      locations: [],
    };
    expect(isPlaythroughProgress(progress)).toBe(true);
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(progress));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchProgress()).resolves.toEqual(progress);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/playthroughs/current/progress',
      expect.anything(),
    );
    expect(isPlaythroughProgress({ ...progress, fragments: [{ id: 1 }] })).toBe(false);
  });

  it('rejects an invalid location list', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse([{ id: 1 }]));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchLocations()).rejects.toMatchObject({
      status: 500,
      code: 'INVALID_RESPONSE',
    });
  });

  it('rejects an invalid playthrough state from a write endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ playthroughId: '1', status: 'active' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(createPlaythrough()).rejects.toMatchObject({
      status: 500,
      code: 'INVALID_RESPONSE',
    });
  });
});

describe('location layout API wrapper', () => {
  it('fetches the read-only current layout', async () => {
    const layout = {
      id: 'layout_campus_v1',
      locationId: 'loc_campus',
      layoutVersion: 1,
      schemaVersion: 1,
      compatibleFromVersion: 1,
      spawn: { x: 0, y: 0, z: 0, yaw: Math.PI },
      geometry: { buildings: [], colliders: [] },
      triggerZones: [],
      portals: [
        {
          id: 'portal_campus_library',
          bounds: { minX: -2, minY: 0, minZ: -10, maxX: 2, maxY: 2.2, maxZ: -8 },
          prompt: '进入图书馆',
          targetLocationId: 'loc_library',
        },
      ],
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(layout));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchLocationLayout('loc_campus')).resolves.toEqual(layout);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/locations/loc_campus/layout',
      expect.anything(),
    );
  });

  it('rejects malformed layout payloads', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ id: 'layout_campus_v1' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchLocationLayout('loc_campus')).rejects.toMatchObject({
      status: 500,
      code: 'INVALID_RESPONSE',
    });
  });
});
