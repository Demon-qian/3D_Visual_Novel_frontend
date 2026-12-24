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

  it('disposes textures in any material slot (including envMap/bumpMap/lightMap/clearcoatMap)', () => {
    const textures = [
      new THREE.Texture(),
      new THREE.Texture(),
      new THREE.Texture(),
      new THREE.Texture(),
      new THREE.Texture(),
    ];
    const material = new THREE.MeshPhysicalMaterial({
      map: textures[0],
      envMap: textures[1],
      bumpMap: textures[2],
      lightMap: textures[3],
      clearcoatMap: textures[4],
    });
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material));
    const textureSpies = textures.map((texture) => vi.spyOn(texture, 'dispose'));
    const materialSpy = vi.spyOn(material, 'dispose');

    disposeScene(scene);

    for (const spy of textureSpies) {
      expect(spy).toHaveBeenCalled();
    }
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

describe('stage six GLB props integration', () => {
  function makeGlbModel(name = 'Wood', size = 0.4): THREE.Mesh {
    return new THREE.Mesh(
      new THREE.BoxGeometry(size, 1, size),
      new THREE.MeshStandardMaterial({ name }),
    );
  }

  it('loads registry GLB props, anchors them to layout semantics and applies material tints', async () => {
    const loader = vi.fn((url: string) =>
      Promise.resolve(
        makeGlbModel(url.endsWith('streetlight.glb') ? 'Glass' : 'Wood'),
      ),
    );
    const states: unknown[] = [];
    const built = buildScene(campusLayout(), 'high', undefined, {
      loadModel: loader,
      onVisualStateChange: (state) => states.push(state),
    });
    const outcome = await built.visualReady;

    expect(loader).toHaveBeenCalledTimes(4);
    expect(outcome).toMatchObject({ loaded: 4, failed: 0, skipped: 0, aborted: false });
    expect(built.visualSource).toBe('glb');
    expect(built.visualNotice).toBeNull();
    expect(states).toEqual([{ visualSource: 'glb', visualNotice: null }]);

    const group = built.scene.getObjectByName('vn-glb-props');
    expect(group).toBeInstanceOf(THREE.Group);
    // 校园：3 棵树各 2 处 + 4 盏路灯 = 10 个摆放
    expect(group?.children).toHaveLength(10);
    const alphaTree = group?.getObjectByName('campus_tree_a_v1:0');
    expect(alphaTree).toBeDefined();
    // 锚点：图书馆建筑中心 (-13, 14) + 偏移 (-6, -6) = (-19, 8)
    expect(alphaTree?.position.x).toBeCloseTo(-19, 5);
    expect(alphaTree?.position.z).toBeCloseTo(8, 5);
    // 模型原点在几何中心时按包围盒底部落到地面（y=0）：scale 0.8 × 半高 0.5
    expect(alphaTree?.position.y).toBeCloseTo(0.4, 5);

    const streetlight = group?.children.find((child) =>
      child.name.startsWith('campus_streetlight_v1:'),
    );
    const glassMaterials: THREE.MeshStandardMaterial[] = [];
    streetlight?.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        const material = object.material as THREE.MeshStandardMaterial;
        if (material.name === 'Glass') {
          glassMaterials.push(material);
        }
      }
    });
    expect(glassMaterials.length).toBeGreaterThan(0);
    expect(glassMaterials[0]?.emissive.getHexString()).toBe('ffbb63');
    expect(glassMaterials[0]?.emissiveIntensity).toBe(1.3);

    const resources = collectResources(group!);
    const disposeSpies = [...new Set([...resources.geometries, ...resources.materials])].map(
      (resource) => vi.spyOn(resource, 'dispose'),
    );
    built.dispose();
    for (const spy of disposeSpies) {
      expect(spy).toHaveBeenCalled();
    }
    expect(built.scene.getObjectByName('vn-glb-props')).toBeUndefined();
    expect(built.scene.children).toHaveLength(0);
  });

  it('disables shadow casting for indoor library GLB props and faces bookcases into the room', async () => {
    const loader = vi.fn((url: string) =>
      Promise.resolve(makeGlbModel(url.endsWith('bookcase.glb') ? 'Sofa' : 'Wood')),
    );
    const built = buildScene(
      { ...libraryLayout(), id: 'layout_library_v4', layoutVersion: 4 },
      'high',
      undefined,
      { loadModel: loader },
    );
    const outcome = await built.visualReady;
    expect(outcome).toMatchObject({ loaded: 4, failed: 0, skipped: 0 });

    const group = built.scene.getObjectByName('vn-glb-props');
    const westBookcase = group?.getObjectByName('library_bookcase_v1:0');
    const eastBookcase = group?.getObjectByName('library_bookcase_v1:4');
    expect(westBookcase?.rotation.y).toBe(0);
    expect(eastBookcase?.rotation.y).toBeCloseTo(Math.PI, 5);
    let meshes = 0;
    westBookcase?.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        meshes += 1;
        expect(object.castShadow).toBe(false);
        expect(object.receiveShadow).toBe(true);
      }
    });
    expect(meshes).toBeGreaterThan(0);
    built.dispose();
  });

  it('keeps the procedural scene and emits a readable notice when all GLB props fail', async () => {
    const loader = vi.fn(() => Promise.reject(new Error('offline')));
    const states: Array<{ visualSource: string; visualNotice: string | null }> = [];
    const built = buildScene(campusLayout(), 'medium', undefined, {
      loadModel: loader,
      onVisualStateChange: (state) => states.push(state),
    });
    const outcome = await built.visualReady;

    expect(outcome.loaded).toBe(0);
    expect(outcome.failed).toBe(4);
    expect(outcome.failedAssetKeys).toEqual([
      'campus_tree_a_v1',
      'campus_tree_b_v1',
      'campus_tree_c_v1',
      'campus_streetlight_v1',
    ]);
    expect(built.visualSource).toBe('procedural');
    expect(built.visualNotice).toContain('加载失败');
    expect(built.visualNotice).toContain('回退程序化场景');
    expect(built.scene.getObjectByName('vn-glb-props')).toBeUndefined();
    expect(built.scene.children.length).toBeGreaterThan(0);
    expect(states).toEqual([
      { visualSource: 'procedural', visualNotice: built.visualNotice },
    ]);
    built.dispose();
  });

  it('reports a partial fallback notice when some GLB props fail', async () => {
    const loader = vi.fn((url: string) =>
      url.includes('tree_a')
        ? Promise.resolve(makeGlbModel())
        : Promise.reject(new Error('missing')),
    );
    const built = buildScene(campusLayout(), 'medium', undefined, {
      loadModel: loader,
    });
    const outcome = await built.visualReady;

    expect(outcome.loaded).toBe(1);
    expect(outcome.failed).toBe(3);
    expect(built.visualSource).toBe('glb');
    expect(built.visualNotice).toContain('部分视觉资产加载失败');
    expect(built.visualNotice).toContain('campus_tree_b_v1');
    const group = built.scene.getObjectByName('vn-glb-props');
    expect(group?.children).toHaveLength(2);
    built.dispose();
  });

  it('skips placements with missing anchors and reports skipped count', async () => {
    const loader = vi.fn(() => Promise.resolve(makeGlbModel()));
    const entry = {
      layoutKey: 'layout_campus_v1',
      layoutVersion: 1,
      locationId: 'loc_campus',
      assetKey: 'missing_anchor_v1',
      url: undefined,
      yawOffset: 0,
      scale: 1,
      offset: { x: 0, y: 0, z: 0 },
      license: 'CC0-1.0',
      source: 'test',
      props: [
        {
          assetKey: 'missing_anchor_prop_v1',
          url: '/assets/models/crate.glb',
          license: 'CC0-1.0',
          source: 'test',
          placements: [
            { anchor: 'building' as const, id: 'bld_does_not_exist' },
            { anchor: 'portal' as const, id: 'portal_campus_library', offset: { x: 0, z: 0 } },
          ],
        },
      ],
    };
    const built = buildScene(campusLayout(), 'medium', entry, { loadModel: loader });
    const outcome = await built.visualReady;
    expect(outcome.skipped).toBe(1);
    expect(outcome.loaded).toBe(1);
    expect(built.visualSource).toBe('glb');
    expect(built.scene.getObjectByName('vn-glb-props')?.children).toHaveLength(1);
    built.dispose();
  });

  it('disposes every texture slot on loaded GLB materials during scene teardown', async () => {
    const textures = [new THREE.Texture(), new THREE.Texture(), new THREE.Texture()];
    const model = makeGlbModel('Wood');
    const material = model.material as THREE.MeshStandardMaterial;
    material.envMap = textures[0]!;
    material.bumpMap = textures[1]!;
    material.lightMap = textures[2]!;
    const spies = textures.map((texture) => vi.spyOn(texture, 'dispose'));
    const built = buildScene(
      { ...libraryLayout(), id: 'layout_library_v4', layoutVersion: 4 },
      'medium',
      undefined,
      { loadModel: () => Promise.resolve(model) },
    );
    await built.visualReady;
    built.dispose();
    for (const spy of spies) {
      expect(spy).toHaveBeenCalled();
    }
  });

  it('disposes late GLB results after scene disposal and never attaches them', async () => {
    const pending: Array<(model: THREE.Object3D) => void> = [];
    const loader = vi.fn(
      () =>
        new Promise<THREE.Object3D>((resolve) => {
          pending.push(resolve);
        }),
    );
    const built = buildScene(campusLayout(), 'high', undefined, { loadModel: loader });
    await Promise.resolve();
    await Promise.resolve();
    expect(pending).toHaveLength(4);

    built.dispose();
    const outcome = await built.visualReady;
    expect(outcome.aborted).toBe(true);

    const lateModels = pending.map(() => makeGlbModel());
    const disposers = lateModels.flatMap((model) => [
      vi.spyOn(model.geometry, 'dispose'),
      vi.spyOn(model.material as THREE.Material, 'dispose'),
    ]);
    pending.forEach((resolve, index) => {
      resolve(lateModels[index]!);
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    for (const spy of disposers) {
      expect(spy).toHaveBeenCalled();
    }
    expect(built.scene.getObjectByName('vn-glb-props')).toBeUndefined();
    expect(built.scene.children).toHaveLength(0);
  });
});
