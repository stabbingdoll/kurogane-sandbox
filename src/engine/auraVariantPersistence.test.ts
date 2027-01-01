import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AURA_TIER_KEYS,
  createDefaultAuroraShaderParams,
  createDefaultGlobalAuraConfig,
  createDefaultSakuraShaderParams,
  GLOBAL_AURA_CONFIG_KEY,
  loadGlobalAuraConfig,
  saveSingleAuraAllTiers,
} from './globalAuraConfigStore';

function installMockWindowStorage() {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
  const mockWindow = {
    localStorage: mockLocalStorage,
    dispatchEvent() {
      return true;
    },
    addEventListener() {},
    removeEventListener() {},
  };
  (globalThis as unknown as { window?: unknown }).window = mockWindow;
  (globalThis as unknown as { CustomEvent?: unknown }).CustomEvent = class {
    type: string;
    constructor(type: string) {
      this.type = type;
    }
  };
  return { store, mockLocalStorage };
}

test('default global Aura config uses original 6x7 mesh and classic defaults for all Auras', () => {
  const cfg = createDefaultGlobalAuraConfig();
  assert.equal(cfg.bgMixerMode, 'classic_mesh');
  for (const tier of AURA_TIER_KEYS) {
    assert.equal(cfg.auras.sakura.tiers[tier].sakura?.styleMode, 'classic');
    assert.equal(cfg.auras.aurora.tiers[tier].aurora?.styleMode, 'classic');
    assert.equal(cfg.auras.tsukiyomi.tiers[tier].tsukiyomi?.styleMode, 'classic');
    assert.equal(cfg.auras.kotodama.tiers[tier].aether?.styleMode, 'classic');
  }
});

test('selected Sakura and Aurora variants persist across reloads while deprecated engines stay classic', () => {
  const { store } = installMockWindowStorage();
  try {
    // Seed legacy stored config with deprecated spectrum & lunar_illumination values
    const legacy = createDefaultGlobalAuraConfig();
    legacy.bgMixerMode = 'spectrum';
    legacy.auras.tsukiyomi.tiers[5].tsukiyomi = {
      ...legacy.auras.tsukiyomi.tiers[5].tsukiyomi!,
      styleMode: 'lunar_illumination',
    };
    store.set(GLOBAL_AURA_CONFIG_KEY, JSON.stringify(legacy));

    // Loading sanitizes deprecated Spectrum and Tsukiyomi Lunar back to classic
    const loaded1 = loadGlobalAuraConfig();
    assert.equal(loaded1.bgMixerMode, 'classic_mesh');
    assert.equal(loaded1.auras.tsukiyomi.tiers[5].tsukiyomi?.styleMode, 'classic');
    assert.equal(loaded1.auras.sakura.tiers[5].sakura?.styleMode, 'classic');
    assert.equal(loaded1.auras.aurora.tiers[5].aurora?.styleMode, 'classic');

    // User selects Classic Refined for both Sakura and Aurora
    const nextSakuraTiers = { ...loaded1.auras.sakura.tiers };
    const nextAuroraTiers = { ...loaded1.auras.aurora.tiers };
    for (const k of AURA_TIER_KEYS) {
      nextSakuraTiers[k] = {
        ...nextSakuraTiers[k],
        sakura: {
          ...(nextSakuraTiers[k].sakura ?? createDefaultSakuraShaderParams(k)),
          styleMode: 'classic_refined',
        },
      };
      nextAuroraTiers[k] = {
        ...nextAuroraTiers[k],
        aurora: {
          ...(nextAuroraTiers[k].aurora ?? createDefaultAuroraShaderParams(k)),
          styleMode: 'classic_refined',
        },
      };
    }
    saveSingleAuraAllTiers('sakura', { ...loaded1.auras.sakura, tiers: nextSakuraTiers });
    saveSingleAuraAllTiers('aurora', { ...loaded1.auras.aurora, tiers: nextAuroraTiers });

    // Simulated page reload remembers both chosen variants across all 5 tiers
    const reloaded = loadGlobalAuraConfig();
    assert.equal(reloaded.bgMixerMode, 'classic_mesh');
    for (const k of AURA_TIER_KEYS) {
      assert.equal(reloaded.auras.sakura.tiers[k].sakura?.styleMode, 'classic_refined');
      assert.equal(reloaded.auras.aurora.tiers[k].aurora?.styleMode, 'classic_refined');
      assert.equal(reloaded.auras.tsukiyomi.tiers[k].tsukiyomi?.styleMode, 'classic');
    }
  } finally {
    delete (globalThis as unknown as { window?: unknown }).window;
    delete (globalThis as unknown as { CustomEvent?: unknown }).CustomEvent;
  }
});
