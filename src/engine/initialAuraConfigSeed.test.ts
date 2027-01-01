import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  applyInitialAuraConfigSeed,
  INITIAL_AURA_SEED_MARKER_KEY,
  seedInitialAuraConfigBeforeMount,
  type StorageLike,
} from './initialAuraConfigSeed';
import {
  GLOBAL_AURA_CONFIG_KEY,
  loadGlobalAuraConfig,
} from './globalAuraConfigStore';
import {
  SOLARIS_FLARE_STORAGE_KEY,
  loadSolarisFlareConfig,
} from './solarisFlareStore';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string): string | null {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      store.set(key, String(value));
    },
  };
}

const savedSettingsPath = resolve(
  process.cwd(),
  'public/assets/aistudio/Kurogane-Aura-Saved-Settings_e89e937a.json'
);
const rawSavedSettings = JSON.parse(readFileSync(savedSettingsPath, 'utf8')) as Record<
  string,
  unknown
>;

test('seeds both root localStorage keys verbatim using JSON.stringify and sets marker once', () => {
  const mem = createMemoryStorage();

  const appliedFirst = applyInitialAuraConfigSeed(mem, rawSavedSettings);
  assert.equal(appliedFirst, true);
  assert.equal(mem.getItem(INITIAL_AURA_SEED_MARKER_KEY), '1');

  assert.equal(
    mem.getItem(GLOBAL_AURA_CONFIG_KEY),
    JSON.stringify(rawSavedSettings[GLOBAL_AURA_CONFIG_KEY])
  );
  assert.equal(
    mem.getItem(SOLARIS_FLARE_STORAGE_KEY),
    JSON.stringify(rawSavedSettings[SOLARIS_FLARE_STORAGE_KEY])
  );

  // Simulate a later user edit in Studio
  const editedGlobal = JSON.stringify({
    ...(rawSavedSettings[GLOBAL_AURA_CONFIG_KEY] as Record<string, unknown>),
    tiltStrengthDeg: 12,
  });
  mem.setItem(GLOBAL_AURA_CONFIG_KEY, editedGlobal);

  // Subsequent mount must NOT overwrite user edits
  const appliedSecond = applyInitialAuraConfigSeed(mem, rawSavedSettings);
  assert.equal(appliedSecond, false);
  assert.equal(mem.getItem(GLOBAL_AURA_CONFIG_KEY), editedGlobal);
});

test('async bootstrap fetches only once before mount and preserves all store fields', async () => {
  const mem = createMemoryStorage();
  let fetchCalls = 0;
  const mockFetch = (async () => {
    fetchCalls += 1;
    return {
      ok: true,
      json: async () => rawSavedSettings,
    } as Response;
  }) as unknown as typeof fetch;

  const first = await seedInitialAuraConfigBeforeMount({
    storage: mem,
    fetchImpl: mockFetch,
  });
  assert.equal(first, true);
  assert.equal(fetchCalls, 1);

  const second = await seedInitialAuraConfigBeforeMount({
    storage: mem,
    fetchImpl: mockFetch,
  });
  assert.equal(second, false);
  assert.equal(fetchCalls, 1);

  // Verify stores read back every critical imported setting identically
  const prevWindow = (globalThis as Record<string, unknown>).window;
  (globalThis as Record<string, unknown>).window = { localStorage: mem };
  try {
    const globalCfg = loadGlobalAuraConfig();
    const solarisCfg = loadSolarisFlareConfig();

    assert.equal(globalCfg.tiltStrengthDeg, 25);
    assert.equal(globalCfg.mercuryMaterialMode, 'bevel_only');
    assert.equal(globalCfg.updatedAt, 1798631864307);
    assert.deepEqual(globalCfg.globalTuning, {
      vibrancy: 1.25,
      blendSpread: 0,
      neonGlow: 0,
      metallicReflection: 1,
      chromaticAberration: 1.8,
      lensFlareIntensity: 1.8,
      rainbowSpeed: 2.5,
      voidContrast: 0.9,
      foilAndMotes: 1.5,
      contourOpacity: 0.5,
      hollowStroke: 1,
      breathSpeed: 1,
      tilt3D: true,
      minimalCard: true,
      soundEnabled: true,
    });

    assert.equal(globalCfg.auras.solaris.tiers[5].hex, '#ff8800');
    assert.equal(globalCfg.auras.solaris.tiers[5].intensity, 3);
    assert.equal(globalCfg.auras.solaris.tiers[5].spread, 1.1);
    assert.equal(globalCfg.auras.solaris.tiers[5].speed, 3);

    assert.equal(globalCfg.auras.mercury.tiers[5].intensity, 1.7);
    assert.equal(globalCfg.auras.mercury.tiers[5].speed, 3);
    assert.deepEqual(globalCfg.auras.mercury.tiers[5].mercury, {
      metalness: 0.42,
      roughness: 1,
      blurStrength: 0,
      grayscale: 0.56,
      warp: 1.75,
      warpScale: 1.8,
      shine: 2.9,
      bevel: 8,
      glare: 0.55,
      radiusPx: 14,
      antialiasing: 4,
    });
    assert.deepEqual(globalCfg.auras.mercury.tiers[5].mercuryFont, {
      enabled: true,
      fontEngine: 'reflective_card',
      reflectiveTheme: 'dark',
      intensity: 1.7,
      metalness: 0.42,
      roughness: 1,
      blurStrength: 0,
      grayscale: 0,
      warp: 1.75,
      warpScale: 1.8,
      bevel: 8,
      shine: 2.9,
      glare: 0.55,
      antialiasing: 4,
      speed: 3,
      tintHex: '#cbd5e1',
      tintStrength: 0,
      auraBlend: 0.75,
      shadowDepth: 0.7,
    });

    assert.equal(solarisCfg.enabled, true);
    assert.equal(solarisCfg.updatedAt, 1798631864307);
    assert.equal(solarisCfg.tiers[1].hex, '#ffa75e');
    assert.equal(solarisCfg.tiers[5].hex, '#ff8800');
    assert.equal(solarisCfg.tiers[5].intensity, 3);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
  }
});
