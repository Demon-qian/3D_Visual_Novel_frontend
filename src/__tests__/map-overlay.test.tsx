import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MapOverlay } from '../components/MapOverlay';
import type { PlaythroughProgress } from '../api/progress';
import { makeLayout } from './layout-fixture';

const progress: PlaythroughProgress = {
  hasActivePlaythrough: true,
  playthroughId: '1',
  status: 'active',
  currentLocationId: 'loc_library',
  collectedFragmentCount: 1,
  totalFragmentCount: 5,
  fragments: [],
  locations: [
    {
      id: 'loc_campus',
      name: '校园',
      description: null,
      visited: true,
      completedZones: 1,
      totalZones: 1,
      zones: [
        {
          id: 'zone_campus_notice',
          prompt: '查看校园公告栏',
          entryNodeId: 'node_campus_notice_01',
          completedNodeId: 'node_campus_notice_done',
          completed: true,
        },
      ],
    },
    {
      id: 'loc_library',
      name: '图书馆',
      description: null,
      visited: true,
      completedZones: 1,
      totalZones: 1,
      zones: [
        {
          id: 'zone_library_notice',
          prompt: '查看公告栏',
          entryNodeId: 'node_library_01',
          completedNodeId: 'node_library_done',
          completed: false,
        },
      ],
    },
  ],
};

afterEach(() => {
  cleanup();
});

describe('MapOverlay', () => {
  it('shows the current plan, campus overview, player marker and visited/zone status', () => {
    const library = makeLayout({
      id: 'layout_library_v4',
      locationId: 'loc_library',
      portals: [
        {
          id: 'portal_library_exit',
          bounds: { minX: -2, minY: 0, minZ: -2.4, maxX: 2, maxY: 2.2, maxZ: -1 },
          prompt: '离开图书馆',
          targetLocationId: 'loc_campus',
        },
      ],
    });
    const campus = makeLayout({
      id: 'layout_campus_v1',
      locationId: 'loc_campus',
      geometry: {
        buildings: [
          {
            id: 'bld_campus_library',
            type: 'box',
            bounds: { minX: -18, minY: 0, minZ: 10, maxX: -8, maxY: 5, maxZ: 18 },
          },
        ],
        colliders: [],
      },
      triggerZones: [
        {
          id: 'zone_campus_notice',
          bounds: { minX: 3, minY: 0, minZ: 4, maxX: 9, maxY: 2, maxZ: 7 },
          prompt: '查看校园公告栏',
          entryNodeId: 'node_campus_notice_01',
          completedNodeId: 'node_campus_notice_done',
        },
      ],
      portals: [
        {
          id: 'portal_campus_library',
          bounds: { minX: -15, minY: 0, minZ: 8.4, maxX: -11, maxY: 2.2, maxZ: 10 },
          prompt: '进入图书馆',
          targetLocationId: 'loc_library',
        },
        {
          id: 'portal_campus_old_building',
          bounds: { minX: 11, minY: 0, minZ: 8.4, maxX: 15, maxY: 2.2, maxZ: 10 },
          prompt: '进入旧教学楼',
          targetLocationId: 'loc_old_building',
        },
      ],
    });
    const onClose = vi.fn();

    const { container } = render(
      <MapOverlay
        layout={library}
        locationName="图书馆"
        locationId="loc_library"
        player={{ x: 0, z: 0, yaw: Math.PI }}
        progress={progress}
        campusLayout={campus}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole('dialog', { name: '全屏地图' })).toBeTruthy();
    expect(screen.getAllByText(/当前平面 · 图书馆/).length).toBeGreaterThan(0);
    expect(screen.getByText('校园总览')).toBeTruthy();
    expect(screen.getAllByText(/只做标记与指路/).length).toBeGreaterThan(0);
    expect(screen.getByText('你在这里')).toBeTruthy();
    expect(screen.getAllByText(/校园/).length).toBeGreaterThan(0);
    expect(screen.getByText('图书馆（当前）')).toBeTruthy();
    const titles = Array.from(container.querySelectorAll('title')).map((node) => node.textContent);
    expect(titles).toContain('图书馆楼');
    expect(titles.some((text) => text?.includes('离开图书馆'))).toBe(true);

    // 室内地图：校园总览的指路信息与当前地点一致，并高亮当前地点对应的校园入口门户
    expect(screen.getByText('当前位置：图书馆')).toBeTruthy();
    const libraryEntry = container.querySelector(
      '[data-portal-id="portal_campus_library"]',
    );
    expect(libraryEntry?.getAttribute('data-highlighted')).toBe('true');
    const oldBuildingEntry = container.querySelector(
      '[data-portal-id="portal_campus_old_building"]',
    );
    expect(oldBuildingEntry?.getAttribute('data-highlighted')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: '关闭地图' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
