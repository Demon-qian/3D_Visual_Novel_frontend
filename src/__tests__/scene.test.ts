import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildScene, disposeScene } from '../three/scene';
import { makeLayout } from './layout-fixture';
import { campusLayouts } from './campus-layouts.fixture';

function collectResources(scene: THREE.Scene): {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
} {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  scene.traverse((object) => {
    const withGeometry = object as THREE.Object3D & { geometry?: THREE.BufferGeometry };
    if (withGeometry.geometry) {
      geometries.push(withGeometry.geometry);
    }
    const withMaterial = object as THREE.Object3D & {
      material?: THREE.Material | THREE.Material[];
    };
    const material = withMaterial.material;
    if (Array.isArray(material)) {
      materials.push(...material);
    } else if (material) {
      materials.push(material);
    }
  });
  return { geometries, materials };
}

describe('procedural scene', () => {
  it('builds ground, buildings, colliders and trigger markers from the layout', () => {
    const layout = makeLayout({
      geometry: {
        buildings: [
          {
            id: 'building_main',
            type: 'box',
            bounds: { minX: 4, maxX: 8, minY: 0, maxY: 6, minZ: -2, maxZ: 2 },
          },
        ],
        colliders: [
          {
            id: 'fence',
            type: 'box',
            bounds: { minX: -4, maxX: -3, minY: 0, maxY: 1, minZ: -2, maxZ: 2 },
          },
        ],
      },
    });

    const built = buildScene(layout);

    // 两盏灯 + 地面 + 建筑 + 碰撞体 + 触发区（半透明盒 + 描边）
    expect(built.scene.children).toHaveLength(7);
    const building = built.scene.children.find(
      (child) => child.position.x === 6 && child.position.y === 3,
    );
    expect(building).toBeInstanceOf(THREE.Mesh);
    built.dispose();
  });

  it('renders building and collider meshes for every campus layout', () => {
    for (const layout of campusLayouts()) {
      const built = buildScene(layout);
      // 两盏灯 + 地面 + 建筑 + 碰撞体 + 触发区（半透明盒 + 描边）+ 门户（半透明盒 + 描边）
      const portalCount = layout.portals?.length ?? 0;
      const expectedChildren =
        3 +
        layout.geometry.buildings.length +
        layout.geometry.colliders.length +
        layout.triggerZones.length * 2 +
        portalCount * 2;
      expect(built.scene.children).toHaveLength(expectedChildren);
      const meshes = built.scene.children.filter(
        (child) => child instanceof THREE.Mesh,
      );
      expect(meshes).toHaveLength(
        1 +
          layout.geometry.buildings.length +
          layout.geometry.colliders.length +
          layout.triggerZones.length +
          portalCount,
      );
      built.dispose();
    }
  });

  it('disposes geometries and materials and clears the scene', () => {
    const built = buildScene(makeLayout());
    const { geometries, materials } = collectResources(built.scene);
    expect(geometries.length).toBeGreaterThan(0);
    expect(materials.length).toBeGreaterThan(0);
    const spies = [...geometries, ...materials].map((resource) =>
      vi.spyOn(resource, 'dispose'),
    );

    built.dispose();

    for (const spy of spies) {
      expect(spy).toHaveBeenCalled();
    }
    expect(built.scene.children).toHaveLength(0);
  });

  it('disposes textures attached to materials', () => {
    const texture = new THREE.Texture();
    const material = new THREE.MeshBasicMaterial({ map: texture });
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material));
    const textureSpy = vi.spyOn(texture, 'dispose');
    const materialSpy = vi.spyOn(material, 'dispose');

    disposeScene(scene);

    expect(textureSpy).toHaveBeenCalled();
    expect(materialSpy).toHaveBeenCalled();
  });
});

describe('stage six scene markers', () => {
  it('renders portal markers and highlights the active marker', () => {
    const layout = makeLayout({
      portals: [
        {
          id: 'portal_test_exit',
          bounds: { minX: -1, minY: 0, minZ: -1, maxX: 1, maxY: 2, maxZ: 1 },
          prompt: '离开测试地点',
          targetLocationId: 'loc_campus',
        },
      ],
    });
    const built = buildScene(layout);

    // 两灯 + 地面 + 触发区（盒 + 描边 2）+ 门户（盒 + 描边 2）
    expect(built.scene.children).toHaveLength(7);
    expect(built.setHighlight).toBeTypeOf('function');
    built.setHighlight?.({ kind: 'portal', id: 'portal_test_exit' });
    built.setHighlight?.(null);
    built.dispose();
  });

  it('renders portal markers for the real campus layout', () => {
    const campus = campusLayouts().find((layout) => layout.locationId === 'loc_campus');
    expect(campus).toBeDefined();
    const layout = campus!;
    expect(layout.portals).toHaveLength(3);
    const built = buildScene(layout);
    expect(built.scene.children).toHaveLength(
      3 +
        layout.geometry.buildings.length +
        layout.geometry.colliders.length +
        layout.triggerZones.length * 2 +
        layout.portals.length * 2,
    );
    built.dispose();
  });
});
