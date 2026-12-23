import { describe, expect, it } from 'vitest';
import {
  isCurrentPlaythroughResponse,
  isPlaythroughState,
  isPortal,
  isSceneLayout,
} from '../api/guards';

function validPlaythrough(): Record<string, unknown> {
  return {
    playthroughId: '1',
    status: 'active',
    version: 1,
    location: { id: 'loc_library', name: '图书馆', description: null },
    layout: {
      id: 'layout_library_v1',
      locationId: 'loc_library',
      layoutVersion: 1,
      schemaVersion: 1,
      compatibleFromVersion: 1,
      spawn: { x: 0, y: 0, z: 0, yaw: 0 },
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
      triggerZones: [
        {
          id: 'zone_library_notice',
          bounds: { minX: -1, minY: 0, minZ: -1, maxX: 1, maxY: 2, maxZ: 1 },
          prompt: '查看公告栏',
          entryNodeId: 'node_library_01',
          completedNodeId: 'node_library_done',
        },
      ], portals: [],
    },
    currentNodeId: null,
    endingNodeId: null,
    endingType: null,
    visibleNode: null,
    visibleChoices: [],
    fragments: [],
    newFragmentIds: [],
  };
}

function layoutOf(state: Record<string, unknown>): Record<string, unknown> {
  return state.layout as Record<string, unknown>;
}

function withLayout(
  mutate: (layout: Record<string, unknown>) => void,
): Record<string, unknown> {
  const state = validPlaythrough();
  mutate(layoutOf(state));
  return state;
}

describe('playthrough state guard', () => {
  it('accepts a valid playthrough state with full layout', () => {
    const state = validPlaythrough();

    expect(isPlaythroughState(state)).toBe(true);
    expect(
      isCurrentPlaythroughResponse({
        hasActivePlaythrough: true,
        playthrough: state,
      }),
    ).toBe(true);
  });

  it('rejects a layout without geometry', () => {
    const state = withLayout((layout) => {
      delete layout.geometry;
    });

    expect(isPlaythroughState(state)).toBe(false);
  });

  it('rejects layout geometry lists that are not arrays', () => {
    const state = withLayout((layout) => {
      layout.geometry = { buildings: {}, colliders: [] };
    });

    expect(isPlaythroughState(state)).toBe(false);
  });

  it('rejects a box with missing or invalid bounds', () => {
    const missingBounds = withLayout((layout) => {
      layout.geometry = {
        buildings: [{ id: 'building_main', type: 'box' }],
        colliders: [],
      };
    });
    const invertedBounds = withLayout((layout) => {
      layout.geometry = {
        buildings: [
          {
            id: 'building_main',
            type: 'box',
            bounds: { minX: 4, minY: 0, minZ: -2, maxX: 4, maxY: 6, maxZ: 2 },
          },
        ],
        colliders: [],
      };
    });
    const nonFiniteBounds = withLayout((layout) => {
      layout.geometry = {
        buildings: [],
        colliders: [
          {
            id: 'fence',
            type: 'box',
            bounds: {
              minX: -4,
              minY: 0,
              minZ: -2,
              maxX: -3,
              maxY: Number.NaN,
              maxZ: 2,
            },
          },
        ],
      };
    });

    expect(isPlaythroughState(missingBounds)).toBe(false);
    expect(isPlaythroughState(invertedBounds)).toBe(false);
    expect(isPlaythroughState(nonFiniteBounds)).toBe(false);
  });

  it('rejects a missing or malformed spawn', () => {
    const missingSpawn = withLayout((layout) => {
      delete layout.spawn;
    });
    const malformedSpawn = withLayout((layout) => {
      layout.spawn = { x: 0, y: 0, z: 0, yaw: 'north' };
    });

    expect(isPlaythroughState(missingSpawn)).toBe(false);
    expect(isPlaythroughState(malformedSpawn)).toBe(false);
  });

  it('rejects malformed trigger zones', () => {
    const notArray = withLayout((layout) => {
      layout.triggerZones = { id: 'zone_library_notice' };
    });
    const missingBounds = withLayout((layout) => {
      layout.triggerZones = [
        {
          id: 'zone_library_notice',
          prompt: '查看公告栏',
          entryNodeId: 'node_library_01',
          completedNodeId: 'node_library_done',
        },
      ];
    });
    const missingPrompt = withLayout((layout) => {
      layout.triggerZones = [
        {
          id: 'zone_library_notice',
          bounds: { minX: -1, minY: 0, minZ: -1, maxX: 1, maxY: 2, maxZ: 1 },
          entryNodeId: 'node_library_01',
          completedNodeId: 'node_library_done',
        },
      ];
    });
    const badBounds = withLayout((layout) => {
      layout.triggerZones = [
        {
          id: 'zone_library_notice',
          bounds: { minX: 1, minY: 0, minZ: -1, maxX: -1, maxY: 2, maxZ: 1 },
          prompt: '查看公告栏',
          entryNodeId: 'node_library_01',
          completedNodeId: 'node_library_done',
        },
      ];
    });

    expect(isPlaythroughState(notArray)).toBe(false);
    expect(isPlaythroughState(missingBounds)).toBe(false);
    expect(isPlaythroughState(missingPrompt)).toBe(false);
    expect(isPlaythroughState(badBounds)).toBe(false);
  });
});

describe('layout and portal guards', () => {
  it('accepts a layout with a valid portals array and rejects missing or malformed portals', () => {
    const layout = layoutOf(validPlaythrough());
    expect(isSceneLayout(layout)).toBe(true);

    const withPortal = {
      ...layout,
      portals: [
        {
          id: 'portal_campus_library',
          bounds: { minX: -2, minY: 0, minZ: -10, maxX: 2, maxY: 2.2, maxZ: -8 },
          prompt: '进入图书馆',
          targetLocationId: 'loc_library',
        },
      ],
    };
    expect(isSceneLayout(withPortal)).toBe(true);
    expect(isSceneLayout({ ...layout, portals: undefined })).toBe(false);
    expect(
      isSceneLayout({
        ...layout,
        portals: [{ id: 'p', prompt: 'x', targetLocationId: 'loc_library' }],
      }),
    ).toBe(false);
    expect(
      isPortal({
        id: 'p',
        bounds: { minX: 0, minY: 0, minZ: 0, maxX: 1, maxY: 1, maxZ: 1 },
        prompt: '进入',
        targetLocationId: 'loc_library',
      }),
    ).toBe(true);
    expect(isPortal({ id: 'p', prompt: '进入' })).toBe(false);
  });
});
