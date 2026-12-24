import * as THREE from 'three';
import type { DetailLevel } from '../store/settings';
import type { LayoutBounds, SceneLayout } from './layout';

/**
 * 阶段六第 6 步前置：基于后端下发布局数据生成程序化细节（零外部资产、零贴图）。
 * 全部细节放在一个 `vn-details` 分组中，画质档位 `detailLevel` 控制密度：
 *   0 低：仅关闭小细节（保留基础场景）；
 *   1 中：窗格/纸片/书脊/灯具/顶盖等按中等密度生成；
 *   2 高：更高密度 + 更多植被/灯具/窗格。
 * 细节仅影响视觉表现，不改变碰撞、触发、门户与剧情数据。
 */

interface InstanceItem {
  position: [number, number, number];
  scale: [number, number, number];
  rotationY?: number;
  color?: string;
}

type FaceAxis = 'x' | 'z';

interface FacingFace {
  axis: FaceAxis;
  /** 外法线方向：-1 表示 min 面，+1 表示 max 面。 */
  sign: -1 | 1;
  /** 面所在坐标（x 或 z）。 */
  fixed: number;
  horizontalMin: number;
  horizontalMax: number;
  minY: number;
  maxY: number;
}

const PAPER_COLORS = ['#f4eee0', '#ebe2ce', '#ddd0b4', '#c2653c', '#e9d7b0'] as const;
const BOOK_COLORS = [
  '#8b3a2e',
  '#c2653c',
  '#3f6212',
  '#1e3a8a',
  '#6b21a8',
  '#b08968',
  '#475569',
  '#92400e',
  '#0f766e',
] as const;
const TREE_COLORS = ['#14532d', '#166534', '#3f6212', '#1f4d2e'] as const;

function hashText(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createRng(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function pick<T>(list: readonly T[], random: () => number, fallback: T): T {
  return list[Math.floor(random() * list.length) % list.length] ?? fallback;
}

function addInstancedMesh(
  parent: THREE.Object3D,
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  items: readonly InstanceItem[],
): THREE.InstancedMesh | null {
  if (items.length === 0) {
    geometry.dispose();
    material.dispose();
    return null;
  }
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  mesh.name = name;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  items.forEach((item, index) => {
    dummy.position.set(item.position[0], item.position[1], item.position[2]);
    dummy.rotation.set(0, item.rotationY ?? 0, 0);
    dummy.scale.set(item.scale[0], item.scale[1], item.scale[2]);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    if (item.color !== undefined) {
      mesh.setColorAt(index, color.set(item.color));
    }
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
  }
  parent.add(mesh);
  return mesh;
}

function makeFace(bounds: LayoutBounds, axis: FaceAxis, sign: -1 | 1): FacingFace {
  if (axis === 'x') {
    return {
      axis,
      sign,
      fixed: sign < 0 ? bounds.minX : bounds.maxX,
      horizontalMin: bounds.minZ,
      horizontalMax: bounds.maxZ,
      minY: bounds.minY,
      maxY: bounds.maxY,
    };
  }
  return {
    axis,
    sign,
    fixed: sign < 0 ? bounds.minZ : bounds.maxZ,
    horizontalMin: bounds.minX,
    horizontalMax: bounds.maxX,
    minY: bounds.minY,
    maxY: bounds.maxY,
  };
}

function faceDistance(face: FacingFace, spawn: { x: number; z: number }): number {
  return face.axis === 'x' ? Math.abs(spawn.x - face.fixed) : Math.abs(spawn.z - face.fixed);
}

/** 取朝向出生点且离出生点最近的面作为“正面”（保证细节贴在玩家能看到的一侧）。 */
function frontFace(bounds: LayoutBounds, spawn: { x: number; z: number }): FacingFace {
  const candidates: FacingFace[] = [];
  if (spawn.x <= bounds.minX) candidates.push(makeFace(bounds, 'x', -1));
  if (spawn.x >= bounds.maxX) candidates.push(makeFace(bounds, 'x', 1));
  if (spawn.z <= bounds.minZ) candidates.push(makeFace(bounds, 'z', -1));
  if (spawn.z >= bounds.maxZ) candidates.push(makeFace(bounds, 'z', 1));
  if (candidates.length === 0) {
    // 出生点在体块内部（理论上不会发生）：退回最近的面
    const all = [
      makeFace(bounds, 'x', -1),
      makeFace(bounds, 'x', 1),
      makeFace(bounds, 'z', -1),
      makeFace(bounds, 'z', 1),
    ];
    return all.sort((a, b) => faceDistance(a, spawn) - faceDistance(b, spawn))[0]!;
  }
  return candidates.sort((a, b) => faceDistance(a, spawn) - faceDistance(b, spawn))[0]!;
}

/** 面在水平方向（x 或 z）与竖直方向的等距分布点（两端留白，至少 1 个）。 */
function spreadPositions(min: number, max: number, spacing: number): number[] {
  const width = max - min;
  if (width <= 0 || spacing <= 0) {
    return [];
  }
  const count = Math.max(1, Math.floor(width / spacing));
  const positions: number[] = [];
  for (let index = 0; index < count; index += 1) {
    positions.push(min + (width / (count + 1)) * (index + 1));
  }
  return positions;
}

/**
 * 把一个平面元素贴到指定面外侧（offset 为离面距离）。
 * 返回世界坐标与平面绕 Y 的朝向（PlaneGeometry 默认法线 +Z）。
 */
function facePlacement(
  face: FacingFace,
  along: number,
  y: number,
  offset: number,
): { position: [number, number, number]; rotationY: number } {
  if (face.axis === 'x') {
    return {
      position: [face.fixed + face.sign * offset, y, along],
      rotationY: face.sign < 0 ? -Math.PI / 2 : Math.PI / 2,
    };
  }
  return {
    position: [along, y, face.fixed + face.sign * offset],
    rotationY: face.sign < 0 ? Math.PI : 0,
  };
}

function computeDetailExtent(layout: SceneLayout): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} {
  const extent = {
    minX: layout.spawn.x,
    maxX: layout.spawn.x,
    minZ: layout.spawn.z,
    maxZ: layout.spawn.z,
  };
  const include = (bounds: LayoutBounds): void => {
    extent.minX = Math.min(extent.minX, bounds.minX);
    extent.maxX = Math.max(extent.maxX, bounds.maxX);
    extent.minZ = Math.min(extent.minZ, bounds.minZ);
    extent.maxZ = Math.max(extent.maxZ, bounds.maxZ);
  };
  for (const box of layout.geometry.buildings) include(box.bounds);
  for (const box of layout.geometry.colliders) include(box.bounds);
  for (const zone of layout.triggerZones) include(zone.bounds);
  for (const portal of layout.portals ?? []) include(portal.bounds);
  return extent;
}

function isInsideExpanded(
  x: number,
  z: number,
  bounds: LayoutBounds,
  pad: number,
): boolean {
  return (
    x >= bounds.minX - pad &&
    x <= bounds.maxX + pad &&
    z >= bounds.minZ - pad &&
    z <= bounds.maxZ + pad
  );
}

/** 建筑/家具顶盖细边（所有地点；低画质跳过）。 */
function buildTrims(layout: SceneLayout, level: DetailLevel, group: THREE.Group): void {
  if (level === 0) {
    return;
  }
  const items: InstanceItem[] = [];
  layout.geometry.buildings.forEach((box, index) => {
    const b = box.bounds;
    const height = b.maxY - b.minY;
    if (height < 0.6) {
      return;
    }
    items.push({
      position: [(b.minX + b.maxX) / 2, b.maxY + 0.035, (b.minZ + b.maxZ) / 2],
      scale: [b.maxX - b.minX + 0.12, 0.07, b.maxZ - b.minZ + 0.12],
      color: index % 2 === 0 ? '#cbd5e1' : '#94a3b8',
    });
  });
  addInstancedMesh(
    group,
    'vn-trims',
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65, metalness: 0.08 }),
    items,
  );
}

/** 校园建筑窗格（InstancedMesh 一次绘制；仅 loc_campus）。 */
function buildCampusWindows(
  layout: SceneLayout,
  level: DetailLevel,
  group: THREE.Group,
  random: () => number,
): void {
  if (level === 0 || layout.locationId !== 'loc_campus') {
    return;
  }
  const spacingH = level >= 2 ? 1.85 : 2.6;
  const spacingV = level >= 2 ? 1.55 : 1.95;
  const items: InstanceItem[] = [];
  for (const box of layout.geometry.buildings) {
    const b = box.bounds;
    const height = b.maxY - b.minY;
    if (height < 2.8) {
      continue;
    }
    const front = frontFace(b, layout.spawn);
    const perpendicular: FaceAxis = front.axis === 'x' ? 'z' : 'x';
    const faces = [front, makeFace(b, perpendicular, -1), makeFace(b, perpendicular, 1)];
    for (const face of faces) {
      const width = face.horizontalMax - face.horizontalMin;
      if (width < spacingH * 0.75) {
        continue;
      }
      const cols = spreadPositions(face.horizontalMin, face.horizontalMax, spacingH);
      const rows = spreadPositions(face.minY + 0.3, face.maxY - 0.2, spacingV);
      for (const y of rows) {
        for (const along of cols) {
          const place = facePlacement(face, along, y, 0.028);
          const roll = random();
          const color = roll < 0.58 ? '#f6dcae' : roll < 0.8 ? '#c8b58d' : '#334155';
          items.push({
            position: place.position,
            rotationY: place.rotationY,
            scale: [0.62, 0.86, 1],
            color,
          });
        }
      }
    }
  }
  addInstancedMesh(
    group,
    'vn-windows',
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    }),
    items,
  );
}

/** 公告栏/黑板纸片细节（校园公告栏、图书馆公告栏、旧教学楼黑板）。 */
function buildPaperNotes(
  layout: SceneLayout,
  level: DetailLevel,
  group: THREE.Group,
  random: () => number,
): void {
  if (level === 0) {
    return;
  }
  const spacing = level >= 2 ? 0.52 : 0.82;
  const items: InstanceItem[] = [];
  for (const box of layout.geometry.buildings) {
    const id = box.id.toLowerCase();
    if (!id.includes('notice') && !id.includes('blackboard')) {
      continue;
    }
    const face = frontFace(box.bounds, layout.spawn);
    const cols = spreadPositions(face.horizontalMin, face.horizontalMax, spacing);
    const rows = spreadPositions(face.minY + 0.35, face.maxY - 0.35, level >= 2 ? 0.58 : 0.82);
    for (const y of rows) {
      for (const along of cols) {
        if (random() < 0.16) {
          continue;
        }
        const place = facePlacement(face, along, y, 0.035);
        items.push({
          position: place.position,
          rotationY: place.rotationY,
          scale: [0.26 + random() * 0.14, 0.32 + random() * 0.16, 1],
          color: pick(PAPER_COLORS, random, '#f4eee0'),
        });
      }
    }
  }
  addInstancedMesh(
    group,
    'vn-notes',
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
    }),
    items,
  );
}

/** 旧教学楼储物柜门缝。 */
function buildLockerSeams(
  layout: SceneLayout,
  level: DetailLevel,
  group: THREE.Group,
): void {
  if (level === 0) {
    return;
  }
  const spacing = level >= 2 ? 0.45 : 0.72;
  const items: InstanceItem[] = [];
  for (const box of layout.geometry.buildings) {
    if (!box.id.toLowerCase().includes('locker')) {
      continue;
    }
    const face = frontFace(box.bounds, layout.spawn);
    const height = (face.maxY - face.minY) * 0.86;
    const y = (face.minY + face.maxY) / 2;
    for (const along of spreadPositions(face.horizontalMin, face.horizontalMax, spacing)) {
      const place = facePlacement(face, along, y, 0.035);
      items.push({
        position: place.position,
        rotationY: place.rotationY,
        scale: [0.022, height, 1],
        color: '#0b1220',
      });
    }
  }
  addInstancedMesh(
    group,
    'vn-locker-seams',
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.6,
    }),
    items,
  );
}

/** 旧教学楼黑板下方的粉笔槽。 */
function buildChalkTray(layout: SceneLayout, level: DetailLevel, group: THREE.Group): void {
  if (level === 0) {
    return;
  }
  const items: InstanceItem[] = [];
  for (const box of layout.geometry.buildings) {
    if (!box.id.toLowerCase().includes('blackboard')) {
      continue;
    }
    const face = frontFace(box.bounds, layout.spawn);
    const width = (face.horizontalMax - face.horizontalMin) * 0.92;
    const center = facePlacement(
      face,
      (face.horizontalMin + face.horizontalMax) / 2,
      face.minY + 0.16,
      0.07,
    );
    items.push({
      position: center.position,
      scale: face.axis === 'x' ? [0.1, 0.07, width] : [width, 0.07, 0.1],
    });
  }
  addInstancedMesh(
    group,
    'vn-chalk-trays',
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: '#3f3a33', roughness: 0.85 }),
    items,
  );
}

/** 图书馆书架书脊（InstancedMesh；仅 loc_library）。 */
function buildBookSpines(
  layout: SceneLayout,
  level: DetailLevel,
  group: THREE.Group,
  random: () => number,
): void {
  if (level === 0 || layout.locationId !== 'loc_library') {
    return;
  }
  const spacing = level >= 2 ? 0.24 : 0.34;
  const items: InstanceItem[] = [];
  for (const box of layout.geometry.buildings) {
    if (!box.id.toLowerCase().startsWith('lib_shelf')) {
      continue;
    }
    const face = frontFace(box.bounds, layout.spawn);
    const rows = spreadPositions(face.minY + 0.35, face.maxY - 0.25, level >= 2 ? 0.95 : 1.3);
    const cols = spreadPositions(
      face.horizontalMin + 0.12,
      face.horizontalMax - 0.12,
      spacing,
    );
    for (const y of rows) {
      for (const along of cols) {
        if (random() < 0.15) {
          continue;
        }
        const place = facePlacement(face, along, y, 0.07);
        const height = 0.4 + random() * 0.22;
        const color = pick(BOOK_COLORS, random, '#8b3a2e');
        items.push({
          position: place.position,
          scale: face.axis === 'x' ? [0.12, height, 0.17] : [0.17, height, 0.12],
          color,
        });
      }
    }
  }
  addInstancedMesh(
    group,
    'vn-book-spines',
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }),
    items,
  );
}

/** 室内暖色顶灯条 + 一盏暖色点光（图书馆/旧教学楼）。 */
function buildInteriorLamps(
  layout: SceneLayout,
  level: DetailLevel,
  group: THREE.Group,
): void {
  if (
    level === 0 ||
    (layout.locationId !== 'loc_library' && layout.locationId !== 'loc_old_building')
  ) {
    return;
  }
  const extent = computeDetailExtent(layout);
  const width = extent.maxX - extent.minX;
  const depth = extent.maxZ - extent.minZ;
  const centerX = (extent.minX + extent.maxX) / 2;
  const centerZ = (extent.minZ + extent.maxZ) / 2;
  const alongX = width >= depth;
  const count = level >= 2 ? 5 : 3;
  const span = (alongX ? width : depth) * 0.55;
  const items: InstanceItem[] = [];
  for (let index = 0; index < count; index += 1) {
    const offset = (index / (count - 1) - 0.5) * span;
    const x = centerX + (alongX ? offset : 0);
    const z = centerZ + (alongX ? 0 : offset);
    items.push({
      position: [x, layout.spawn.y + 3.05, z],
      scale: alongX ? [1.5, 0.07, 0.26] : [0.26, 0.07, 1.5],
    });
  }
  addInstancedMesh(
    group,
    'vn-lamps',
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: '#ffe7bd' }),
    items,
  );
  const warmLight = new THREE.PointLight('#ffcf9a', level >= 2 ? 1 : 0.65, 22, 2);
  warmLight.name = 'vn-warm-light';
  warmLight.position.set(centerX, layout.spawn.y + 2.6, centerZ);
  group.add(warmLight);
}

/** 低模程序化植被（仅 loc_campus；树干 + 树冠各一次 InstancedMesh 绘制）。 */
function buildCampusTrees(
  layout: SceneLayout,
  level: DetailLevel,
  group: THREE.Group,
  random: () => number,
): void {
  if (level === 0 || layout.locationId !== 'loc_campus') {
    return;
  }
  const cap = level >= 2 ? 14 : 8;
  const extent = computeDetailExtent(layout);
  const obstacles: LayoutBounds[] = [
    ...layout.geometry.buildings.map((box) => box.bounds),
    ...layout.geometry.colliders.map((box) => box.bounds),
    ...layout.triggerZones.map((zone) => zone.bounds),
    ...(layout.portals ?? []).map((portal) => portal.bounds),
  ];
  const trunks: InstanceItem[] = [];
  const canopies: InstanceItem[] = [];
  const step = 2.3;
  for (
    let x = extent.minX - 3;
    x <= extent.maxX + 3 && trunks.length < cap;
    x += step
  ) {
    for (
      let z = extent.minZ - 3;
      z <= extent.maxZ + 3 && trunks.length < cap;
      z += step
    ) {
      if (Math.hypot(x - layout.spawn.x, z - layout.spawn.z) < 5) {
        continue;
      }
      if (obstacles.some((bounds) => isInsideExpanded(x, z, bounds, 0.9))) {
        continue;
      }
      if (random() < 0.45) {
        continue;
      }
      const height = 1.7 + random() * 0.9;
      const scale = 0.9 + random() * 0.45;
      const baseY = layout.spawn.y;
      const color = pick(TREE_COLORS, random, '#14532d');
      trunks.push({
        position: [x, baseY + height / 2, z],
        scale: [1, height, 1],
      });
      canopies.push({
        position: [x, baseY + height + 0.25 * scale, z],
        scale: [scale, scale * 1.1, scale],
        color,
      });
    }
  }
  addInstancedMesh(
    group,
    'vn-tree-trunks',
    new THREE.CylinderGeometry(0.07, 0.11, 1, 6),
    new THREE.MeshStandardMaterial({ color: '#4a3525', roughness: 0.9 }),
    trunks,
  );
  addInstancedMesh(
    group,
    'vn-tree-canopies',
    new THREE.IcosahedronGeometry(0.68, 0),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }),
    canopies,
  );
}

/** 非校园场景：细地砖网格线（单次 LineSegments 绘制）。 */
function buildFloorGrid(
  layout: SceneLayout,
  level: DetailLevel,
  group: THREE.Group,
): void {
  if (level === 0 || layout.locationId === 'loc_campus') {
    return;
  }
  const extent = computeDetailExtent(layout);
  const width = extent.maxX - extent.minX;
  const depth = extent.maxZ - extent.minZ;
  const size = Math.max(width, depth) + 4;
  const divisions = level >= 2 ? 36 : 24;
  const grid = new THREE.GridHelper(size, divisions, '#94a3b8', '#64748b');
  grid.name = 'vn-floor-grid';
  grid.position.set(
    (extent.minX + extent.maxX) / 2,
    layout.spawn.y + 0.008,
    (extent.minZ + extent.maxZ) / 2,
  );
  const gridMaterial = grid.material as THREE.Material | THREE.Material[];
  const materials: THREE.Material[] = Array.isArray(gridMaterial)
    ? gridMaterial
    : [gridMaterial];
  for (const material of materials) {
    material.transparent = true;
    material.opacity = level >= 2 ? 0.14 : 0.1;
    material.depthWrite = false;
  }
  group.add(grid);
}

/** 出生点到各门户的地面引导条（所有有门户的布局；单次 InstancedMesh 绘制）。 */
function buildGroundPaths(
  layout: SceneLayout,
  level: DetailLevel,
  group: THREE.Group,
): void {
  if (level === 0) {
    return;
  }
  const portals = layout.portals ?? [];
  if (portals.length === 0) {
    return;
  }
  const items: InstanceItem[] = [];
  const { x: spawnX, z: spawnZ, y: spawnY } = layout.spawn;
  for (const portal of portals) {
    const centerX = (portal.bounds.minX + portal.bounds.maxX) / 2;
    const centerZ = (portal.bounds.minZ + portal.bounds.maxZ) / 2;
    const dx = centerX - spawnX;
    const dz = centerZ - spawnZ;
    const length = Math.hypot(dx, dz);
    if (length < 0.8) {
      continue;
    }
    const width = layout.locationId === 'loc_campus' ? 1.6 : 1.2;
    items.push({
      position: [spawnX + dx / 2, spawnY + 0.012, spawnZ + dz / 2],
      rotationY: Math.atan2(dx, dz),
      scale: [width, 0.02, length],
    });
  }
  addInstancedMesh(
    group,
    'vn-ground-paths',
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({
      color: '#3b4b60',
      roughness: 0.95,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
    items,
  );
}

/** 按布局与画质档位生成全部程序化细节（返回单个 `vn-details` 分组）。 */
export function buildProceduralDetails(layout: SceneLayout, level: DetailLevel): THREE.Group {
  const group = new THREE.Group();
  group.name = 'vn-details';
  if (level === 0) {
    return group;
  }
  const random = createRng(hashText(`${layout.id}:${layout.layoutVersion}:${layout.locationId}`));
  buildTrims(layout, level, group);
  buildCampusWindows(layout, level, group, random);
  buildPaperNotes(layout, level, group, random);
  buildLockerSeams(layout, level, group);
  buildChalkTray(layout, level, group);
  buildBookSpines(layout, level, group, random);
  buildInteriorLamps(layout, level, group);
  buildCampusTrees(layout, level, group, random);
  buildFloorGrid(layout, level, group);
  buildGroundPaths(layout, level, group);
  return group;
}
