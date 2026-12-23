import type { SceneLayout, Solid } from '../three/layout';

export function makeLayout(overrides: Partial<SceneLayout> = {}): SceneLayout {
  return {
    id: 'layout_test_v1',
    locationId: 'loc_test',
    layoutVersion: 1,
    schemaVersion: 1,
    compatibleFromVersion: 1,
    spawn: { x: 0, y: 0, z: 0, yaw: 0 },
    geometry: { buildings: [], colliders: [] },
    triggerZones: [
      {
        id: 'zone_test',
        bounds: { minX: -1, minY: 0, minZ: -1, maxX: 1, maxY: 2, maxZ: 1 },
        prompt: '查看公告栏',
        entryNodeId: 'node_entry',
        completedNodeId: 'node_done',
      },
    ],
    portals: [],
    ...overrides,
  };
}

export function makeSolid(
  id: string,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  minY = 0,
  maxY = 3,
): Solid {
  return { id, bounds: { minX, maxX, minZ, maxZ, minY, maxY } };
}
