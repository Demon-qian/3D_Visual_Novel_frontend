import { describe, expect, it } from 'vitest';
import { findActivePortal, isInsidePortal } from '../three/portal';
import type { Portal } from '../three/layout';

function portal(overrides: Partial<Portal> = {}): Portal {
  return {
    id: 'portal_campus_library',
    bounds: { minX: -2, minY: 0, minZ: -10, maxX: 2, maxY: 2.2, maxZ: -8 },
    prompt: '进入图书馆',
    targetLocationId: 'loc_library',
    ...overrides,
  };
}

describe('portal helpers', () => {
  it('detects whether the player footprint is inside a portal', () => {
    const zone = portal();
    expect(isInsidePortal(zone, { x: 0, y: 0, z: -9 })).toBe(true);
    expect(isInsidePortal(zone, { x: 2, y: 0, z: -8 })).toBe(true);
    expect(isInsidePortal(zone, { x: 2.1, y: 0, z: -9 })).toBe(false);
    expect(isInsidePortal(zone, { x: 0, y: 3, z: -9 })).toBe(false);
  });

  it('returns the active portal or null', () => {
    const first = portal();
    const second = portal({
      id: 'portal_campus_rooftop',
      bounds: { minX: 10, minY: 0, minZ: 0, maxX: 12, maxY: 2, maxZ: 2 },
      prompt: '前往天台',
      targetLocationId: 'loc_rooftop',
    });
    expect(findActivePortal([first, second], { x: 0, y: 0, z: -9 })?.id).toBe(
      'portal_campus_library',
    );
    expect(findActivePortal([first, second], { x: 11, y: 0, z: 1 })?.id).toBe(
      'portal_campus_rooftop',
    );
    expect(findActivePortal([first, second], { x: 5, y: 0, z: 5 })).toBeNull();
    expect(findActivePortal([], { x: 0, y: 0, z: 0 })).toBeNull();
  });
});
