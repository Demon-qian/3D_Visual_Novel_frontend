import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildScene, disposeScene } from '../three/scene';
import { makeLayout } from './layout-fixture';
import {
  campusLayout,
  campusLayouts,
  libraryLayout,
  oldBuildingLayout,
} from './campus-layouts.fixture';

function collectResources(root: THREE.Object3D): {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
} {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  root.traverse((object) => {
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

    // 两盏灯 + 地面 + 建筑 + 碰撞体 + 触发区（半透明盒 + 描边）+ 程序化细节分组
    expect(built.scene.children).toHaveLength(8);
    const building = built.scene.children.find(
      (child) => child.position.x === 6 && child.position.y === 3,
    );
    expect(building).toBeInstanceOf(THREE.Mesh);
    built.dispose();
  });

  it('renders building and collider meshes for every campus layout', () => {
    for (const layout of campusLayouts()) {
      const built = buildScene(layout);
      // 两盏灯 + 地面 + 建筑 + 碰撞体 + 触发区（半透明盒 + 描边）+ 门户（半透明盒 + 描边）+ 细节分组
      const portalCount = layout.portals?.length ?? 0;
      const expectedChildren =
        4 +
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

    // 两灯 + 地面 + 触发区（盒 + 描边 2）+ 门户（盒 + 描边 2）+ 细节分组
    expect(built.scene.children).toHaveLength(8);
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
      4 +
        layout.geometry.buildings.length +
        layout.geometry.colliders.length +
        layout.triggerZones.length * 2 +
        layout.portals.length * 2,
    );
    built.dispose();
  });
});

describe('stage six procedural details and atmosphere', () => {
  it('groups campus details into one layer with single-draw instanced windows, notes and trees', () => {
    const built = buildScene(campusLayout(), 'medium');
    const details = built.scene.getObjectByName('vn-details');
    expect(details).toBeInstanceOf(THREE.Group);
    const names = details ? details.children.map((child) => child.name) : [];
    expect(names).toContain('vn-windows');
    expect(names).toContain('vn-notes');
    expect(names).toContain('vn-trims');
    expect(names).toContain('vn-tree-trunks');
    expect(names).toContain('vn-tree-canopies');
    expect(names).toContain('vn-ground-paths');
    const windows = details?.getObjectByName('vn-windows');
    expect(windows).toBeInstanceOf(THREE.InstancedMesh);
    expect((windows as THREE.InstancedMesh).count).toBeGreaterThan(10);
    built.dispose();
  });

  it('scales detail density with the quality tier and turns details off at low', () => {
    const layout = campusLayout();
    const high = buildScene(layout, 'high');
    const medium = buildScene(layout, 'medium');
    const low = buildScene(layout, 'low');
    const countOf = (built: typeof high, name: string): number => {
      const mesh = built.scene.getObjectByName(name);
      return mesh instanceof THREE.InstancedMesh ? mesh.count : 0;
    };
    expect(countOf(high, 'vn-windows')).toBeGreaterThan(countOf(medium, 'vn-windows'));
    expect(countOf(medium, 'vn-windows')).toBeGreaterThan(0);
    expect(countOf(high, 'vn-tree-trunks')).toBeGreaterThan(countOf(medium, 'vn-tree-trunks'));
    expect(countOf(low, 'vn-windows')).toBe(0);
    const lowDetails = low.scene.getObjectByName('vn-details');
    expect(lowDetails?.children).toHaveLength(0);
    high.dispose();
    medium.dispose();
    low.dispose();
  });

  it('adds library book spines, interior lamps, warm light and floor grid for indoor layouts', () => {
    const built = buildScene({ ...libraryLayout(), id: 'layout_library_v4', layoutVersion: 4 }, 'medium');
    const details = built.scene.getObjectByName('vn-details');
    expect(details?.getObjectByName('vn-book-spines')).toBeInstanceOf(THREE.InstancedMesh);
    expect(details?.getObjectByName('vn-lamps')).toBeInstanceOf(THREE.InstancedMesh);
    expect(details?.getObjectByName('vn-floor-grid')).toBeInstanceOf(THREE.LineSegments);
    expect(details?.getObjectByName('vn-warm-light')).toBeInstanceOf(THREE.PointLight);
    built.dispose();
  });

  it('adds old-building locker seams, blackboard notes and chalk tray', () => {
    const built = buildScene({ ...oldBuildingLayout(), id: 'layout_loc_old_building_v3', layoutVersion: 3 }, 'medium');
    const details = built.scene.getObjectByName('vn-details');
    expect(details?.getObjectByName('vn-locker-seams')).toBeInstanceOf(THREE.InstancedMesh);
    expect(details?.getObjectByName('vn-notes')).toBeInstanceOf(THREE.InstancedMesh);
    expect(details?.getObjectByName('vn-chalk-trays')).toBeInstanceOf(THREE.InstancedMesh);
    expect(details?.getObjectByName('vn-warm-light')).toBeInstanceOf(THREE.PointLight);
    built.dispose();
  });

  it('disposes every detail geometry and material together with the scene', () => {
    const built = buildScene(campusLayout(), 'high');
    const details = built.scene.getObjectByName('vn-details');
    expect(details).toBeDefined();
    const { geometries, materials } = collectResources(details!);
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

  it('calls dispose on InstancedMesh to release instance buffers during scene disposal', () => {
    const built = buildScene(campusLayout(), 'high');
    const instancedMeshes: Array<THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>> = [];
    built.scene.traverse((object) => {
      if (object instanceof THREE.InstancedMesh) {
        instancedMeshes.push(
          object as THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>,
        );
      }
    });
    expect(instancedMeshes.length).toBeGreaterThan(0);
    const spies = instancedMeshes.map((mesh) => vi.spyOn(mesh, 'dispose'));
    built.dispose();
    for (const spy of spies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }
  });

  it('enables real sun shadows at high quality and updates in place via setQuality', () => {
    const built = buildScene(campusLayout(), 'high');
    const sun = built.scene.children.find(
      (child) => child instanceof THREE.DirectionalLight,
    ) as THREE.DirectionalLight;
    expect(sun).toBeInstanceOf(THREE.DirectionalLight);
    expect(sun.castShadow).toBe(true);
    expect(sun.shadow.mapSize.width).toBe(1024);
    const building = built.scene.children.find(
      (child) =>
        child instanceof THREE.Mesh &&
        child.material instanceof THREE.MeshStandardMaterial &&
        child.castShadow,
    );
    expect(building).toBeDefined();
    expect(built.scene.fog).toBeInstanceOf(THREE.Fog);
    const oldWindows = built.scene.getObjectByName('vn-windows');
    expect(oldWindows).toBeInstanceOf(THREE.InstancedMesh);
    const oldWindowDispose = vi.spyOn(
      oldWindows as THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>,
      'dispose',
    );

    built.setQuality?.('low');
    expect(built.scene.fog).toBeNull();
    expect(sun.castShadow).toBe(false);
    expect(built.scene.getObjectByName('vn-windows')).toBeUndefined();
    expect(oldWindowDispose).toHaveBeenCalledTimes(1);
    expect(built.scene.children.length).toBeGreaterThan(0);

    built.setQuality?.('medium');
    expect(built.scene.fog).toBeInstanceOf(THREE.Fog);
    expect(sun.castShadow).toBe(false);
    expect(built.scene.getObjectByName('vn-windows')).toBeInstanceOf(THREE.InstancedMesh);
    built.dispose();

    const mediumBuilt = buildScene(campusLayout(), 'medium');
    const mediumSun = mediumBuilt.scene.children.find(
      (child) => child instanceof THREE.DirectionalLight,
    ) as THREE.DirectionalLight;
    expect(mediumSun.castShadow).toBe(false);
    mediumBuilt.dispose();
  });

  it('applies per-location background/fog/light atmosphere and respects the fog switch', () => {
    const campus = buildScene(campusLayout(), 'medium');
    const library = buildScene({ ...libraryLayout(), id: 'layout_library_v4', layoutVersion: 4 }, 'medium');
    expect(campus.scene.fog).toBeInstanceOf(THREE.Fog);
    expect(library.scene.fog).toBeInstanceOf(THREE.Fog);
    const campusFog = campus.scene.fog as THREE.Fog;
    const libraryFog = library.scene.fog as THREE.Fog;
    expect(campusFog.color.getHexString()).not.toBe(libraryFog.color.getHexString());
    expect(campus.scene.background).toBeInstanceOf(THREE.Color);
    expect(
      (campus.scene.background as THREE.Color).getHexString(),
    ).not.toBe((library.scene.background as THREE.Color).getHexString());

    const low = buildScene(campusLayout(), 'low');
    expect(low.scene.fog).toBeNull();
    campus.dispose();
    library.dispose();
    low.dispose();
  });
});
