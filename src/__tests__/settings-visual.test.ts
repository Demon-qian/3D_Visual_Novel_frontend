import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  QUALITY_BUDGETS,
  SETTINGS_STORAGE_KEY,
  audioSceneForLocation,
  loadSettings,
  normalizeSettings,
  saveSettings,
} from '../store/settings';
import { useAppStore } from '../store/useAppStore';
import {
  VISUAL_REGISTRY,
  qualityProfile,
  resolvePixelRatio,
  resolveVisualEntry,
  shouldLoadGlb,
} from '../three/visual-registry';
import { buildScene } from '../three/scene';
import {
  campusLayout,
  libraryLayout,
  oldBuildingLayout,
  rooftopLayout,
} from './campus-layouts.fixture';

afterEach(() => {
  localStorage.clear();
});

describe('game settings persistence', () => {
  it('uses medium quality and first-person defaults when nothing is stored', () => {
    expect(loadSettings()).toEqual({
      muted: false,
      volume: 0.6,
      quality: 'medium',
      cameraMode: 'first',
    });
  });

  it('persists and reloads mute, volume, quality and camera mode', () => {
    saveSettings({ muted: true, volume: 0.35, quality: 'low', cameraMode: 'third' });
    expect(localStorage.getItem(SETTINGS_STORAGE_KEY)).toContain('"quality":"low"');
    expect(loadSettings()).toEqual({
      muted: true,
      volume: 0.35,
      quality: 'low',
      cameraMode: 'third',
    });
  });

  it('normalizes malformed or partial stored payloads back to safe defaults', () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings('bad')).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ muted: 'yes', quality: 'ultra', volume: 9 })).toEqual({
      muted: false,
      volume: 1,
      quality: 'medium',
      cameraMode: 'first',
    });
    localStorage.setItem(SETTINGS_STORAGE_KEY, '{broken json');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('resetSettings writes default settings instead of reloading stored values', () => {
    saveSettings({ muted: true, volume: 0.1, quality: 'high', cameraMode: 'third' });
    useAppStore.setState({
      settings: { muted: true, volume: 0.1, quality: 'high', cameraMode: 'third' },
    });
    useAppStore.getState().resetSettings();
    expect(useAppStore.getState().settings).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('maps locations to audio scene keys with campus fallback', () => {
    expect(audioSceneForLocation('loc_campus')).toBe('campus');
    expect(audioSceneForLocation('loc_library')).toBe('library');
    expect(audioSceneForLocation('loc_old_building')).toBe('old_building');
    expect(audioSceneForLocation('loc_rooftop')).toBe('rooftop');
    expect(audioSceneForLocation(null)).toBe('campus');
    expect(audioSceneForLocation('loc_unknown')).toBe('campus');
  });
});

describe('quality tiers and visual registry', () => {
  it('defines pixel ratio / fog / shadow / detail budgets per tier', () => {
    expect(QUALITY_BUDGETS.high).toEqual({
      maxPixelRatio: 2,
      shadows: true,
      fog: true,
      detailLevel: 2,
    });
    expect(QUALITY_BUDGETS.medium).toEqual({
      maxPixelRatio: 1.5,
      shadows: false,
      fog: true,
      detailLevel: 1,
    });
    expect(QUALITY_BUDGETS.low).toEqual({
      maxPixelRatio: 1,
      shadows: false,
      fog: false,
      detailLevel: 0,
    });
    expect(qualityProfile('low').maxPixelRatio).toBe(1);
    expect(qualityProfile('high').detailLevel).toBe(2);
  });

  it('caps the pixel ratio by quality tier and device DPR', () => {
    expect(resolvePixelRatio('high', 1.5)).toBe(1.5);
    expect(resolvePixelRatio('high', 3)).toBe(2);
    expect(resolvePixelRatio('medium', 2)).toBe(1.5);
    expect(resolvePixelRatio('low', 2)).toBe(1);
    expect(resolvePixelRatio('low', 0)).toBe(1);
  });

  it('registers all four stage six locations with lazy CC0 GLB props and license records', () => {
    const layouts = [
      campusLayout(),
      { ...libraryLayout(), id: 'layout_library_v4', layoutVersion: 4 },
      { ...oldBuildingLayout(), id: 'layout_loc_old_building_v3', layoutVersion: 3 },
      { ...rooftopLayout(), id: 'layout_loc_rooftop_v3', layoutVersion: 3 },
    ];
    const urls = new Set<string>();
    for (const layout of layouts) {
      const entry = resolveVisualEntry(layout);
      expect(entry.layoutKey).toBe(layout.id);
      expect(entry.layoutVersion).toBe(layout.layoutVersion);
      expect(entry.locationId).toBe(layout.locationId);
      expect(entry.assetKey).not.toBeNull();
      expect(shouldLoadGlb(entry)).toBe(true);
      expect(entry.license).toBe('CC0-1.0');
      expect(entry.source).toContain('Quaternius');
      expect(entry.props && entry.props.length > 0).toBe(true);
      for (const prop of entry.props ?? []) {
        expect(prop.url.startsWith('/assets/models/')).toBe(true);
        expect(prop.url.endsWith('.glb')).toBe(true);
        expect(prop.license).toBe('CC0-1.0');
        expect(prop.source).toContain('Quaternius');
        expect(prop.placements.length).toBeGreaterThan(0);
        urls.add(prop.url);
      }
    }
    expect(urls.size).toBe(13);
    expect(Object.keys(VISUAL_REGISTRY)).toEqual([
      'layout_campus_v1',
      'layout_library_v4',
      'layout_loc_old_building_v3',
      'layout_loc_rooftop_v3',
    ]);
  });

  it('falls back to a default procedural entry for unregistered layouts', () => {
    const layout = {
      ...libraryLayout(),
      id: 'layout_unknown_v9',
      layoutVersion: 9,
      locationId: 'loc_unknown',
    };
    const entry = resolveVisualEntry(layout);
    expect(entry.assetKey).toBeNull();
    expect(entry.layoutKey).toBe('layout_unknown_v9@v9');
    expect(entry.locationId).toBe('loc_unknown');
  });

  it('does not reuse an older registry entry when the same layout id bumps layoutVersion', () => {
    const bumped = { ...campusLayout(), layoutVersion: 2 };
    const entry = resolveVisualEntry(bumped);
    expect(entry.assetKey).toBeNull();
    expect(entry.layoutKey).toBe('layout_campus_v1@v2');
    expect(shouldLoadGlb(entry)).toBe(false);
  });

  it('applies fog per quality tier and reports the procedural visual source', () => {
    const low = buildScene(libraryLayout(), 'low');
    expect(low.scene.fog).toBeNull();
    expect(low.visualSource).toBe('procedural');
    expect(low.visualNotice).toBeNull();
    low.dispose();

    const medium = buildScene(libraryLayout(), 'medium');
    expect(medium.scene.fog).toBeInstanceOf(THREE.Fog);
    medium.dispose();
  });

  it('gives a readable fallback notice when a registered GLB asset is missing', () => {
    const entry = resolveVisualEntry(libraryLayout());
    const built = buildScene(libraryLayout(), 'medium', {
      ...entry,
      assetKey: 'library_lowpoly_v1',
      url: undefined,
      scale: 1.2,
      offset: { x: 1, y: 0, z: -1 },
      yawOffset: Math.PI / 2,
      license: 'CC0',
      source: 'Kenney',
    });
    expect(built.visualSource).toBe('procedural');
    expect(built.visualNotice).toContain('library_lowpoly_v1');
    expect(built.visualNotice).toContain('回退');
    // 加载失败回退后场景仍然完整（不白屏）
    expect(built.scene.children.length).toBeGreaterThan(0);
    built.dispose();
  });
});
