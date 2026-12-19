import { describe, expect, it } from 'vitest';
import {
  isBlocked,
  moveWithCollision,
  overlapsPlayerHeight,
  resolveCircleSolids,
} from '../three/collision';
import { PLAYER_HEIGHT, PLAYER_RADIUS } from '../three/layout';
import { makeSolid } from './layout-fixture';

const RADIUS = PLAYER_RADIUS;

describe('collision', () => {
  it('moves freely when there are no solids', () => {
    const next = moveWithCollision({ x: 0, z: 0 }, { dx: 1.5, dz: -2 }, [], 0, RADIUS);

    expect(next.x).toBeCloseTo(1.5, 6);
    expect(next.z).toBeCloseTo(-2, 6);
  });

  it('stops the player at the wall surface', () => {
    const wall = makeSolid('wall', 1, 2, -5, 5);

    const next = moveWithCollision({ x: 0, z: 0 }, { dx: 2, dz: 0 }, [wall], 0, RADIUS);

    expect(next.x).toBeCloseTo(1 - RADIUS, 5);
    expect(next.z).toBeCloseTo(0, 6);
  });

  it('slides along a wall when moving diagonally', () => {
    const wall = makeSolid('wall', 1, 2, -5, 5);

    const next = moveWithCollision({ x: 0, z: 0 }, { dx: 1, dz: -1 }, [wall], 0, RADIUS);

    expect(next.x).toBeCloseTo(1 - RADIUS, 5);
    expect(next.z).toBeLessThan(-0.9);
  });

  it('does not tunnel through a thin wall on a large step', () => {
    const thinWall = makeSolid('thin', 1, 1.05, -5, 5);

    const next = moveWithCollision({ x: 0, z: 0 }, { dx: 10, dz: 0 }, [thinWall], 0, RADIUS);

    expect(next.x).toBeLessThanOrEqual(1 - RADIUS + 1e-6);
    expect(next.x).toBeGreaterThan(0);
  });

  it('ignores solids that do not overlap the player height', () => {
    const overhead = makeSolid('overhead', 1, 2, -5, 5, 5, 6);

    const next = moveWithCollision({ x: 0, z: 0 }, { dx: 2, dz: 0 }, [overhead], 0, RADIUS);

    expect(next.x).toBeCloseTo(2, 6);
  });

  it('ignores non-finite deltas instead of teleporting', () => {
    const next = moveWithCollision(
      { x: 1, z: 2 },
      { dx: Number.NaN, dz: 0 },
      [],
      0,
      RADIUS,
    );

    expect(next).toEqual({ x: 1, z: 2 });
  });

  it('reports blocked positions', () => {
    const wall = makeSolid('wall', 1, 2, -5, 5);

    expect(isBlocked({ x: 0.9, z: 0 }, RADIUS, [wall], 0)).toBe(true);
    expect(isBlocked({ x: 0.5, z: 0 }, RADIUS, [wall], 0)).toBe(false);
  });

  it('pushes a circle out when its center is inside a solid', () => {
    const wall = makeSolid('wall', 0, 2, -5, 5);

    const next = resolveCircleSolids({ x: 0.1, z: 0 }, RADIUS, [wall], 0);

    expect(next.x).toBeCloseTo(-RADIUS, 5);
  });

  it('detects vertical overlap with the player body', () => {
    expect(overlapsPlayerHeight(makeSolid('a', 0, 1, 0, 1, 0, 3).bounds, 0)).toBe(true);
    expect(overlapsPlayerHeight(makeSolid('b', 0, 1, 0, 1, 5, 6).bounds, 0)).toBe(false);
    expect(
      overlapsPlayerHeight(makeSolid('c', 0, 1, 0, 1, -3, -0.5).bounds, 0, PLAYER_HEIGHT),
    ).toBe(false);
  });
});
