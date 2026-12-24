import * as THREE from 'three';
import type { LayoutBounds, SceneLayout } from './layout';
import type { GlbPlacement, MaterialTintRule, VisualPropSpec } from './visual-registry';

/**
 * 阶段六第 6 步：按地点懒加载低模 GLB 道具（按语义锚点摆放、失败回退、可释放）。
 * 只负责视觉表现，不参与碰撞/触发/门户/剧情；玩法数据仍以布局下发的几何为准。
 */

export type GlbModelLoader = (url: string) => Promise<THREE.Object3D>;

export interface GlbPropsOutcome {
  /** 成功加载并挂载的模型数（按资产条目计）。 */
  loaded: number;
  /** 加载失败的模型数（按资产条目计）。 */
  failed: number;
  /** 锚点缺失/无效而跳过的摆放数。 */
  skipped: number;
  failedAssetKeys: string[];
  /** 场景已释放或提前中断时为 true。 */
  aborted: boolean;
}

export interface GlbVisualState {
  visualSource: 'procedural' | 'glb';
  visualNotice: string | null;
}

export interface GlbPropsOptions {
  /** 测试/离线可注入加载器；默认按需动态导入 GLTFLoader 并加载 `url`。 */
  loadModel?: GlbModelLoader;
  /** 全部加载结束后的视觉状态（用于更新场景来源与可读回退提示）。 */
  onStateChange?: (state: GlbVisualState) => void;
}

export interface GlbPropsHandle {
  /** 全部 GLB 加载落定（或 dispose 中断）后 resolve。 */
  ready: Promise<GlbPropsOutcome>;
  dispose: () => void;
}

interface ResolvedPlacement {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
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

const MAX_REPEAT_COUNT = 64;

async function loadDefaultGlbModel(url: string): Promise<THREE.Object3D> {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const gltf = await new GLTFLoader().loadAsync(url);
  return gltf.scene;
}

function resolveAnchor(layout: SceneLayout, placement: GlbPlacement): { x: number; y: number; z: number } | null {
  if (placement.anchor === 'spawn') {
    return { x: layout.spawn.x, y: layout.spawn.y, z: layout.spawn.z };
  }
  if (!placement.id) {
    return null;
  }
  let bounds: LayoutBounds | undefined;
  if (placement.anchor === 'building') {
    bounds = layout.geometry.buildings.find((item) => item.id === placement.id)?.bounds;
  } else if (placement.anchor === 'trigger') {
    bounds = layout.triggerZones.find((item) => item.id === placement.id)?.bounds;
  } else {
    bounds = (layout.portals ?? []).find((item) => item.id === placement.id)?.bounds;
  }
  if (!bounds) {
    return null;
  }
  return {
    x: (bounds.minX + bounds.maxX) / 2,
    y: bounds.minY,
    z: (bounds.minZ + bounds.maxZ) / 2,
  };
}

function resolvePlacements(
  layout: SceneLayout,
  spec: VisualPropSpec,
): { placements: ResolvedPlacement[]; skipped: number } {
  const placements: ResolvedPlacement[] = [];
  let skipped = 0;
  for (const placement of spec.placements) {
    const anchor = resolveAnchor(layout, placement);
    if (!anchor) {
      skipped += 1;
      continue;
    }
    const repeat = placement.repeat;
    const rawCount = repeat && Number.isFinite(repeat.count) ? Math.floor(repeat.count) : 1;
    const count = Math.min(MAX_REPEAT_COUNT, Math.max(1, rawCount));
    const stepX = repeat?.stepX ?? 0;
    const stepZ = repeat?.stepZ ?? 0;
    const offset = placement.offset ?? {};
    const rawScale = placement.scale ?? spec.scale ?? 1;
    const scale = Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 1;
    const rawYaw = placement.yaw ?? spec.yawOffset ?? 0;
    const yaw = Number.isFinite(rawYaw) ? rawYaw : 0;
    for (let index = 0; index < count; index += 1) {
      placements.push({
        x: anchor.x + (offset.x ?? 0) + stepX * index,
        y: anchor.y + (offset.y ?? 0),
        z: anchor.z + (offset.z ?? 0) + stepZ * index,
        yaw,
        scale,
      });
    }
  }
  return { placements, skipped };
}

export function applyMaterialTints(
  root: THREE.Object3D,
  rules: readonly MaterialTintRule[] | undefined,
): void {
  if (!rules || rules.length === 0) {
    return;
  }
  root.traverse((object) => {
    const mesh = object as THREE.Object3D & { isMesh?: boolean; material?: THREE.Material | THREE.Material[] };
    if (!mesh.isMesh || !mesh.material) {
      return;
    }
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      const name = (material.name ?? '').toLowerCase();
      const rule = rules.find(
        (item) => item.match === '*' || name.includes(item.match.toLowerCase()),
      );
      if (!rule) {
        continue;
      }
      const editable = material as THREE.Material & {
        color?: THREE.Color;
        emissive?: THREE.Color;
        emissiveIntensity?: number;
        roughness?: number;
      };
      if (rule.color && editable.color) {
        editable.color.set(rule.color);
      }
      if (rule.emissive && editable.emissive) {
        editable.emissive.set(rule.emissive);
        editable.emissiveIntensity = rule.emissiveIntensity ?? 1;
      }
      if (rule.roughness !== undefined && editable.roughness !== undefined) {
        editable.roughness = rule.roughness;
      }
    }
  });
}

function disposeTemplateResources(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse((object) => {
    if (object instanceof THREE.InstancedMesh) {
      object.dispose();
    }
    const withGeometry = object as THREE.Object3D & { geometry?: THREE.BufferGeometry };
    if (withGeometry.geometry) {
      geometries.add(withGeometry.geometry);
    }
    const withMaterial = object as THREE.Object3D & {
      material?: THREE.Material | THREE.Material[];
    };
    const items = Array.isArray(withMaterial.material)
      ? withMaterial.material
      : withMaterial.material
        ? [withMaterial.material]
        : [];
    for (const material of items) {
      materials.add(material);
    }
  });
  for (const geometry of geometries) {
    geometry.dispose();
  }
  for (const material of materials) {
    const record = material as unknown as Record<string, unknown>;
    for (const key of TEXTURE_KEYS) {
      const value = record[key];
      if (value instanceof THREE.Texture) {
        value.dispose();
      }
    }
    material.dispose();
  }
}

/**
 * 按布局加载 GLB 道具组：同一资产的多个摆放复用模板（克隆共享几何/材质），
 * 至少一个模型成功时把 `vn-glb-props` 加入场景；全部失败保持程序化场景并回报可读提示。
 */
export function attachGlbProps(
  scene: THREE.Scene,
  layout: SceneLayout,
  specs: readonly VisualPropSpec[],
  options: GlbPropsOptions = {},
): GlbPropsHandle {
  const group = new THREE.Group();
  group.name = 'vn-glb-props';
  const loadModel = options.loadModel ?? loadDefaultGlbModel;
  const templates: THREE.Object3D[] = [];
  const failedAssetKeys: string[] = [];
  let attached = false;
  let disposed = false;
  let settled = false;
  let pending = 0;
  let loaded = 0;
  let failed = 0;
  let skipped = 0;
  let resolveReady: (outcome: GlbPropsOutcome) => void = () => undefined;
  const ready = new Promise<GlbPropsOutcome>((resolve) => {
    resolveReady = resolve;
  });

  const outcome = (aborted: boolean): GlbPropsOutcome => ({
    loaded,
    failed,
    skipped,
    failedAssetKeys: [...failedAssetKeys],
    aborted,
  });

  const finish = (aborted: boolean): void => {
    if (settled) {
      return;
    }
    settled = true;
    if (!aborted) {
      const visualSource = loaded > 0 ? 'glb' : 'procedural';
      let visualNotice: string | null = null;
      if (failed > 0) {
        const keys = failedAssetKeys.join('、');
        visualNotice =
          loaded > 0
            ? `部分视觉资产加载失败（${keys}），已回退对应程序化场景`
            : `视觉资产 ${keys} 加载失败，已回退程序化场景`;
      }
      options.onStateChange?.({ visualSource, visualNotice });
    }
    resolveReady(outcome(aborted));
  };

  const jobs: Array<{ spec: VisualPropSpec; placements: ResolvedPlacement[] }> = [];
  for (const spec of specs) {
    const resolved = resolvePlacements(layout, spec);
    skipped += resolved.skipped;
    if (resolved.placements.length > 0) {
      jobs.push({ spec, placements: resolved.placements });
    }
  }

  if (jobs.length === 0) {
    finish(false);
  } else {
    for (const job of jobs) {
      pending += 1;
      Promise.resolve()
        .then(() => loadModel(job.spec.url))
        .then((template) => {
          if (disposed) {
            disposeTemplateResources(template);
            return;
          }
          applyMaterialTints(template, job.spec.materialTints);
          template.updateMatrixWorld(true);
          const rawMinY = new THREE.Box3().setFromObject(template).min.y;
          const minY = Number.isFinite(rawMinY) ? rawMinY : 0;
          const castShadow = job.spec.castShadow !== false;
          job.placements.forEach((placement, index) => {
            const clone = template.clone(true);
            clone.name = `${job.spec.assetKey}:${index}`;
            clone.position.set(
              placement.x,
              placement.y - minY * placement.scale,
              placement.z,
            );
            clone.rotation.y = placement.yaw;
            clone.scale.setScalar(placement.scale);
            clone.traverse((object) => {
              const withMesh = object as THREE.Object3D & {
                isMesh?: boolean;
                castShadow?: boolean;
                receiveShadow?: boolean;
              };
              if (withMesh.isMesh) {
                withMesh.castShadow = castShadow;
                withMesh.receiveShadow = true;
              }
            });
            group.add(clone);
          });
          templates.push(template);
          if (!attached) {
            scene.add(group);
            attached = true;
          }
          loaded += 1;
        })
        .catch(() => {
          if (!disposed) {
            failed += 1;
            failedAssetKeys.push(job.spec.assetKey);
          }
        })
        .finally(() => {
          pending -= 1;
          if (pending === 0 && !disposed) {
            finish(false);
          }
        });
    }
  }

  return {
    ready,
    dispose: () => {
      if (disposed) {
        return;
      }
      disposed = true;
      if (attached) {
        group.parent?.remove(group);
        attached = false;
      }
      for (const template of templates) {
        disposeTemplateResources(template);
      }
      templates.length = 0;
      group.clear();
      finish(true);
    },
  };
}
