import type { components } from './schema';
import type { SessionResponse } from './auth';

type SceneLayoutDto = components['schemas']['SceneLayoutDto'];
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

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isBounds(value: unknown): boolean {
  if (!isRecord(value)) {
    return false;
  }
  const { minX, minY, minZ, maxX, maxY, maxZ } = value;
  if (
    !isFiniteNumber(minX) ||
    !isFiniteNumber(minY) ||
    !isFiniteNumber(minZ) ||
    !isFiniteNumber(maxX) ||
    !isFiniteNumber(maxY) ||
    !isFiniteNumber(maxZ)
  ) {
    return false;
  }
  return minX < maxX && minY < maxY && minZ < maxZ;
}

function isLayoutBox(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.type === 'string' &&
    isBounds(value.bounds)
  );
}

function isLayoutSpawn(value: unknown): boolean {
  return (
    isRecord(value) &&
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.z) &&
    isFiniteNumber(value.yaw)
  );
}

function isTriggerZone(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    isBounds(value.bounds) &&
    typeof value.prompt === 'string' &&
    typeof value.entryNodeId === 'string' &&
    typeof value.completedNodeId === 'string'
  );
}

export function isPortal(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    isBounds(value.bounds) &&
    typeof value.prompt === 'string' &&
    typeof value.targetLocationId === 'string'
  );
}

/**
 * 漫游层在 render 期直接读取布局几何；布局结构不合法必须在 guard 阶段转换成
 * INVALID_RESPONSE 错误，而不是让渲染崩溃。
 */
export function isSceneLayout(value: unknown): value is SceneLayoutDto {
  if (!isRecord(value)) {
    return false;
  }
  const geometry = value.geometry;
  return (
    typeof value.id === 'string' &&
    typeof value.locationId === 'string' &&
    isFiniteNumber(value.layoutVersion) &&
    isFiniteNumber(value.schemaVersion) &&
    isFiniteNumber(value.compatibleFromVersion) &&
    isLayoutSpawn(value.spawn) &&
    isRecord(geometry) &&
    Array.isArray(geometry.buildings) &&
    geometry.buildings.every(isLayoutBox) &&
    Array.isArray(geometry.colliders) &&
    geometry.colliders.every(isLayoutBox) &&
    Array.isArray(value.triggerZones) &&
    value.triggerZones.every(isTriggerZone) &&
    Array.isArray(value.portals) &&
    value.portals.every(isPortal)
  );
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
  return (
    typeof value.playthroughId === 'string' &&
    (value.status === 'active' || value.status === 'ended') &&
    typeof value.version === 'number' &&
    isRecord(location) &&
    typeof location.id === 'string' &&
    typeof location.name === 'string' &&
    isSceneLayout(value.layout) &&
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
