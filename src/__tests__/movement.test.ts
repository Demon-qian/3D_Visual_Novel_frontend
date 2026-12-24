import { describe, expect, it } from 'vitest';
import {
  applyLook,
  clampFrameDelta,
  computeMoveDelta,
  createMoveInput,
  MAX_FRAME_DELTA_SECONDS,
  MAX_PITCH,
  MOVE_SPEED,
  resolveMoveSpeed,
  SPRINT_MULTIPLIER,
} from '../three/movement';

describe('frame delta clamp', () => {
  it('keeps normal deltas', () => {
    expect(clampFrameDelta(0.016)).toBeCloseTo(0.016, 6);
  });

  it('clamps long frames to avoid teleporting', () => {
    expect(clampFrameDelta(5)).toBe(MAX_FRAME_DELTA_SECONDS);
  });

  it('drops negative and non-finite deltas', () => {
    expect(clampFrameDelta(-1)).toBe(0);
    expect(clampFrameDelta(Number.NaN)).toBe(0);
    expect(clampFrameDelta(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('look control', () => {
  it('turns left when the mouse moves right and clamps pitch', () => {
    const next = applyLook(0, 0, 100, 0);

    expect(next.yaw).toBeLessThan(0);
    expect(next.pitch).toBeCloseTo(0, 6);
  });

  it('clamps pitch to the allowed range', () => {
    expect(applyLook(0, 0, 0, -100000).pitch).toBe(MAX_PITCH);
    expect(applyLook(0, 0, 0, 100000).pitch).toBe(-MAX_PITCH);
  });

  it('ignores non-finite mouse deltas', () => {
    expect(applyLook(0.5, 0.2, Number.NaN, 0)).toEqual({ yaw: 0.5, pitch: 0.2 });
  });
});

describe('move delta', () => {
  it('moves towards -Z when facing yaw 0', () => {
    const input = { ...createMoveInput(), forward: true };

    const delta = computeMoveDelta(input, 0, 0.1, 4);

    expect(delta.dx).toBeCloseTo(0, 6);
    expect(delta.dz).toBeCloseTo(-0.4, 6);
  });

  it('strafes towards +X when facing yaw 0', () => {
    const input = { ...createMoveInput(), right: true };

    const delta = computeMoveDelta(input, 0, 0.1, 4);

    expect(delta.dx).toBeCloseTo(0.4, 6);
    expect(delta.dz).toBeCloseTo(0, 6);
  });

  it('normalises diagonal movement', () => {
    const input = { ...createMoveInput(), forward: true, right: true };

    const delta = computeMoveDelta(input, 0, 0.1, 4);

    expect(Math.hypot(delta.dx, delta.dz)).toBeCloseTo(0.4, 6);
  });

  it('follows the yaw direction', () => {
    const input = { ...createMoveInput(), forward: true };

    const delta = computeMoveDelta(input, Math.PI / 2, 0.1, 4);

    expect(delta.dx).toBeCloseTo(-0.4, 6);
    expect(delta.dz).toBeCloseTo(0, 6);
  });

  it('returns no movement without input or with a zero delta', () => {
    expect(computeMoveDelta(createMoveInput(), 0, 0.1, 4)).toEqual({ dx: 0, dz: 0 });
    expect(
      computeMoveDelta({ ...createMoveInput(), forward: true }, 0, 0, 4),
    ).toEqual({ dx: 0, dz: 0 });
  });
});

describe('sprint speed', () => {
  it('keeps base speed when not sprinting and scales by SPRINT_MULTIPLIER when sprinting', () => {
    expect(resolveMoveSpeed(false)).toBe(MOVE_SPEED);
    expect(resolveMoveSpeed(true)).toBeCloseTo(MOVE_SPEED * SPRINT_MULTIPLIER, 6);
  });
});
