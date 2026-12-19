import * as THREE from 'three';
import type { LayoutBounds, SceneLayout } from './layout';

export interface BuiltScene {
  scene: THREE.Scene;
  dispose: () => void;
}

const GROUND_MARGIN = 40;
const BUILDING_COLORS = ['#475569', '#3f6212', '#7c2d12', '#1e3a8a', '#6b21a8'] as const;
const FALLBACK_BUILDING_COLOR = '#475569';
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
export function buildScene(layout: SceneLayout): BuiltScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0f172a');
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

  for (const zone of layout.triggerZones) {
    const mesh = createBoxMesh(
      zone.bounds,
      new THREE.MeshBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      }),
    );
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(mesh.geometry),
      new THREE.LineBasicMaterial({ color: '#22d3ee' }),
    );
    edges.position.copy(mesh.position);
    scene.add(mesh, edges);
  }

  return {
    scene,
    dispose: () => {
      disposeScene(scene);
    },
  };
}
