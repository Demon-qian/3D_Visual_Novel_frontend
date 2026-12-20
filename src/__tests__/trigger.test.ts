import { describe, expect, it } from 'vitest';
import { isBlocked, moveWithCollision } from '../three/collision';
import { collectSolids } from '../three/layout';
import { findActiveZone, isInsideZone } from '../three/trigger';
import {
  campusLayouts,
  libraryLayout,
} from './campus-layouts.fixture';
import { makeLayout } from './layout-fixture';

describe('trigger zone detection', () => {
  const layout = makeLayout();
  const zone = layout.triggerZones[0]!;

  it('returns the zone when the player stands inside', () => {
    expect(isInsideZone(zone, { x: 0, y: 0, z: 0 })).toBe(true);
    expect(findActiveZone(layout.triggerZones, { x: 0, y: 0, z: 0 })).toBe(zone);
  });

  it('treats the bounds as inclusive', () => {
    expect(isInsideZone(zone, { x: 1, y: 0, z: -1 })).toBe(true);
  });

  it('returns null outside the zone', () => {
    expect(findActiveZone(layout.triggerZones, { x: 1.01, y: 0, z: 0 })).toBeNull();
    expect(findActiveZone(layout.triggerZones, { x: 0, y: 0, z: -1.01 })).toBeNull();
  });

  it('ignores zones that do not overlap the player height', () => {
    const highZone = {
      ...zone,
      bounds: { ...zone.bounds, minY: 5, maxY: 6 },
    };

    expect(isInsideZone(highZone, { x: 0, y: 0, z: 0 })).toBe(false);
  });

  it('returns the first matching zone', () => {
    const second = {
      ...zone,
      id: 'zone_second',
      bounds: { ...zone.bounds, minX: 0, maxX: 2 },
    };

    expect(findActiveZone([zone, second], { x: 0.5, y: 0, z: 0 })).toBe(zone);
  });
});

describe('campus layout reachability', () => {
  const STEP = 0.25;
  const RADIUS = 0.35;
  const HEIGHT = 1.7;

  function canReachAnyZonePoint(layout: Parameters<typeof isInsideZone>[0] extends never ? never : ReturnType<typeof campusLayouts>[number]): boolean {
    const solids = collectSolids(layout);
    const zone = layout.triggerZones[0]!;
    const spawn = { x: layout.spawn.x, z: layout.spawn.z };
    if (isBlocked(spawn, RADIUS, solids, layout.spawn.y, HEIGHT)) {
      return false;
    }
    if (findActiveZone([zone], { x: spawn.x, y: layout.spawn.y, z: spawn.z })) {
      return true;
    }
    const bounds = zone.bounds;
    const startGx = Math.round(spawn.x / STEP);
    const startGz = Math.round(spawn.z / STEP);
    const minGx = Math.min(startGx, Math.floor((bounds.minX - 0.5) / STEP));
    const maxGx = Math.max(startGx, Math.ceil((bounds.maxX + 0.5) / STEP));
    const minGz = Math.min(startGz, Math.floor((bounds.minZ - 0.5) / STEP));
    const maxGz = Math.max(startGz, Math.ceil((bounds.maxZ + 0.5) / STEP));
    const visited = new Set<string>([`${startGx}:${startGz}`]);
    const queue: Array<[number, number]> = [[startGx, startGz]];
    while (queue.length > 0) {
      const [gx, gz] = queue.shift()!;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = gx + dx;
        const nz = gz + dz;
        const key = `${nx}:${nz}`;
        if (visited.has(key) || nx < minGx || nx > maxGx || nz < minGz || nz > maxGz) {
          continue;
        }
        const x = nx * STEP;
        const z = nz * STEP;
        if (isBlocked({ x, z }, RADIUS, solids, layout.spawn.y, HEIGHT)) {
          continue;
        }
        if (isInsideZone(zone, { x, y: layout.spawn.y, z })) {
          return true;
        }
        visited.add(key);
        queue.push([nx, nz]);
      }
    }
    return false;
  }

  it('lets every campus layout spawn walk to its first trigger zone', () => {
    for (const layout of campusLayouts()) {
      expect(canReachAnyZonePoint(layout)).toBe(true);
    }
  });

  it('keeps the spawn point free of buildings and colliders', () => {
    for (const layout of campusLayouts()) {
      const solids = collectSolids(layout);
      expect(
        isBlocked(
          { x: layout.spawn.x, z: layout.spawn.z },
          RADIUS,
          solids,
          layout.spawn.y,
          HEIGHT,
        ),
      ).toBe(false);
    }
  });

  it('blocks movement through a building footprint', () => {
    const layout = libraryLayout();
    const solids = collectSolids(layout);
    const result = moveWithCollision(
      { x: 0, z: 0 },
      { dx: 0, dz: 5 },
      solids,
      layout.spawn.y,
      RADIUS,
      HEIGHT,
    );
    // 书架/桌子位于两侧，正前方走到公告栏前应被公告栏挡住而停在 z<10.2
    expect(result.z).toBeLessThanOrEqual(10.2 - RADIUS + 1e-6);
  });
});
