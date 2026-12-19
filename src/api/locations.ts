import type { components } from './schema';
import { request } from './client';

export type LocationSummary = components['schemas']['LocationDto'];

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
