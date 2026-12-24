import * as THREE from 'three';
import type { LayoutBounds, SceneLayout } from './layout';
import type { QualityTier } from '../store/settings';
import { qualityProfile, resolveVisualEntry } from './visual-registry';

export type SceneMarkerKind = 'portal' | 'zone';

export interface BuiltScene {
  scene: THREE.Scene;
  dispose: () => void;
  /** 阶段六：交互高亮（进入门户/触发区时提高描边与透明度）。 */
  setHighlight?: (target: { kind: SceneMarkerKind; id: string } | null) => void;
  /** 阶段六：实际使用的视觉来源（程序化 box / GLB 回退说明）。 */
  visualSource?: 'procedural' | 'glb';
  /** 阶段六：视觉回退提示（GLB 加载失败时给出可读提示，不白屏）。 */
  visualNotice?: string | null;
}

const GROUND_MARGIN = 40;
const BUILDING_COLORS = ['#475569', '#3f6212', '#7c2d12', '#1e3a8a', '#6b21a8'] as const;
const FALLBACK_BUILDING_COLOR = '#475569';

/** 读取 styles.css 的设计 token；无 DOM 或未定义时回退默认值（Three.js 不直接支持 var()）。 */
function cssColor(name: string, fallback: string): string {
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') {
    return fallback;
  }
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}
const TEXTURE_KEYS = [
  'map',
  'alphaMap',
  'aoMap',
  'emissiveMap',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
] as const;

interface Extent {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function computeExtent(layout: SceneLayout): Extent {
  const extent: Extent = {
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
  for (const box of [...layout.geometry.buildings, ...layout.geometry.colliders]) {
    include(box.bounds);
  }
  for (const zone of layout.triggerZones) {
    include(zone.bounds);
  }
  for (const portal of layout.portals ?? []) {
    include(portal.bounds);
  }
  return extent;
}

function createBoxMesh(bounds: LayoutBounds, material: THREE.Material): THREE.Mesh {
  const geometry = new THREE.BoxGeometry(
    bounds.maxX - bounds.minX,
    bounds.maxY - bounds.minY,
    bounds.maxZ - bounds.minZ,
  );
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(
    (bounds.minX + bounds.maxX) / 2,
    (bounds.minY + bounds.maxY) / 2,
    (bounds.minZ + bounds.maxZ) / 2,
  );
  return mesh;
}

function disposeMaterial(material: THREE.Material): void {
  const record = material as unknown as Record<string, unknown>;
  for (const key of TEXTURE_KEYS) {
    const value = record[key];
    if (value instanceof THREE.Texture) {
      value.dispose();
    }
  }
  material.dispose();
}

export function disposeScene(scene: THREE.Scene): void {
  scene.traverse((object) => {
    const withGeometry = object as THREE.Object3D & { geometry?: THREE.BufferGeometry };
    withGeometry.geometry?.dispose();
    const withMaterial = object as THREE.Object3D & {
      material?: THREE.Material | THREE.Material[];
    };
    const material = withMaterial.material;
    if (Array.isArray(material)) {
      for (const item of material) {
        disposeMaterial(item);
      }
    } else if (material) {
      disposeMaterial(material);
    }
  });
  scene.clear();
}

/** 按后端下发布局程序化生成场景：地面、建筑、碰撞体与触发区标记，不使用外部模型或贴图。 */
export function buildScene(
  layout: SceneLayout,
  quality: QualityTier = 'medium',
  visualEntry: ReturnType<typeof resolveVisualEntry> = resolveVisualEntry(layout),
): BuiltScene {
  const scene = new THREE.Scene();
  const profile = qualityProfile(quality);
  // 阶段六视觉注册表：当前全部回退程序化 box；后续 GLB 只替换视觉表现，不影响玩法数据
  let visualNotice: string | null = null;
  if (visualEntry.assetKey !== null && visualEntry.url === undefined) {
    visualNotice = `视觉资产 ${visualEntry.assetKey} 未随包提供，已回退程序化场景`;
  }
  scene.background = new THREE.Color('#0f172a');
  if (profile.fog) {
    scene.fog = new THREE.Fog('#0f172a', 38, 120);
  }
  scene.add(new THREE.HemisphereLight('#cbd5f5', '#1e293b', 1.1));
  const sun = new THREE.DirectionalLight('#f8fafc', 1.4);
  sun.position.set(12, 20, 8);
  scene.add(sun);

  const extent = computeExtent(layout);
  const centerX = (extent.minX + extent.maxX) / 2;
  const centerZ = (extent.minZ + extent.maxZ) / 2;
  const size =
    Math.max(extent.maxX - extent.minX, extent.maxZ - extent.minZ) + GROUND_MARGIN * 2;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.9, metalness: 0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(centerX, layout.spawn.y, centerZ);
  scene.add(ground);

  layout.geometry.buildings.forEach((box, index) => {
    const color = BUILDING_COLORS[index % BUILDING_COLORS.length] ?? FALLBACK_BUILDING_COLOR;
    scene.add(
      createBoxMesh(
        box.bounds,
        new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.05 }),
      ),
    );
  });

  for (const box of layout.geometry.colliders) {
    scene.add(
      createBoxMesh(
        box.bounds,
        new THREE.MeshStandardMaterial({
          color: '#94a3b8',
          roughness: 0.6,
          metalness: 0,
          transparent: true,
          opacity: 0.35,
        }),
      ),
    );
  }

  const markers = new Map<
    string,
    {
      kind: SceneMarkerKind;
      fill: THREE.MeshBasicMaterial;
      edge: THREE.LineBasicMaterial;
      baseOpacity: number;
      highlightOpacity: number;
      baseColor: string;
      highlightColor: string;
    }
  >();

  const addMarker = (
    kind: SceneMarkerKind,
    id: string,
    bounds: LayoutBounds,
    baseColor: string,
    highlightColor: string,
    baseOpacity: number,
    highlightOpacity: number,
  ): void => {
    const fill = new THREE.MeshBasicMaterial({
      color: baseColor,
      transparent: true,
      opacity: baseOpacity,
      depthWrite: false,
    });
    const mesh = createBoxMesh(bounds, fill);
    const edge = new THREE.LineBasicMaterial({ color: baseColor });
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(mesh.geometry),
      edge,
    );
    edges.position.copy(mesh.position);
    scene.add(mesh, edges);
    markers.set(`${kind}:${id}`, {
      kind,
      fill,
      edge,
      baseOpacity,
      highlightOpacity,
      baseColor,
      highlightColor,
    });
  };

  const zoneColor = cssColor('--vn-color-zone', '#22d3ee');
  const zoneHighlightColor = cssColor('--vn-color-zone-strong', '#67e8f9');
  const portalColor = cssColor('--vn-color-accent', '#c2653c');
  const portalHighlightColor = cssColor('--vn-color-accent-strong', '#d8794c');
  for (const zone of layout.triggerZones) {
    addMarker('zone', zone.id, zone.bounds, zoneColor, zoneHighlightColor, 0.18, 0.32);
  }
  for (const portal of layout.portals ?? []) {
    addMarker('portal', portal.id, portal.bounds, portalColor, portalHighlightColor, 0.2, 0.42);
  }

  const setHighlight = (
    target: { kind: SceneMarkerKind; id: string } | null,
  ): void => {
    for (const [key, marker] of markers) {
      const active =
        target !== null && key === `${target.kind}:${target.id}`;
      marker.fill.opacity = active ? marker.highlightOpacity : marker.baseOpacity;
      marker.fill.color.set(active ? marker.highlightColor : marker.baseColor);
      marker.edge.color.set(active ? marker.highlightColor : marker.baseColor);
    }
  };

  return {
    scene,
    setHighlight,
    visualSource: 'procedural',
    visualNotice,
    dispose: () => {
      markers.clear();
      disposeScene(scene);
    },
  };
}
