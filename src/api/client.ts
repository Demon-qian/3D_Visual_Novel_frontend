import type { components } from './schema';

export type HealthResponse = components['schemas']['HealthResponseDto'];

const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL;
export const API_BASE_URL =
  (typeof configuredBaseUrl === 'string' && configuredBaseUrl.trim() !== ''
    ? configuredBaseUrl
    : '/api'
  ).replace(/\/+$/, '');

export function buildApiUrl(path: string, baseUrl: string = API_BASE_URL): string {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(buildApiUrl('/health'), {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`健康检查失败: HTTP ${response.status}`);
  }

  return (await response.json()) as HealthResponse;
}
