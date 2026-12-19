import { describe, expect, it } from 'vitest';
import { findActiveZone, isInsideZone } from '../three/trigger';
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
