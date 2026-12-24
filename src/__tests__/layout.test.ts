import { describe, expect, it } from 'vitest';
import {
  checkLayoutSupport,
  collectSolids,
  layoutFingerprint,
  type SceneLayout,
} from '../three/layout';
import { makeLayout } from './layout-fixture';
import { campusLayouts } from './campus-layouts.fixture';

describe('layout helpers', () => {
  it('collects buildings and colliders as solids', () => {
    const layout = makeLayout({
      geometry: {
        buildings: [
          {
            id: 'building_main',
            type: 'box',
            bounds: { minX: 4, minY: 0, minZ: -2, maxX: 8, maxY: 6, maxZ: 2 },
          },
        ],
        colliders: [
          {
            id: 'fence',
            type: 'box',
            bounds: { minX: -4, minY: 0, minZ: -2, maxX: -3, maxY: 1, maxZ: 2 },
          },
        ],
      },
    });

    expect(collectSolids(layout).map((solid) => solid.id)).toEqual([
      'building_main',
      'fence',
    ]);
  });

  it('collects non-empty solids from all campus layouts', () => {
    const layouts = campusLayouts();
    expect(layouts.map((layout) => layout.locationId)).toEqual([
      'loc_campus',
      'loc_library',
      'loc_old_building',
      'loc_rooftop',
    ]);

    for (const layout of layouts) {
      const solids = collectSolids(layout);
      expect(layout.geometry.buildings.length).toBeGreaterThan(0);
      expect(layout.geometry.colliders.length).toBeGreaterThan(0);
      expect(solids.length).toBe(
        layout.geometry.buildings.length + layout.geometry.colliders.length,
      );
      expect(checkLayoutSupport(layout)).toBeNull();
    }
  });

  it('accepts a supported v1 box layout', () => {
    expect(checkLayoutSupport(makeLayout())).toBeNull();
  });

  it('reports unsupported schema versions and geometry types', () => {
    expect(checkLayoutSupport(makeLayout({ schemaVersion: 2 }))).toMatch(
      /schemaVersion/,
    );
    const unknownGeometry = makeLayout({
      geometry: {
        buildings: [
          {
            id: 'slope',
            type: 'ramp',
            bounds: { minX: 0, minY: 0, minZ: 0, maxX: 1, maxY: 1, maxZ: 1 },
          },
        ],
        colliders: [],
      },
    });
    expect(checkLayoutSupport(unknownGeometry)).toMatch(/几何类型/);
  });

  it('returns a readable error instead of throwing on incomplete layouts', () => {
    const noGeometry = { ...makeLayout(), geometry: undefined } as unknown as SceneLayout;
    const noTriggerZones = {
      ...makeLayout(),
      triggerZones: undefined,
    } as unknown as SceneLayout;
    const badBounds = makeLayout({
      triggerZones: [
        {
          id: 'zone_bad',
          bounds: { minX: 1, minY: 0, minZ: -1, maxX: -1, maxY: 2, maxZ: 1 },
          prompt: '坏触发区',
          entryNodeId: 'node_entry',
          completedNodeId: 'node_done',
        },
      ],
    });

    expect(checkLayoutSupport(noGeometry)).toBe('布局缺少有效的 geometry 数据');
    expect(checkLayoutSupport(noTriggerZones)).toBe('布局缺少有效的 triggerZones 数据');
    expect(checkLayoutSupport(badBounds)).toBe('布局触发区数据非法');
  });

  it('produces a stable fingerprint that changes with layout content', () => {
    const base = makeLayout();
    const identical = makeLayout();
    const movedSpawn = makeLayout({ spawn: { x: 2, y: 0, z: 0, yaw: 0 } });

    expect(layoutFingerprint(base)).toBe(layoutFingerprint(identical));
    expect(layoutFingerprint(base)).not.toBe(layoutFingerprint(movedSpawn));
  });
});
