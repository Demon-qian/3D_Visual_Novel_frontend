import * as THREE from 'three';
import type { LayoutBounds, SceneLayout } from './layout';
import type { QualityTier } from '../store/settings';
import { qualityProfile, resolveVisualEntry, type VisualPropSpec } from './visual-registry';
import { buildProceduralDetails } from './scene-details';
import {
  attachGlbProps,
  type GlbModelLoader,
  type GlbPropsOutcome,
  type GlbVisualState,
} from './glb-props';

export type SceneMarkerKind = 'portal' | 'zone';

export interface BuiltScene {
  scene: THREE.Scene;
  dispose: () => void;
  /** 阶段六：交互高亮（进入门户/触发区时提高描边与透明度）。 */
  setHighlight?: (target: { kind: SceneMarkerKind; id: string } | null) => void;
  /** 阶段六：运行时切换画质（更新雾/阴影/细节层，不重建场景与控制器）。 */
  setQuality?: (tier: QualityTier) => void;
  /** 阶段六：实际使用的视觉来源（程序化 box / GLB 回退说明）。 */
  visualSource?: 'procedural' | 'glb';
  /** 阶段六：视觉回退提示（GLB 加载失败时给出可读提示，不白屏）。 */
  visualNotice?: string | null;
  /** 阶段六第 6 步：GLB 道具加载落定的 Promise（测试/生命周期等待；无 GLB 时立即完成）。 */
  visualReady: Promise<GlbPropsOutcome>;
}

export interface BuildSceneOptions {
  /** 测试/离线注入 GLB 加载器；默认按需动态导入 GLTFLoader。 */
  loadModel?: GlbModelLoader;
  /** GLB 加载落定后的视觉来源/提示回调（供漫游 HUD 展示降级提示）。 */
  onVisualStateChange?: (state: GlbVisualState) => void;
}

const GROUND_MARGIN = 40;
const BUILDING_COLORS = ['#475569', '#3f6212', '#7c2d12', '#1e3a8a', '#6b21a8'] as const;
const FALLBACK_BUILDING_COLOR = '#475569';
const CAMPUS_BUILDING_COLORS: Readonly<Record<string, string>> = {
  bld_campus_library: '#4b5563',
  bld_campus_old_building: '#5b4636',
  bld_campus_rooftop_wing: '#3f4a5c',
  bld_campus_notice_board: '#6b4f3a',
};

/** 阶段六第 6 步前置：按地点/对象语义给建筑与家具上色（校园建筑多色，室内用木/金属/黑板色）。 */
function buildingColor(id: string, index: number): string {
  const map: Readonly<Record<string, string>> = CAMPUS_BUILDING_COLORS;
  if (id in map) {
    return map[id]!;
  }
  const lower = id.toLowerCase();
  if (lower.includes('shelf')) return '#6b4f3a';
  if (
    lower.includes('table') ||
    lower.includes('desk') ||
    lower.includes('podium') ||
    lower.includes('counter')
  ) {
    return '#8b6a4a';
  }
  if (lower.includes('locker')) return '#5b6472';
  if (lower.includes('blackboard')) return '#22303f';
  if (lower.includes('notice')) return '#6b4f3a';
  if (lower.includes('water_tank') || lower.includes('vent')) return '#6b7280';
  if (lower.includes('parapet') || lower.includes('fence') || lower.includes('wall')) return '#475569';
  return BUILDING_COLORS[index % BUILDING_COLORS.length] ?? FALLBACK_BUILDING_COLOR;
}

interface Atmosphere {
  background: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: readonly [number, number, number];
}

/** 阶段六第 6 步前置：按地点切换背景/雾/灯光氛围（默认回退到夜间校园色调）。 */
const ATMOSPHERES: Readonly<Record<string, Atmosphere>> = {
  loc_campus: {
    background: '#0d1524',
    fogColor: '#121b2c',
    fogNear: 42,
    fogFar: 135,
    hemiSky: '#c7d4f5',
    hemiGround: '#1b2433',
    hemiIntensity: 1.1,
    sunColor: '#f6f1df',
    sunIntensity: 1.35,
    sunPosition: [14, 22, 10],
  },
  loc_library: {
    background: '#120f0c',
    fogColor: '#17120e',
    fogNear: 24,
    fogFar: 78,
    hemiSky: '#e6d8c2',
    hemiGround: '#2c231b',
    hemiIntensity: 0.95,
    sunColor: '#ffd8a8',
    sunIntensity: 1.05,
    sunPosition: [-10, 14, 4],
  },
  loc_old_building: {
    background: '#0d1218',
    fogColor: '#121a22',
    fogNear: 22,
    fogFar: 74,
    hemiSky: '#d6deea',
    hemiGround: '#1f252e',
    hemiIntensity: 1.0,
    sunColor: '#ffddb4',
    sunIntensity: 1.1,
    sunPosition: [10, 15, 3],
  },
  loc_rooftop: {
    background: '#081120',
    fogColor: '#0c1829',
    fogNear: 48,
    fogFar: 145,
    hemiSky: '#bfd2ff',
    hemiGround: '#162033',
    hemiIntensity: 1.25,
    sunColor: '#e5edff',
    sunIntensity: 1.5,
    sunPosition: [18, 26, -10],
  },
};

const FALLBACK_ATMOSPHERE = ATMOSPHERES.loc_campus!;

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

export function disposeScene(root: THREE.Object3D): void {
  root.traverse((object) => {
    // InstancedMesh 的 instanceMatrix/instanceColor GPU 缓冲需显式释放
    if (object instanceof THREE.InstancedMesh) {
      object.dispose();
    }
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
  root.clear();
}

/** 按后端下发布局程序化生成场景；阶段六按视觉注册表懒加载低模 GLB 道具（失败回退程序化场景）。 */
export function buildScene(
  layout: SceneLayout,
  quality: QualityTier = 'medium',
  visualEntry: ReturnType<typeof resolveVisualEntry> = resolveVisualEntry(layout),
  options: BuildSceneOptions = {},
): BuiltScene {
  const scene = new THREE.Scene();
  const profile = qualityProfile(quality);
  // 阶段六视觉注册表：GLB 只替换/补充视觉表现，不影响玩法数据
  let visualNotice: string | null = null;
  const propSpecs: VisualPropSpec[] = [];
  if (visualEntry.assetKey !== null) {
    if (visualEntry.props && visualEntry.props.length > 0) {
      propSpecs.push(...visualEntry.props);
    } else if (visualEntry.url) {
      // 兼容单模型注册条目：按 entry 的 offset/scale/yawOffset 摆在出生点锚点
      propSpecs.push({
        assetKey: visualEntry.assetKey,
        url: visualEntry.url,
        license: visualEntry.license ?? '未登记',
        source: visualEntry.source ?? '未登记',
        scale: visualEntry.scale,
        yawOffset: visualEntry.yawOffset,
        placements: [{ anchor: 'spawn', offset: visualEntry.offset }],
      });
    } else {
      visualNotice = `视觉资产 ${visualEntry.assetKey} 未随包提供，已回退程序化场景`;
    }
  }
  const atmosphere = ATMOSPHERES[layout.locationId] ?? FALLBACK_ATMOSPHERE;
  scene.background = new THREE.Color(atmosphere.background);
  if (profile.fog) {
    scene.fog = new THREE.Fog(atmosphere.fogColor, atmosphere.fogNear, atmosphere.fogFar);
  }
  scene.add(
    new THREE.HemisphereLight(
      atmosphere.hemiSky,
      atmosphere.hemiGround,
      atmosphere.hemiIntensity,
    ),
  );
  const sun = new THREE.DirectionalLight(atmosphere.sunColor, atmosphere.sunIntensity);
  sun.position.set(
    atmosphere.sunPosition[0],
    atmosphere.sunPosition[1],
    atmosphere.sunPosition[2],
  );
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
  ground.receiveShadow = true;
  scene.add(ground);

  const configureSunShadow = (enabled: boolean): void => {
    sun.castShadow = enabled;
    if (!enabled) {
      return;
    }
    const shadowExtent =
      Math.max(extent.maxX - extent.minX, extent.maxZ - extent.minZ) / 2 + 8;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -shadowExtent;
    sun.shadow.camera.right = shadowExtent;
    sun.shadow.camera.top = shadowExtent;
    sun.shadow.camera.bottom = -shadowExtent;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 120;
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0005;
  };
  configureSunShadow(profile.shadows);

  const buildingMeshes: THREE.Mesh[] = [];
  layout.geometry.buildings.forEach((box, index) => {
    const color = buildingColor(box.id, index);
    const mesh = createBoxMesh(
      box.bounds,
      new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.05 }),
    );
    mesh.castShadow = profile.shadows;
    mesh.receiveShadow = true;
    buildingMeshes.push(mesh);
    scene.add(mesh);
  });

  for (const box of layout.geometry.colliders) {
    const mesh = createBoxMesh(
      box.bounds,
      new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.6,
        metalness: 0,
        transparent: true,
        opacity: 0.35,
      }),
    );
    mesh.receiveShadow = true;
    scene.add(mesh);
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

  // 程序化细节（窗格/纸片/书脊/储物柜门缝/顶灯/植被/地面引导/地砖网格），画质档位控制密度
  scene.add(buildProceduralDetails(layout, profile.detailLevel));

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

  /** 运行时切换画质：只更新雾/阴影/细节层，不重建场景（保留玩家、输入与相机）。 */
  const setQuality = (tier: QualityTier): void => {
    const nextProfile = qualityProfile(tier);
    if (nextProfile.fog) {
      scene.fog = new THREE.Fog(atmosphere.fogColor, atmosphere.fogNear, atmosphere.fogFar);
    } else {
      scene.fog = null;
    }
    configureSunShadow(nextProfile.shadows);
    for (const mesh of buildingMeshes) {
      mesh.castShadow = nextProfile.shadows;
    }
    // 阴影开关变化时需要让材质重新编译（Three.js 阴影相关 shader 分支）
    scene.traverse((object) => {
      const withMaterial = object as THREE.Object3D & {
        material?: THREE.Material | THREE.Material[];
      };
      if (!withMaterial.material) {
        return;
      }
      const materials = Array.isArray(withMaterial.material)
        ? withMaterial.material
        : [withMaterial.material];
      for (const material of materials) {
        material.needsUpdate = true;
      }
    });
    const existingDetails = scene.getObjectByName('vn-details');
    if (existingDetails) {
      scene.remove(existingDetails);
      disposeScene(existingDetails);
    }
    scene.add(buildProceduralDetails(layout, nextProfile.detailLevel));
  };

  const emptyOutcome: GlbPropsOutcome = {
    loaded: 0,
    failed: 0,
    skipped: 0,
    failedAssetKeys: [],
    aborted: false,
  };
  let glbHandle: ReturnType<typeof attachGlbProps> | null = null;
  const built: BuiltScene = {
    scene,
    setHighlight,
    setQuality,
    visualSource: 'procedural',
    visualNotice,
    visualReady: Promise.resolve(emptyOutcome),
    dispose: () => {
      glbHandle?.dispose();
      markers.clear();
      disposeScene(scene);
    },
  };
  if (propSpecs.length > 0) {
    const handle = attachGlbProps(scene, layout, propSpecs, {
      ...(options.loadModel ? { loadModel: options.loadModel } : {}),
      onStateChange: (state) => {
        built.visualSource = state.visualSource;
        built.visualNotice = state.visualNotice;
        options.onVisualStateChange?.(state);
      },
    });
    glbHandle = handle;
    built.visualReady = handle.ready;
  }
  return built;
}
