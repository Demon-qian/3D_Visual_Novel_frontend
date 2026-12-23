import type { components } from './schema';
import { request } from './client';
import { isSceneLayout } from './guards';

export type LocationSummary = components['schemas']['LocationDto'];
export type LocationLayout = components['schemas']['SceneLayoutDto'];

export function isLocationList(value: unknown): value is LocationSummary[] {
  return (
    Array.isArray(value) &&
    value.every((item) => {
      if (typeof item !== 'object' || item === null || Array.isArray(item)) {
        return false;
      }
      const record = item as Record<string, unknown>;
      return (
        typeof record.id === 'string' &&
        typeof record.name === 'string' &&
        (record.description === null || typeof record.description === 'string')
      );
    })
  );
}

export function fetchLocations(signal?: AbortSignal): Promise<LocationSummary[]> {
  return request<LocationSummary[]>('/locations', {
    method: 'GET',
    signal,
    guard: isLocationList,
  });
}

/** 阶段六：未开局预览校园的只读当前布局；不创建 playthrough、不写 checkpoint。 */
export function fetchLocationLayout(
  locationId: string,
  signal?: AbortSignal,
): Promise<LocationLayout> {
  return request<LocationLayout>(
    `/locations/${encodeURIComponent(locationId)}/layout`,
    {
      method: 'GET',
      signal,
      guard: isSceneLayout,
    },
  );
}
