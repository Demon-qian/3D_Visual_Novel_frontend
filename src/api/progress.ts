import type { components } from './schema';
import { request } from './client';

export type PlaythroughProgress =
  components['schemas']['PlaythroughProgressDto'];
export type ProgressFragment = components['schemas']['ProgressFragmentDto'];
export type ProgressLocation = components['schemas']['ProgressLocationDto'];
export type ProgressZone = components['schemas']['ProgressZoneDto'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNullableString(value: unknown): boolean {
  return value === null || typeof value === 'string';
}

function isProgressFragment(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    isNullableString(value.description) &&
    typeof value.sortOrder === 'number' &&
    typeof value.collected === 'boolean'
  );
}

function isProgressZone(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.prompt === 'string' &&
    typeof value.entryNodeId === 'string' &&
    typeof value.completedNodeId === 'string' &&
    typeof value.completed === 'boolean'
  );
}

function isProgressLocation(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    isNullableString(value.description) &&
    typeof value.visited === 'boolean' &&
    typeof value.completedZones === 'number' &&
    typeof value.totalZones === 'number' &&
    Array.isArray(value.zones) &&
    value.zones.every(isProgressZone)
  );
}

export function isPlaythroughProgress(
  value: unknown,
): value is PlaythroughProgress {
  return (
    isRecord(value) &&
    typeof value.hasActivePlaythrough === 'boolean' &&
    isNullableString(value.playthroughId) &&
    (value.status === 'active' || value.status === 'ended' || value.status === null) &&
    isNullableString(value.currentLocationId) &&
    typeof value.collectedFragmentCount === 'number' &&
    typeof value.totalFragmentCount === 'number' &&
    Array.isArray(value.fragments) &&
    value.fragments.every(isProgressFragment) &&
    Array.isArray(value.locations) &&
    value.locations.every(isProgressLocation)
  );
}

export function fetchProgress(
  signal?: AbortSignal,
): Promise<PlaythroughProgress> {
  return request<PlaythroughProgress>('/playthroughs/current/progress', {
    method: 'GET',
    signal,
    guard: isPlaythroughProgress,
  });
}
