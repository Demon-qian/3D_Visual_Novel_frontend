import { describe, expect, it } from 'vitest';
import {
  buildMinimapModel,
  minimapPlayerPoints,
  projectBounds,
  projectToMinimap,
} from '../three/minimap';
import { makeLayout } from './layout-fixture';

describe('minimap helpers', () => {
  it('builds a square extent from spawn, buildings, colliders, zones and portals', () => {
    const layout = makeLayout({
      geometry: {
        buildings: [
          {
            id: 'bld_main',
            type: 'box',
            bounds: { minX: -18, minY: 0, minZ: 10, maxX: -8, maxY: 5, maxZ: 18 },
          },
        ],
        colliders: [],
      },
      portals: [
        {
          id: 'portal_campus_library',
          bounds: { minX: -15, minY: 0, minZ: 8.4, maxX: -11, maxY: 2.2, maxZ: 10 },
          prompt: '进入图书馆',
          targetLocationId: 'loc_library',
        },
      ],
    });
    const model = buildMinimapModel(layout, 4);
    const width = model.extent.maxX - model.extent.minX;
    const height = model.extent.maxZ - model.extent.minZ;
    expect(width).toBeCloseTo(height, 6);
    expect(model.extent.minX).toBeLessThanOrEqual(-18);
    expect(model.extent.maxX).toBeGreaterThanOrEqual(1);
    expect(model.buildings).toHaveLength(1);
    expect(model.portals).toHaveLength(1);
    expect(model.triggerZones).toHaveLength(1);
  });

  it('projects world coordinates into the square SVG viewBox', () => {
    const extent = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
    expect(projectToMinimap(extent, -10, -10, 120)).toEqual({ x: 0, y: 0 });
    expect(projectToMinimap(extent, 10, 10, 120)).toEqual({ x: 120, y: 120 });
    expect(projectToMinimap(extent, 0, 0, 120)).toEqual({ x: 60, y: 60 });
    const rect = projectBounds(
      extent,
      { minX: -5, minY: 0, minZ: -5, maxX: 5, maxY: 2, maxZ: 5 },
      120,
    );
    expect(rect).toEqual({ x: 30, y: 30, width: 60, height: 60 });
  });

  it('renders a player arrow pointing along the camera forward direction', () => {
    const extent = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
    const facingMinusZ = minimapPlayerPoints(extent, { x: 0, z: 0, yaw: 0 }, 120);
    const facingPlusZ = minimapPlayerPoints(extent, { x: 0, z: 0, yaw: Math.PI }, 120);
    expect(facingMinusZ).not.toBe(facingPlusZ);
    const tipOf = (points: string): [number, number] => {
      const [x, y] = points.split(' ')[0]?.split(',') ?? [];
      return [Number(x), Number(y)];
    };
    expect(tipOf(facingMinusZ)[1]).toBeLessThan(60);
    expect(tipOf(facingPlusZ)[1]).toBeGreaterThan(60);
  });
});
