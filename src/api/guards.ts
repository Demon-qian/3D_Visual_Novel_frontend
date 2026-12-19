import type { SessionResponse } from './auth';
import type {
  CurrentPlaythroughResponse,
  PlaythroughState,
} from './playthrough';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNullableString(value: unknown): boolean {
  return value === null || typeof value === 'string';
}

function isStringArray(value: unknown): boolean {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isUser(value: unknown): boolean {
  if (value === null) {
    return true;
  }
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.username === 'string' &&
    isNullableString(value.displayName)
  );
}

function isNode(value: unknown): boolean {
  if (value === null) {
    return true;
  }
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    ['story', 'ending', 'completed'].includes(String(value.nodeType)) &&
    isNullableString(value.endingType) &&
    isNullableString(value.speaker) &&
    typeof value.text === 'string'
  );
}

function isChoiceList(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        isRecord(item) &&
        typeof item.id === 'string' &&
        typeof item.text === 'string' &&
        typeof item.sortOrder === 'number',
    )
  );
}

function isFragmentList(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (item) => isRecord(item) && typeof item.id === 'string' && typeof item.name === 'string',
    )
  );
}

export function isSessionResponse(value: unknown): value is SessionResponse {
  return (
    isRecord(value) &&
    typeof value.authenticated === 'boolean' &&
    typeof value.csrfCookieName === 'string' &&
    isUser(value.user)
  );
}

export function isPlaythroughState(value: unknown): value is PlaythroughState {
  if (!isRecord(value)) {
    return false;
  }
  const location = value.location;
  const layout = value.layout;
  return (
    typeof value.playthroughId === 'string' &&
    (value.status === 'active' || value.status === 'ended') &&
    typeof value.version === 'number' &&
    isRecord(location) &&
    typeof location.id === 'string' &&
    typeof location.name === 'string' &&
    isRecord(layout) &&
    typeof layout.layoutVersion === 'number' &&
    typeof layout.schemaVersion === 'number' &&
    Array.isArray(layout.triggerZones) &&
    isNullableString(value.currentNodeId) &&
    isNullableString(value.endingNodeId) &&
    isNullableString(value.endingType) &&
    isNode(value.visibleNode) &&
    isChoiceList(value.visibleChoices) &&
    isFragmentList(value.fragments) &&
    isStringArray(value.newFragmentIds)
  );
}

export function isCurrentPlaythroughResponse(
  value: unknown,
): value is CurrentPlaythroughResponse {
  return (
    isRecord(value) &&
    typeof value.hasActivePlaythrough === 'boolean' &&
    (value.playthrough === null || isPlaythroughState(value.playthrough))
  );
}

export function responseRequestId(value: unknown): string | null {
  return isRecord(value) && typeof value.requestId === 'string'
    ? value.requestId
    : null;
}
