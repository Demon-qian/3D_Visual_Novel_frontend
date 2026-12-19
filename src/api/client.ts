import type { components } from './schema';
import { responseRequestId } from './guards';

export type HealthResponse = components['schemas']['HealthResponseDto'];
export type ErrorResponse = components['schemas']['ErrorResponseDto'];

const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL;
export const API_BASE_URL =
  (typeof configuredBaseUrl === 'string' && configuredBaseUrl.trim() !== ''
    ? configuredBaseUrl
    : '/api'
  ).replace(/\/+$/, '');

export const API_EVENTS = {
  unauthorized: 'api:unauthorized',
  conflict: 'api:conflict',
} as const;

const CSRF_COOKIE_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
let csrfCookieName: string | null = null;

export function setCsrfCookieName(name: string): void {
  if (!CSRF_COOKIE_NAME_PATTERN.test(name)) {
    throw new Error('CSRF Cookie 名只能包含字母、数字、下划线和连字符');
  }
  csrfCookieName = name;
}

export function clearCsrfCookieName(): void {
  csrfCookieName = null;
}

export function getCsrfCookieName(): string | null {
  return csrfCookieName;
}

export const CSRF_HEADER_NAME = 'X-CSRF-Token';

const READ_ONLY_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function isWriteMethod(method: string): boolean {
  return !READ_ONLY_METHODS.has(method.toUpperCase());
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined' || typeof document.cookie !== 'string') {
    return null;
  }
  for (const part of document.cookie.split(';')) {
    const separator = part.indexOf('=');
    if (separator <= 0) {
      continue;
    }
    if (part.slice(0, separator).trim() === name) {
      const rawValue = part.slice(separator + 1).trim();
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }
  }
  return null;
}

const DEFAULT_TIMEOUT_MS = 10_000;

export interface ApiErrorPayload {
  code?: string;
  message?: string;
  requestId?: string;
}

export class ApiError extends Error {
  readonly code: string;
  readonly requestId: string | null;
  readonly status: number;

  constructor(status: number, payload: ApiErrorPayload = {}) {
    super(payload.message ?? `请求失败: HTTP ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = payload.code ?? (status === 0 ? 'NETWORK_ERROR' : `HTTP_${status}`);
    this.requestId = payload.requestId ?? null;
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers?: Record<string, string>;
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  guard?: (data: unknown) => boolean;
}

export function buildApiUrl(path: string, baseUrl: string = API_BASE_URL): string {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}

function buildHeaders(body: unknown, headers?: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) {
    result['Content-Type'] = 'application/json';
  }
  if (headers) {
    Object.assign(result, headers);
  }
  return result;
}

function parseErrorPayload(data: unknown): ApiErrorPayload {
  if (typeof data !== 'object' || data === null) {
    return {};
  }
  const record = data as Record<string, unknown>;
  return {
    ...(typeof record.code === 'string' ? { code: record.code } : {}),
    ...(typeof record.message === 'string' ? { message: record.message } : {}),
    ...(typeof record.requestId === 'string' ? { requestId: record.requestId } : {}),
  };
}

function emitApiEvent(name: string, error: ApiError): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent(name, {
        detail: { status: error.status, code: error.code, requestId: error.requestId },
      }),
    );
  }
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', headers, body, signal, timeoutMs = DEFAULT_TIMEOUT_MS, guard } = options;
  const controller = new AbortController();
  let timedOut = false;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const abortFromCaller = (): void => {
    controller.abort(signal?.reason);
  };

  if (signal) {
    if (signal.aborted) {
      controller.abort(signal.reason);
    } else {
      signal.addEventListener('abort', abortFromCaller, { once: true });
    }
  }
  if (timeoutMs > 0) {
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  }

  try {
    const requestHeaders = buildHeaders(body, headers);
    const hasCsrfHeader = Object.keys(requestHeaders).some(
      (header) => header.toLowerCase() === CSRF_HEADER_NAME.toLowerCase(),
    );
    if (isWriteMethod(method) && !hasCsrfHeader) {
      const cookieName = getCsrfCookieName();
      const csrfToken = cookieName ? readCookie(cookieName) : null;
      if (csrfToken) {
        requestHeaders[CSRF_HEADER_NAME] = csrfToken;
      }
    }
    const response = await fetch(buildApiUrl(path), {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      credentials: 'include',
    });

    let data: unknown = null;
    if (response.status !== 204) {
      try {
        data = (await response.json()) as unknown;
      } catch {
        data = null;
      }
    }

    if (!response.ok) {
      const error = new ApiError(response.status, parseErrorPayload(data));
      if (response.status === 401) {
        emitApiEvent(API_EVENTS.unauthorized, error);
      }
      if (response.status === 409) {
        emitApiEvent(API_EVENTS.conflict, error);
      }
      throw error;
    }

    if (guard && !guard(data)) {
      const requestId = responseRequestId(data);
      throw new ApiError(500, {
        code: 'INVALID_RESPONSE',
        message: '服务端响应结构不合法',
        ...(requestId ? { requestId } : {}),
      });
    }

    return data as T;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (timedOut) {
      throw new ApiError(0, { code: 'REQUEST_TIMEOUT', message: '请求超时，请稍后重试' });
    }
    if (signal?.aborted) {
      throw new ApiError(0, { code: 'REQUEST_ABORTED', message: '请求已取消' });
    }
    throw new ApiError(0, {
      code: 'NETWORK_ERROR',
      message: error instanceof Error ? error.message : '网络请求失败',
    });
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
    if (signal) {
      signal.removeEventListener('abort', abortFromCaller);
    }
  }
}

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return request<HealthResponse>('/health', { method: 'GET', signal, timeoutMs: 5_000 });
}
