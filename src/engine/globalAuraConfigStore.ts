import { useEffect, useState } from 'react';
import {
  CONDENSED_ESSENCE_ORDER,
  CONDENSED_ESSENCES,
  DEFAULT_PROTOTYPE_TUNING,
  type EssenceId,
  type PrototypeCardTuning,
} from './auraEssencePrototype';
import {
  hexToNormalizedRgb,
  loadSolarisFlareConfig,
  normalizeHex,
  saveSolarisFlareConfig,
  SOLARIS_FLARE_TIERS,
  type SolarisFlareTierKey,
} from './solarisFlareStore';
import {
  DEFAULT_SPECTRUM_MIXER_PARAMS,
  type SpectrumMixerParams,
} from './spectrumAuraMath';

export { DEFAULT_SPECTRUM_MIXER_PARAMS, type SpectrumMixerParams };

/**
 * Shared background Aura color-blending engine:
 * - 'spectrum': New living directional light-field engine (12 moving anisotropic optical sources)
 * - 'classic_mesh': Preserved original 6x7 B-spline static mesh mixer
 */
export type BackgroundMixerMode = 'spectrum' | 'classic_mesh';

export const SPECTRUM_MIXER_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  swatch: string;
  params: SpectrumMixerParams;
}> = [
  {
    id: 'optical_silk',
    label: 'Optical Silk',
    swatch: '#e9469f',
    params: { ...DEFAULT_SPECTRUM_MIXER_PARAMS },
  },
  {
    id: 'prism_jewel',
    label: 'Prism Jewel',
    swatch: '#38bdf8',
    params: {
      sourceSize: 0.96,
      motionSpeed: 0.84,
      blendSoftness: 0.22,
      colorSeparation: 0.82,
      vibrancy: 1.32,
      luminosity: 1.12,
      pointerInteraction: 1.15,
      colorVariation: 0.56,
      edgePrism: 1.12,
    },
  },
  {
    id: 'velvet_nebula',
    label: 'Velvet Nebula',
    swatch: '#a855f7',
    params: {
      sourceSize: 1.24,
      motionSpeed: 0.48,
      blendSoftness: 0.58,
      colorSeparation: 0.54,
      vibrancy: 1.14,
      luminosity: 0.96,
      pointerInteraction: 0.85,
      colorVariation: 0.36,
      edgePrism: 0.52,
    },
  },
  {
    id: 'kinetic_lens',
    label: 'Kinetic Lens',
    swatch: '#10b981',
    params: {
      sourceSize: 1.02,
      motionSpeed: 1.35,
      blendSoftness: 0.28,
      colorSeparation: 0.76,
      vibrancy: 1.24,
      luminosity: 1.08,
      pointerInteraction: 1.4,
      colorVariation: 0.68,
      edgePrism: 0.96,
    },
  },
];

function sanitizeBgMixerMode(_val: unknown): BackgroundMixerMode {
  // Spectrum Light Field deprecated; stick with the original 6×7 B-spline mesh.
  return 'classic_mesh';
}

// =============================================================================
// GLOBAL 14-AURA PER-TIER DESIGNER STORE
// Persists custom color-wheel tints, per-tier (T1-T5) intensity/spread/speed/
// flare rim overrides, AND the global manual mixer sliders across ALL profiles.
// =============================================================================

export type AuraTierKey = SolarisFlareTierKey;
export const AURA_TIER_KEYS: readonly AuraTierKey[] = SOLARIS_FLARE_TIERS;

/**
 * Mercury visual composition mode:
 * - 'anodized': Metallic material modifier (ingests stacked Aura spatial colors as conductor albedo + T1-T5 polish evolution)
 * - 'bevel_only': Machined metallic bevel frame ONLY (inner card & stacked Auras completely untouched)
 * - 'legacy_overlay': Previous neutral silver screen-blend overlay (kept for Before/After comparison)
 */
export type MercuryMaterialMode = 'anodized' | 'bevel_only' | 'legacy_overlay';

function sanitizeMercuryMode(val: unknown): MercuryMaterialMode {
  if (val === 'legacy_overlay' || val === 'bevel_only' || val === 'anodized') return val;
  return 'anodized';
}

export interface SingularityShaderParams {
  density: number; // 0.2..2.5 (1.0 = default 1.38 disk density)
  turbulence: number; // 0..2.0 (1.0 = default 4.46 disk turbulence)
  doppler: number; // 0..2.0 (1.0 = default 1.21 relativistic Doppler beaming)
  starBrightness: number; // 0..2.5 (1.0 = default lensed starfield brightness)
  cameraRollDeg: number; // -45..45 deg (default -15 deg = -0.27 rad)
  cameraPitchDeg: number; // 2..35 deg (default 9 deg = 0.16 rad)
  cameraZoom: number; // 0.6..1.5 (1.0 = default framing)
}

export type AetherStyleMode = 'classic' | 'alchemy' | 'liquid_glass';

export type SakuraStyleMode = 'classic' | 'classic_refined' | 'cosmic_nebula';

export interface SakuraShaderParams {
  /** Selectable Sakura visual engine: 'classic' (Default Original Sakura), 'classic_refined' (Refined Classic Petals & Rose Breeze), or 'cosmic_nebula' (WebGL2 Nebula). */
  styleMode?: SakuraStyleMode;
  /** Volumetric FBM cosmic nebula contrast & swirling dust-lane richness (0.2..1.6). */
  nebulaDepth: number;
  /** Layered rose/orchid celestial mist & ionized emission rim sheen (0.1..1.5). */
  mistDensity: number;
  /** Luminous 3D-tumbling petal-particle count & brightness multiplier (0.0..1.6). */
  petalDensity: number;
  /** Delicate flowing silk stardust ribbons & curved petal comet trails (0.0..1.8). */
  trailLength: number;
  /** Ethereal 5-fold astronomical blossom nebula heart & T5 filigree bloom (0.0..1.6). */
  blossomBloom: number;
  /** Star-nursery micro-stars & rare 4-point diamond glints (0.0..1.6). */
  starlightDust: number;
}

export function createDefaultSakuraShaderParams(tier: AuraTierKey): SakuraShaderParams {
  const presets: Record<AuraTierKey, SakuraShaderParams> = {
    1: {
      styleMode: 'classic',
      nebulaDepth: 0.52,
      mistDensity: 0.48,
      petalDensity: 0.62,
      trailLength: 0.55,
      blossomBloom: 0.25,
      starlightDust: 0.45,
    },
    2: {
      styleMode: 'classic',
      nebulaDepth: 0.72,
      mistDensity: 0.68,
      petalDensity: 0.80,
      trailLength: 0.78,
      blossomBloom: 0.50,
      starlightDust: 0.65,
    },
    3: {
      styleMode: 'classic',
      nebulaDepth: 0.92,
      mistDensity: 0.88,
      petalDensity: 0.96,
      trailLength: 1.0,
      blossomBloom: 0.78,
      starlightDust: 0.86,
    },
    4: {
      styleMode: 'classic',
      nebulaDepth: 1.12,
      mistDensity: 1.08,
      petalDensity: 1.14,
      trailLength: 1.22,
      blossomBloom: 1.06,
      starlightDust: 1.08,
    },
    5: {
      styleMode: 'classic',
      nebulaDepth: 1.32,
      mistDensity: 1.26,
      petalDensity: 1.32,
      trailLength: 1.44,
      blossomBloom: 1.34,
      starlightDust: 1.28,
    },
  };
  return { ...presets[tier] };
}

export const DEFAULT_SAKURA_SHADER_PARAMS: SakuraShaderParams = createDefaultSakuraShaderParams(3);

export const SAKURA_NEBULA_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  swatch: string;
  params: Partial<SakuraShaderParams>;
}> = [
  {
    id: 'celestial_bloom',
    label: 'Celestial Bloom',
    swatch: '#f472b6',
    params: {
      styleMode: 'cosmic_nebula',
      nebulaDepth: 1.32,
      mistDensity: 1.26,
      petalDensity: 1.32,
      trailLength: 1.44,
      blossomBloom: 1.34,
      starlightDust: 1.28,
    },
  },
  {
    id: 'midnight_orchid',
    label: 'Midnight Orchid',
    swatch: '#c026d3',
    params: {
      styleMode: 'cosmic_nebula',
      nebulaDepth: 1.48,
      mistDensity: 1.14,
      petalDensity: 0.95,
      trailLength: 1.18,
      blossomBloom: 1.12,
      starlightDust: 1.42,
    },
  },
  {
    id: 'hanafubuki_mist',
    label: 'Hanafubuki Mist',
    swatch: '#fbcfe8',
    params: {
      styleMode: 'cosmic_nebula',
      nebulaDepth: 1.08,
      mistDensity: 1.36,
      petalDensity: 1.52,
      trailLength: 1.65,
      blossomBloom: 1.22,
      starlightDust: 1.10,
    },
  },
  {
    id: 'rose_quartz',
    label: 'Rose Quartz Veil',
    swatch: '#fb7185',
    params: {
      styleMode: 'cosmic_nebula',
      nebulaDepth: 0.94,
      mistDensity: 1.42,
      petalDensity: 0.88,
      trailLength: 1.12,
      blossomBloom: 1.46,
      starlightDust: 0.96,
    },
  },
];

export type AuroraStyleMode = 'borealis' | 'classic_refined' | 'classic';

export interface AuroraShaderParams {
  /** Selectable Aurora visual engine: 'borealis' (New Layered Borealis Curtains), 'classic_refined' (Refined Classic Feathered Veils), or 'classic' (Preserved Original Aurora). */
  styleMode?: AuroraStyleMode;
  /** Layered 3D curtain dimensionality & optical limb-brightening contrast (0.2..1.6). */
  curtainDepth: number;
  /** Fine vertical geomagnetic field-line striation crispness (0.1..1.6). */
  rayFineStructure: number;
  /** Weightless flowing silk light ribbons & organic wave motion (0.0..1.8). */
  ribbonFlow: number;
  /** Spectral transition from emerald/teal into arctic cyan & high-altitude violet (0.0..1.6). */
  spectralShift: number;
  /** Luminous mint lower ionization edge & T5 polar zenith corona shimmer (0.0..1.6). */
  zenithBloom: number;
  /** Arctic night-sky starfield & subtle atmospheric shimmer (0.0..1.6). */
  polarStars: number;
}

export function createDefaultAuroraShaderParams(tier: AuraTierKey): AuroraShaderParams {
  const presets: Record<AuraTierKey, AuroraShaderParams> = {
    1: {
      styleMode: 'classic',
      curtainDepth: 0.50,
      rayFineStructure: 0.44,
      ribbonFlow: 0.52,
      spectralShift: 0.30,
      zenithBloom: 0.32,
      polarStars: 0.46,
    },
    2: {
      styleMode: 'classic',
      curtainDepth: 0.72,
      rayFineStructure: 0.68,
      ribbonFlow: 0.76,
      spectralShift: 0.54,
      zenithBloom: 0.56,
      polarStars: 0.66,
    },
    3: {
      styleMode: 'classic',
      curtainDepth: 0.94,
      rayFineStructure: 0.92,
      ribbonFlow: 1.00,
      spectralShift: 0.80,
      zenithBloom: 0.82,
      polarStars: 0.86,
    },
    4: {
      styleMode: 'classic',
      curtainDepth: 1.14,
      rayFineStructure: 1.14,
      ribbonFlow: 1.24,
      spectralShift: 1.06,
      zenithBloom: 1.08,
      polarStars: 1.08,
    },
    5: {
      styleMode: 'classic',
      curtainDepth: 1.34,
      rayFineStructure: 1.36,
      ribbonFlow: 1.46,
      spectralShift: 1.32,
      zenithBloom: 1.34,
      polarStars: 1.28,
    },
  };
  return { ...presets[tier] };
}

export const DEFAULT_AURORA_SHADER_PARAMS: AuroraShaderParams = createDefaultAuroraShaderParams(3);

export const AURORA_BOREALIS_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  swatch: string;
  params: Partial<AuroraShaderParams>;
}> = [
  {
    id: 'boreal_crown',
    label: 'Boreal Crown',
    swatch: '#2dd4bf',
    params: {
      styleMode: 'borealis',
      curtainDepth: 1.34,
      rayFineStructure: 1.36,
      ribbonFlow: 1.46,
      spectralShift: 1.32,
      zenithBloom: 1.34,
      polarStars: 1.28,
    },
  },
  {
    id: 'arctic_emerald',
    label: 'Arctic Emerald',
    swatch: '#10b981',
    params: {
      styleMode: 'borealis',
      curtainDepth: 1.44,
      rayFineStructure: 1.52,
      ribbonFlow: 1.16,
      spectralShift: 0.72,
      zenithBloom: 1.18,
      polarStars: 1.14,
    },
  },
  {
    id: 'substorm_ribbon',
    label: 'Substorm Ribbon',
    swatch: '#38bdf8',
    params: {
      styleMode: 'borealis',
      curtainDepth: 1.24,
      rayFineStructure: 1.28,
      ribbonFlow: 1.68,
      spectralShift: 1.44,
      zenithBloom: 1.42,
      polarStars: 1.36,
    },
  },
  {
    id: 'glacial_twilight',
    label: 'Glacial Twilight',
    swatch: '#8b5cf6',
    params: {
      styleMode: 'borealis',
      curtainDepth: 1.18,
      rayFineStructure: 1.10,
      ribbonFlow: 1.26,
      spectralShift: 1.58,
      zenithBloom: 1.24,
      polarStars: 1.44,
    },
  },
];

export type TsukiyomiStyleMode = 'lunar_illumination' | 'classic';

export interface TsukiyomiShaderParams {
  /** Selectable Tsukiyomi visual engine: 'lunar_illumination' (New 3D Selenographic Moon & Halos) or 'classic' (Preserved Original). */
  styleMode?: TsukiyomiStyleMode;
  /** Illuminated lunar phase fraction: 0.04 (slender new crescent) -> 0.5 (quarter) -> 1.0 (full moon). */
  lunarPhase: number;
  /** Selenographic maria contrast & crater relief crispness along the terminator (0.1..1.6). */
  surfaceDetail: number;
  /** Atmospheric silver-violet aureole & 22-deg ice-crystal lunar halo strength (0.0..1.6). */
  haloIntensity: number;
  /** Drifting nocturnal cirrus mist & forward-scattered silver lining density (0.0..1.6). */
  mistDensity: number;
  /** Subtle cool-indigo Earthshine illuminating the shadowed hemisphere (0.0..1.5). */
  earthshine: number;
  /** Tranquil moonlit horizon water reflection shimmer (0.0..1.6). */
  waterShimmer: number;
}

export function createDefaultTsukiyomiShaderParams(tier: AuraTierKey): TsukiyomiShaderParams {
  const presets: Record<AuraTierKey, TsukiyomiShaderParams> = {
    1: {
      styleMode: 'classic',
      lunarPhase: 0.16,
      surfaceDetail: 0.52,
      haloIntensity: 0.44,
      mistDensity: 0.42,
      earthshine: 0.62,
      waterShimmer: 0.0,
    },
    2: {
      styleMode: 'classic',
      lunarPhase: 0.34,
      surfaceDetail: 0.72,
      haloIntensity: 0.66,
      mistDensity: 0.64,
      earthshine: 0.76,
      waterShimmer: 0.34,
    },
    3: {
      styleMode: 'classic',
      lunarPhase: 0.56,
      surfaceDetail: 0.94,
      haloIntensity: 0.88,
      mistDensity: 0.84,
      earthshine: 0.86,
      waterShimmer: 0.68,
    },
    4: {
      styleMode: 'classic',
      lunarPhase: 0.78,
      surfaceDetail: 1.12,
      haloIntensity: 1.12,
      mistDensity: 1.02,
      earthshine: 0.92,
      waterShimmer: 0.96,
    },
    5: {
      styleMode: 'classic',
      lunarPhase: 0.96,
      surfaceDetail: 1.24,
      haloIntensity: 1.28,
      mistDensity: 1.14,
      earthshine: 1.0,
      waterShimmer: 1.18,
    },
  };
  return { ...presets[tier] };
}

export const DEFAULT_TSUKIYOMI_SHADER_PARAMS: TsukiyomiShaderParams =
  createDefaultTsukiyomiShaderParams(3);

export const TSUKIYOMI_LUNAR_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  swatch: string;
  params: Partial<TsukiyomiShaderParams>;
}> = [
  {
    id: 'sovereign_full',
    label: 'Sovereign Full Moon',
    swatch: '#e0e7ff',
    params: {
      styleMode: 'lunar_illumination',
      lunarPhase: 0.96,
      surfaceDetail: 1.24,
      haloIntensity: 1.28,
      mistDensity: 1.14,
      earthshine: 1.0,
      waterShimmer: 1.18,
    },
  },
  {
    id: 'silver_crescent',
    label: 'Silver Crescent',
    swatch: '#818cf8',
    params: {
      styleMode: 'lunar_illumination',
      lunarPhase: 0.24,
      surfaceDetail: 1.05,
      haloIntensity: 0.86,
      mistDensity: 0.92,
      earthshine: 1.12,
      waterShimmer: 0.64,
    },
  },
  {
    id: 'crater_terminator',
    label: 'Quarter Terminator',
    swatch: '#a5b4fc',
    params: {
      styleMode: 'lunar_illumination',
      lunarPhase: 0.52,
      surfaceDetail: 1.44,
      haloIntensity: 0.96,
      mistDensity: 0.78,
      earthshine: 0.94,
      waterShimmer: 0.82,
    },
  },
  {
    id: 'ice_tsukikasa',
    label: 'Frost Halo · 月暈',
    swatch: '#bae6fd',
    params: {
      styleMode: 'lunar_illumination',
      lunarPhase: 0.86,
      surfaceDetail: 1.06,
      haloIntensity: 1.54,
      mistDensity: 1.28,
      earthshine: 0.88,
      waterShimmer: 1.32,
    },
  },
];

export interface AetherShaderParams {
  /** Selectable Aether visual engine: 'alchemy' (New Default: Thermal Seal + Oil-Slick Chrome Kanji) or 'liquid_glass' (Preserved LiquidGlass Prism). */
  styleMode?: AetherStyleMode;
  // --- New Aether Alchemy parameters ---
  /** Morphing thermal seal scale multiplier (0.5..1.5, default tuned per tier). */
  sealScale?: number;
  /** Infrared thermal conduction ceiling / warmth window (0.2..1.35). */
  thermalRange?: number;
  /** Oil-slick liquid-chrome Kanji iridescence saturation (0.15..1.5). */
  chromeSaturation?: number;
  /** Exact-EDT Kanji 3D bevel sculpting depth (0.3..1.8). */
  bevelDepth?: number;
  /** Razor-thin traveling rim glint & edge bloom energy (0.0..1.8). */
  rimGlint?: number;
  /** Subtle tactile print film grain across the oil-slick glyph (0.0..1.0). */
  filmGrain?: number;
  // --- Preserved LiquidGlass Prism parameters (used when styleMode === 'liquid_glass') ---
  facetDepth: number; // 0.1..1.0 (multi-depth crystal plane count, strata & bevel cut depth)
  refraction: number; // 0.0..1.0 (Maxime Heckel uRefractPower — Snell IOR light bending)
  dispersion: number; // 0.0..1.5 (Maxime Heckel uChromaticAberration — 6-band spectral split)
  crystalClarity: number; // 0.1..1.0 (optical transmittance, clarity & underlying saturation)
  edgeGleam: number; // 0.0..2.0 (Fresnel & precision-cut bevel specular edge gleam)
  parallax: number; // 0.0..2.0 (layered Z-depth shift under 3D card tilt)
}

export function createDefaultAetherShaderParams(tier: AuraTierKey): AetherShaderParams {
  const presets: Record<AuraTierKey, AetherShaderParams> = {
    1: {
      styleMode: 'classic',
      sealScale: 0.88,
      thermalRange: 0.42,
      chromeSaturation: 0.46,
      bevelDepth: 0.72,
      rimGlint: 0.48,
      filmGrain: 0.18,
      facetDepth: 0.28,
      refraction: 0.36,
      dispersion: 0.42,
      crystalClarity: 0.94,
      edgeGleam: 0.72,
      parallax: 0.65,
    },
    2: {
      styleMode: 'classic',
      sealScale: 0.96,
      thermalRange: 0.64,
      chromeSaturation: 0.74,
      bevelDepth: 0.90,
      rimGlint: 0.76,
      filmGrain: 0.20,
      facetDepth: 0.48,
      refraction: 0.50,
      dispersion: 0.65,
      crystalClarity: 0.94,
      edgeGleam: 0.95,
      parallax: 0.88,
    },
    3: {
      styleMode: 'classic',
      sealScale: 1.02,
      thermalRange: 0.88,
      chromeSaturation: 0.98,
      bevelDepth: 1.08,
      rimGlint: 1.02,
      filmGrain: 0.22,
      facetDepth: 0.68,
      refraction: 0.64,
      dispersion: 0.90,
      crystalClarity: 0.95,
      edgeGleam: 1.18,
      parallax: 1.10,
    },
    4: {
      styleMode: 'classic',
      sealScale: 1.08,
      thermalRange: 1.05,
      chromeSaturation: 1.14,
      bevelDepth: 1.24,
      rimGlint: 1.26,
      filmGrain: 0.24,
      facetDepth: 0.86,
      refraction: 0.78,
      dispersion: 1.12,
      crystalClarity: 0.95,
      edgeGleam: 1.38,
      parallax: 1.32,
    },
    5: {
      styleMode: 'classic',
      sealScale: 1.04,
      thermalRange: 1.20,
      chromeSaturation: 1.28,
      bevelDepth: 1.40,
      rimGlint: 1.48,
      filmGrain: 0.24,
      facetDepth: 1.0,
      refraction: 0.88,
      dispersion: 1.28,
      crystalClarity: 0.96,
      edgeGleam: 1.58,
      parallax: 1.50,
    },
  };
  return { ...presets[tier] };
}

export const DEFAULT_AETHER_SHADER_PARAMS: AetherShaderParams = createDefaultAetherShaderParams(3);

export const AETHER_ALCHEMY_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  swatch: string;
  params: Partial<AetherShaderParams>;
}> = [
  {
    id: 'sovereign_thermal',
    label: 'Sovereign Thermal',
    swatch: '#fb923c',
    params: {
      styleMode: 'alchemy',
      sealScale: 1.04,
      thermalRange: 1.20,
      chromeSaturation: 1.28,
      bevelDepth: 1.40,
      rimGlint: 1.48,
      filmGrain: 0.24,
    },
  },
  {
    id: 'bismuth_slick',
    label: 'Bismuth Chrome',
    swatch: '#38bdf8',
    params: {
      styleMode: 'alchemy',
      sealScale: 1.02,
      thermalRange: 0.78,
      chromeSaturation: 1.42,
      bevelDepth: 1.52,
      rimGlint: 1.62,
      filmGrain: 0.16,
    },
  },
  {
    id: 'cryo_quench',
    label: 'Cryo Cobalt',
    swatch: '#6366f1',
    params: {
      styleMode: 'alchemy',
      sealScale: 0.96,
      thermalRange: 0.34,
      chromeSaturation: 0.72,
      bevelDepth: 1.16,
      rimGlint: 1.18,
      filmGrain: 0.14,
    },
  },
  {
    id: 'solar_crucible',
    label: 'Solar Crucible',
    swatch: '#facc15',
    params: {
      styleMode: 'alchemy',
      sealScale: 1.22,
      thermalRange: 1.35,
      chromeSaturation: 1.10,
      bevelDepth: 1.28,
      rimGlint: 1.36,
      filmGrain: 0.28,
    },
  },
];

export const AETHER_SHADER_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  swatch: string;
  params: AetherShaderParams;
}> = [
  {
    id: 'diamond',
    label: 'Diamond Prism',
    swatch: '#e0f2fe',
    params: {
      ...createDefaultAetherShaderParams(5),
      styleMode: 'liquid_glass',
      facetDepth: 1.0,
      refraction: 0.88,
      dispersion: 1.28,
      crystalClarity: 0.96,
      edgeGleam: 1.58,
      parallax: 1.50,
    },
  },
  {
    id: 'quartz',
    label: 'Liquid Lens',
    swatch: '#bae6fd',
    params: {
      ...createDefaultAetherShaderParams(3),
      styleMode: 'liquid_glass',
      facetDepth: 0.58,
      refraction: 0.95,
      dispersion: 0.78,
      crystalClarity: 0.92,
      edgeGleam: 1.12,
      parallax: 1.05,
    },
  },
  {
    id: 'spectral',
    label: 'Spectral Cut',
    swatch: '#a5b4fc',
    params: {
      ...createDefaultAetherShaderParams(5),
      styleMode: 'liquid_glass',
      facetDepth: 1.0,
      refraction: 0.92,
      dispersion: 1.5,
      crystalClarity: 0.94,
      edgeGleam: 1.78,
      parallax: 1.65,
    },
  },
  {
    id: 'whisper',
    label: 'Frosted Bevel',
    swatch: '#7dd3fc',
    params: {
      ...createDefaultAetherShaderParams(2),
      styleMode: 'liquid_glass',
      facetDepth: 0.42,
      refraction: 0.52,
      dispersion: 0.48,
      crystalClarity: 0.62,
      edgeGleam: 0.92,
      parallax: 0.75,
    },
  },
];

export const DEFAULT_SINGULARITY_SHADER_PARAMS: SingularityShaderParams = {
  density: 1.0,
  turbulence: 1.0,
  doppler: 1.0,
  starBrightness: 1.0,
  cameraRollDeg: -15,
  cameraPitchDeg: 9,
  cameraZoom: 1.0,
};

export interface MercuryShaderParams {
  metalness: number; // 0..1
  roughness: number; // 0..1
  blurStrength: number; // 0..40
  grayscale: number; // 0..1 (desaturates reflection tint)
  warp: number; // 0..2
  warpScale: number; // 0.2..4
  shine: number; // 0..3
  bevel: number; // 0..16
  glare: number; // 0..1
  radiusPx: number; // 0..48 (card corner radius override)
  antialiasing: number; // 0.5..4.0 (SDF edge & corner bevel AA multiplier)
}

export type MercuryFontEngine = 'neon_metal' | 'reflective_card';
export type MercuryReflectiveTheme = 'dark' | 'light';

export interface MercuryFontParams {
  enabled: boolean; // Independent toggle for metallic kanji font effect
  fontEngine?: MercuryFontEngine; // 'neon_metal' (unified studio chrome) | 'reflective_card' (React Bits ReflectiveCard stroke engine)
  reflectiveTheme?: MercuryReflectiveTheme; // Used by 'reflective_card': 'dark' (smoked obsidian) | 'light' (brushed platinum)
  intensity: number; // 0..3.0 (overall metallic luster on the kanji glyph)
  metalness: number; // 0..1.0 (0 = matte ivory ink, 1 = liquid mirror chrome kanji)
  roughness: number; // 0..1.0 (0 = mirror reflection, 1 = brushed satin grain)
  blurStrength: number; // 0..40 px (reflection softness inside glyph strokes)
  grayscale: number; // 0..1.0 (desaturates metallic tint & color reflections)
  warp: number; // 0..2.0 (liquid-mercury undulating wave distortion inside glyph)
  warpScale: number; // 0.2..4.0 (wave size/frequency of liquid-mercury ripples)
  bevel: number; // 0..16.0 px (3D embossed chisel depth on kanji strokes)
  shine: number; // 0..3.0 (sweeping diagonal specular ribbon across glyph)
  glare: number; // 0..1.0 (pointer-tracked specular glint spot on glyph)
  antialiasing: number; // 0.5..4.0 (edge & emboss crispness/softness)
  speed: number; // 0..3.0 (ambient shine & ripple drift speed; 0 = paused)
  tintHex: string; // Independent metallic tint hex for the kanji font
  tintStrength: number; // 0..1.0 (0 = pure silver/platinum, 1 = full custom metal tint)
  auraBlend: number; // 0..1.0 (blends stacked Aura hues & Celestial rainbow foil into metallic kanji)
  shadowDepth: number; // 0..2.0 (engraved 3D drop shadow depth)
}

export function createDefaultMercuryFontParams(tier: AuraTierKey): MercuryFontParams {
  const presets: Record<AuraTierKey, MercuryFontParams> = {
    1: {
      enabled: true,
      intensity: 0.78,
      metalness: 0.55,
      roughness: 0.52,
      blurStrength: 10,
      grayscale: 0.0,
      warp: 0.15,
      warpScale: 1.8,
      bevel: 1.5,
      shine: 0.45,
      glare: 0.25,
      antialiasing: 2.0,
      speed: 0.75,
      tintHex: '#cbd5e1',
      tintStrength: 0.0,
      auraBlend: 0.75,
      shadowDepth: 0.7,
    },
    2: {
      enabled: true,
      intensity: 0.9,
      metalness: 0.72,
      roughness: 0.38,
      blurStrength: 8,
      grayscale: 0.0,
      warp: 0.25,
      warpScale: 1.8,
      bevel: 3.0,
      shine: 0.75,
      glare: 0.4,
      antialiasing: 2.0,
      speed: 0.88,
      tintHex: '#dce4ef',
      tintStrength: 0.0,
      auraBlend: 0.75,
      shadowDepth: 0.9,
    },
    3: {
      enabled: true,
      intensity: 1.0,
      metalness: 0.86,
      roughness: 0.24,
      blurStrength: 6,
      grayscale: 0.0,
      warp: 0.4,
      warpScale: 1.8,
      bevel: 4.5,
      shine: 1.05,
      glare: 0.55,
      antialiasing: 2.0,
      speed: 1.0,
      tintHex: '#e2e8f0',
      tintStrength: 0.0,
      auraBlend: 0.75,
      shadowDepth: 1.1,
    },
    4: {
      enabled: true,
      intensity: 1.14,
      metalness: 0.95,
      roughness: 0.12,
      blurStrength: 4,
      grayscale: 0.0,
      warp: 0.5,
      warpScale: 1.6,
      bevel: 6.5,
      shine: 1.35,
      glare: 0.72,
      antialiasing: 2.0,
      speed: 1.05,
      tintHex: '#f1f5f9',
      tintStrength: 0.0,
      auraBlend: 0.75,
      shadowDepth: 1.3,
    },
    5: {
      enabled: true,
      intensity: 1.28,
      metalness: 1.0,
      roughness: 0.05,
      blurStrength: 2,
      grayscale: 0.0,
      warp: 0.6,
      warpScale: 1.5,
      bevel: 8.5,
      shine: 1.65,
      glare: 0.88,
      antialiasing: 2.0,
      speed: 1.1,
      tintHex: '#ffffff',
      tintStrength: 0.0,
      auraBlend: 0.75,
      shadowDepth: 1.5,
    },
  };
  return {
    fontEngine: 'neon_metal',
    reflectiveTheme: 'dark',
    ...presets[tier],
  };
}

export const DEFAULT_MERCURY_FONT_PARAMS: MercuryFontParams = createDefaultMercuryFontParams(3);

export const MERCURY_FONT_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  swatch: string;
  params: MercuryFontParams;
}> = [
  {
    id: 'reactbits',
    label: 'React Bits Chrome',
    swatch: '#94a3b8',
    params: {
      enabled: true,
      fontEngine: 'reflective_card',
      reflectiveTheme: 'dark',
      intensity: 1.0,
      metalness: 1.0,
      roughness: 0.3,
      blurStrength: 6,
      grayscale: 1.0,
      warp: 0.6,
      warpScale: 1.0,
      bevel: 12.0,
      shine: 1.0,
      glare: 0.5,
      antialiasing: 2.5,
      speed: 0.6,
      tintHex: '#ffffff',
      tintStrength: 0.0,
      auraBlend: 0.75,
      shadowDepth: 1.15,
    },
  },
  {
    id: 'chrome',
    label: 'Liquid Chrome',
    swatch: '#f8fafc',
    params: {
      enabled: true,
      intensity: 1.2,
      metalness: 1.0,
      roughness: 0.06,
      blurStrength: 3,
      grayscale: 0.0,
      warp: 0.55,
      warpScale: 1.5,
      bevel: 7.5,
      shine: 1.55,
      glare: 0.8,
      antialiasing: 2.0,
      speed: 1.0,
      tintHex: '#ffffff',
      tintStrength: 0.0,
      auraBlend: 0.8,
      shadowDepth: 1.35,
    },
  },
  {
    id: 'brushed',
    label: 'Brushed Steel',
    swatch: '#cbd5e1',
    params: {
      enabled: true,
      intensity: 1.0,
      metalness: 0.88,
      roughness: 0.58,
      blurStrength: 8,
      grayscale: 0.6,
      warp: 0.1,
      warpScale: 2.2,
      bevel: 4.5,
      shine: 0.9,
      glare: 0.45,
      antialiasing: 2.0,
      speed: 0.85,
      tintHex: '#cbd5e1',
      tintStrength: 0.15,
      auraBlend: 0.45,
      shadowDepth: 1.1,
    },
  },
  {
    id: 'gold',
    label: 'Liquid Gold',
    swatch: '#f59e0b',
    params: {
      enabled: true,
      intensity: 1.25,
      metalness: 1.0,
      roughness: 0.12,
      blurStrength: 4,
      grayscale: 0.0,
      warp: 0.45,
      warpScale: 1.6,
      bevel: 7.0,
      shine: 1.6,
      glare: 0.85,
      antialiasing: 2.0,
      speed: 1.0,
      tintHex: '#fbbf24',
      tintStrength: 0.85,
      auraBlend: 0.25,
      shadowDepth: 1.4,
    },
  },
  {
    id: 'obsidian',
    label: 'Obsidian Steel',
    swatch: '#475569',
    params: {
      enabled: true,
      intensity: 0.88,
      metalness: 0.95,
      roughness: 0.16,
      blurStrength: 6,
      grayscale: 0.9,
      warp: 0.35,
      warpScale: 1.8,
      bevel: 8.0,
      shine: 1.4,
      glare: 0.78,
      antialiasing: 2.0,
      speed: 0.9,
      tintHex: '#64748b',
      tintStrength: 0.7,
      auraBlend: 0.3,
      shadowDepth: 1.6,
    },
  },
  {
    id: 'rose',
    label: 'Rose Titanium',
    swatch: '#f4a8b8',
    params: {
      enabled: true,
      intensity: 1.18,
      metalness: 0.96,
      roughness: 0.14,
      blurStrength: 5,
      grayscale: 0.0,
      warp: 0.45,
      warpScale: 1.5,
      bevel: 6.5,
      shine: 1.45,
      glare: 0.72,
      antialiasing: 2.0,
      speed: 1.0,
      tintHex: '#f4a8b8',
      tintStrength: 0.78,
      auraBlend: 0.25,
      shadowDepth: 1.25,
    },
  },
  {
    id: 'cobalt',
    label: 'Cobalt Chrome',
    swatch: '#60a5fa',
    params: {
      enabled: true,
      intensity: 1.2,
      metalness: 0.98,
      roughness: 0.1,
      blurStrength: 4,
      grayscale: 0.0,
      warp: 0.5,
      warpScale: 1.4,
      bevel: 7.0,
      shine: 1.5,
      glare: 0.78,
      antialiasing: 2.0,
      speed: 1.05,
      tintHex: '#60a5fa',
      tintStrength: 0.75,
      auraBlend: 0.25,
      shadowDepth: 1.3,
    },
  },
];

export const DEFAULT_MERCURY_SHADER_PARAMS: MercuryShaderParams = {
  metalness: 1.0,
  roughness: 0.2,
  blurStrength: 6,
  grayscale: 0.0,
  warp: 0.45,
  warpScale: 1.8,
  shine: 1.15,
  bevel: 9.5,
  glare: 0.55,
  radiusPx: 14,
  antialiasing: 2.0,
};

export const MERCURY_MATERIAL_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  hex: string;
  params: MercuryShaderParams;
}> = [
  {
    id: 'steel',
    label: 'Steel',
    hex: '#ffffff',
    params: {
      metalness: 1,
      roughness: 0,
      blurStrength: 6,
      grayscale: 0,
      shine: 0,
      glare: 0,
      warp: 0,
      warpScale: 3,
      bevel: 9.5,
      radiusPx: 40,
      antialiasing: 2.0,
    },
  },
  {
    id: 'mirror',
    label: 'Liquid Mirror',
    hex: '#e2e8f0',
    params: {
      metalness: 1,
      roughness: 0.06,
      blurStrength: 4,
      grayscale: 0.2,
      shine: 1.35,
      glare: 0.72,
      warp: 0.65,
      warpScale: 1.4,
      bevel: 10,
      radiusPx: 16,
      antialiasing: 2.0,
    },
  },
  {
    id: 'brushed',
    label: 'Brushed Chrome',
    hex: '#cbd5e1',
    params: {
      metalness: 0.95,
      roughness: 0.34,
      blurStrength: 8,
      grayscale: 0.6,
      shine: 1.05,
      glare: 0.48,
      warp: 0.15,
      warpScale: 2.2,
      bevel: 6,
      radiusPx: 14,
      antialiasing: 2.0,
    },
  },
  {
    id: 'obsidian',
    label: 'Obsidian Foil',
    hex: '#94a3b8',
    params: {
      metalness: 0.85,
      roughness: 0.18,
      blurStrength: 10,
      grayscale: 1.0,
      shine: 0.95,
      glare: 0.65,
      warp: 0.4,
      warpScale: 1.8,
      bevel: 12,
      radiusPx: 14,
      antialiasing: 2.0,
    },
  },
  {
    id: 'titanium',
    label: 'Titanium Satin',
    hex: '#b8c7dc',
    params: {
      metalness: 0.9,
      roughness: 0.46,
      blurStrength: 14,
      grayscale: 0.1,
      shine: 1.25,
      glare: 0.38,
      warp: 0.25,
      warpScale: 2.8,
      bevel: 8,
      radiusPx: 20,
      antialiasing: 2.0,
    },
  },
  {
    id: 'rose',
    label: 'Molten Rose',
    hex: '#f4c6c0',
    params: {
      metalness: 1.0,
      roughness: 0.14,
      blurStrength: 6,
      grayscale: 0.0,
      shine: 1.4,
      glare: 0.7,
      warp: 0.55,
      warpScale: 1.5,
      bevel: 9.5,
      radiusPx: 18,
      antialiasing: 2.0,
    },
  },
];

export interface AuraTierCustomSettings {
  hex: string; // Custom color-wheel tint (#rrggbb)
  colorTintStrength: number; // 0..1 (0 = original curated palette, 1 = full custom tint)
  intensity: number; // 0..3.0 (scales Aura's signature FX energy)
  rimIntensity: number; // 0..3.0 (VGPU Flare Rim intensity; Solaris's primary effect, optional on others)
  spread: number; // 0..2.0 (flare/glow/bloom spread & reach)
  speed: number; // 0..3.0 (animation speed multiplier; 0 = paused)
  centerClear: number; // 0..1.0 (protects center kanji from inward glow/flare)
  singularity?: SingularityShaderParams; // Dedicated ray-marched Black Hole controls
  mercury?: MercuryShaderParams; // Dedicated Reflective Chrome Plate / Bevel controls
  mercuryFont?: MercuryFontParams; // Independent per-tier Metallic Kanji Font controls
  aether?: AetherShaderParams; // Dedicated Crystalline Depth refraction & dispersion controls
  sakura?: SakuraShaderParams; // Dedicated Sakura Cosmic Nebula volumetric & petal-trail controls
  aurora?: AuroraShaderParams; // Dedicated Aurora Borealis layered light curtains & spectral controls
  tsukiyomi?: TsukiyomiShaderParams; // Dedicated Tsukiyomi Lunar Illumination phase, selenography & halo controls
}

export interface PerAuraGlobalConfig {
  enabled: boolean; // Admin toggle: render this Aura's visual layer globally
  tiers: Record<AuraTierKey, AuraTierCustomSettings>;
}

export interface GlobalAuraConfig {
  version: 1;
  applyGlobally: boolean; // Master switch: apply saved presets & mixer across all profiles
  tiltStrengthDeg: number; // Global 3D hover tilt strength across ALL Auras (0..25 deg)
  mercuryMaterialMode: MercuryMaterialMode; // Anodized material modifier vs legacy silver overlay
  bgMixerMode: BackgroundMixerMode; // Living Spectrum Light Field vs preserved Classic 6x7 B-Spline Mesh
  spectrumMixer: SpectrumMixerParams; // Calibrators for the Spectrum Aura Mixing engine
  updatedAt: number;
  globalTuning: PrototypeCardTuning;
  auras: Record<EssenceId, PerAuraGlobalConfig>;
}

export const GLOBAL_AURA_CONFIG_KEY = 'kurogane_global_aura_config_v1';
const GLOBAL_AURA_CONFIG_EVENT = 'kurogane-global-aura-config-updated';

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function createDefaultAuraTierSettings(
  id: EssenceId,
  tier: AuraTierKey
): AuraTierCustomSettings {
  const def = CONDENSED_ESSENCES[id];
  if (id === 'solaris') {
    const sDef = {
      1: { hex: '#ff9a3c', intensity: 1.0, spread: 0.65, speed: 0.75, centerClear: 0.7 },
      2: { hex: '#ff9533', intensity: 1.3, spread: 0.8, speed: 0.88, centerClear: 0.65 },
      3: { hex: '#ff902b', intensity: 1.6, spread: 0.92, speed: 1.0, centerClear: 0.62 },
      4: { hex: '#ff8d24', intensity: 1.85, spread: 1.0, speed: 1.0, centerClear: 0.6 },
      5: { hex: '#ff8f29', intensity: 2.0, spread: 1.05, speed: 1.0, centerClear: 0.6 },
    }[tier];
    return {
      hex: sDef.hex,
      colorTintStrength: 1.0,
      intensity: sDef.intensity,
      rimIntensity: sDef.intensity,
      spread: sDef.spread,
      speed: sDef.speed,
      centerClear: sDef.centerClear,
    };
  }
  if (id === 'singularity') {
    return {
      hex: normalizeHex(def.primaryHex, '#c084fc'),
      colorTintStrength: 0.0, // iconic monochrome Interstellar black hole by default
      intensity: 1.0,
      rimIntensity: 0.0,
      spread: 1.0,
      speed: 1.0,
      centerClear: 0.62,
      singularity: { ...DEFAULT_SINGULARITY_SHADER_PARAMS },
    };
  }
  if (id === 'mercury') {
    return {
      hex: '#e2e8f0',
      colorTintStrength: 0.0, // pure liquid platinum/chrome by default
      intensity: 1.0,
      rimIntensity: 0.0,
      spread: 1.0,
      speed: 1.0,
      centerClear: 0.62,
      mercury: { ...DEFAULT_MERCURY_SHADER_PARAMS },
      mercuryFont: createDefaultMercuryFontParams(tier),
    };
  }
  if (id === 'kotodama') {
    return {
      hex: '#7dd3fc',
      colorTintStrength: 0.0, // optically clear diamond crystal by default
      intensity: 1.0,
      rimIntensity: 0.0,
      spread: 1.0,
      speed: 1.0,
      centerClear: 0.62,
      aether: createDefaultAetherShaderParams(tier),
    };
  }
  if (id === 'sakura') {
    return {
      hex: normalizeHex(def.primaryHex, '#f472b6'),
      colorTintStrength: 0.0, // preserves signature pink & magenta cosmic nebula palette by default
      intensity: 1.0,
      rimIntensity: 0.0,
      spread: 1.0,
      speed: 1.0,
      centerClear: 0.62,
      sakura: createDefaultSakuraShaderParams(tier),
    };
  }
  if (id === 'aurora') {
    return {
      hex: normalizeHex(def.primaryHex, '#10b981'),
      colorTintStrength: 0.0, // preserves signature northern emerald/teal/cyan boreal palette by default
      intensity: 1.0,
      rimIntensity: 0.0,
      spread: 1.0,
      speed: 1.0,
      centerClear: 0.62,
      aurora: createDefaultAuroraShaderParams(tier),
    };
  }
  if (id === 'tsukiyomi') {
    return {
      hex: normalizeHex(def.primaryHex, '#818cf8'),
      colorTintStrength: 0.0, // preserves signature cool indigo, pale violet & silver moonlight palette by default
      intensity: 1.0,
      rimIntensity: 0.0,
      spread: 1.0,
      speed: 1.0,
      centerClear: 0.62,
      tsukiyomi: createDefaultTsukiyomiShaderParams(tier),
    };
  }
  return {
    hex: normalizeHex(def.primaryHex, '#b3bfff'),
    colorTintStrength: 0.0, // preserves original curated palette until user tints it
    intensity: 1.0,
    rimIntensity: 0.0, // opt-in VGPU Flare Rim for non-Solaris Auras
    spread: 1.0,
    speed: 1.0,
    centerClear: 0.62,
  };
}

export function createDefaultPerAuraConfig(id: EssenceId): PerAuraGlobalConfig {
  return {
    enabled: true,
    tiers: {
      1: createDefaultAuraTierSettings(id, 1),
      2: createDefaultAuraTierSettings(id, 2),
      3: createDefaultAuraTierSettings(id, 3),
      4: createDefaultAuraTierSettings(id, 4),
      5: createDefaultAuraTierSettings(id, 5),
    },
  };
}

export function createDefaultGlobalAuraConfig(): GlobalAuraConfig {
  const auras = {} as Record<EssenceId, PerAuraGlobalConfig>;
  for (const id of CONDENSED_ESSENCE_ORDER) {
    auras[id] = createDefaultPerAuraConfig(id);
  }
  return {
    version: 1,
    applyGlobally: true,
    tiltStrengthDeg: 10,
    mercuryMaterialMode: 'anodized',
    bgMixerMode: 'classic_mesh',
    spectrumMixer: { ...DEFAULT_SPECTRUM_MIXER_PARAMS },
    updatedAt: 0,
    globalTuning: { ...DEFAULT_PROTOTYPE_TUNING },
    auras,
  };
}

function sanitizeSingularity(
  raw: Partial<SingularityShaderParams> | undefined
): SingularityShaderParams {
  const d = DEFAULT_SINGULARITY_SHADER_PARAMS;
  return {
    density: clamp(raw?.density, 0.2, 2.5, d.density),
    turbulence: clamp(raw?.turbulence, 0, 2.0, d.turbulence),
    doppler: clamp(raw?.doppler, 0, 2.0, d.doppler),
    starBrightness: clamp(raw?.starBrightness, 0, 2.5, d.starBrightness),
    cameraRollDeg: clamp(raw?.cameraRollDeg, -45, 45, d.cameraRollDeg),
    cameraPitchDeg: clamp(raw?.cameraPitchDeg, 2, 35, d.cameraPitchDeg),
    cameraZoom: clamp(raw?.cameraZoom, 0.6, 1.5, d.cameraZoom),
  };
}

function sanitizeMercury(
  raw: Partial<MercuryShaderParams> | undefined
): MercuryShaderParams {
  const d = DEFAULT_MERCURY_SHADER_PARAMS;
  return {
    metalness: clamp(raw?.metalness, 0, 1, d.metalness),
    roughness: clamp(raw?.roughness, 0, 1, d.roughness),
    blurStrength: clamp(raw?.blurStrength, 0, 40, d.blurStrength),
    grayscale: clamp(raw?.grayscale, 0, 1, d.grayscale),
    warp: clamp(raw?.warp, 0, 2, d.warp),
    warpScale: clamp(raw?.warpScale, 0.2, 4, d.warpScale),
    shine: clamp(raw?.shine, 0, 3, d.shine),
    bevel: clamp(raw?.bevel, 0, 16, d.bevel),
    glare: clamp(raw?.glare, 0, 1, d.glare),
    radiusPx: clamp(raw?.radiusPx, 0, 48, d.radiusPx),
    antialiasing: clamp(raw?.antialiasing, 0.5, 4.0, d.antialiasing),
  };
}

function sanitizeMercuryFont(
  raw: Partial<MercuryFontParams> | undefined,
  tier: AuraTierKey
): MercuryFontParams {
  const d = createDefaultMercuryFontParams(tier);
  const fontEngine: MercuryFontEngine =
    raw?.fontEngine === 'reflective_card' ? 'reflective_card' : 'neon_metal';
  const reflectiveTheme: MercuryReflectiveTheme =
    raw?.reflectiveTheme === 'light' ? 'light' : 'dark';
  return {
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : d.enabled,
    fontEngine,
    reflectiveTheme,
    intensity: clamp(raw?.intensity, 0, 3.0, d.intensity),
    metalness: clamp(raw?.metalness, 0, 1.0, d.metalness),
    roughness: clamp(raw?.roughness, 0, 1.0, d.roughness),
    blurStrength: clamp(raw?.blurStrength, 0, 40, d.blurStrength),
    grayscale: clamp(raw?.grayscale, 0, 1.0, d.grayscale),
    warp: clamp(raw?.warp, 0, 2.0, d.warp),
    warpScale: clamp(raw?.warpScale, 0.2, 4.0, d.warpScale),
    bevel: clamp(raw?.bevel, 0, 16.0, d.bevel),
    shine: clamp(raw?.shine, 0, 3.0, d.shine),
    glare: clamp(raw?.glare, 0, 1.0, d.glare),
    antialiasing: clamp(raw?.antialiasing, 0.5, 4.0, d.antialiasing),
    speed: clamp(raw?.speed, 0, 3.0, d.speed),
    tintHex: normalizeHex(raw?.tintHex, d.tintHex),
    tintStrength: clamp(raw?.tintStrength, 0, 1.0, d.tintStrength),
    auraBlend: clamp(raw?.auraBlend, 0, 1.0, d.auraBlend),
    shadowDepth: clamp(raw?.shadowDepth, 0, 2.0, d.shadowDepth),
  };
}

function sanitizeAether(
  raw: Partial<AetherShaderParams> | undefined,
  tier: AuraTierKey
): AetherShaderParams {
  const d = createDefaultAetherShaderParams(tier);
  const styleMode: AetherStyleMode =
    raw?.styleMode === 'alchemy'
      ? 'alchemy'
      : raw?.styleMode === 'liquid_glass'
        ? 'liquid_glass'
        : 'classic';
  return {
    styleMode,
    sealScale: clamp(raw?.sealScale, 0.5, 1.5, d.sealScale ?? 1.0),
    thermalRange: clamp(raw?.thermalRange, 0.2, 1.35, d.thermalRange ?? 0.9),
    chromeSaturation: clamp(raw?.chromeSaturation, 0.15, 1.5, d.chromeSaturation ?? 1.0),
    bevelDepth: clamp(raw?.bevelDepth, 0.3, 1.8, d.bevelDepth ?? 1.0),
    rimGlint: clamp(raw?.rimGlint, 0.0, 1.8, d.rimGlint ?? 1.0),
    filmGrain: clamp(raw?.filmGrain, 0.0, 1.0, d.filmGrain ?? 0.22),
    facetDepth: clamp(raw?.facetDepth, 0.1, 1.0, d.facetDepth),
    refraction: clamp(raw?.refraction, 0.0, 1.0, d.refraction),
    dispersion: clamp(raw?.dispersion, 0.0, 1.5, d.dispersion),
    crystalClarity: clamp(raw?.crystalClarity, 0.1, 1.0, d.crystalClarity),
    edgeGleam: clamp(raw?.edgeGleam, 0.0, 2.0, d.edgeGleam),
    parallax: clamp(raw?.parallax, 0.0, 2.0, d.parallax),
  };
}

function sanitizeSakura(
  raw: Partial<SakuraShaderParams> | undefined,
  tier: AuraTierKey
): SakuraShaderParams {
  const d = createDefaultSakuraShaderParams(tier);
  const styleMode: SakuraStyleMode =
    raw?.styleMode === 'classic_refined'
      ? 'classic_refined'
      : raw?.styleMode === 'cosmic_nebula'
        ? 'cosmic_nebula'
        : 'classic';
  return {
    styleMode,
    nebulaDepth: clamp(raw?.nebulaDepth, 0.2, 1.6, d.nebulaDepth),
    mistDensity: clamp(raw?.mistDensity, 0.1, 1.5, d.mistDensity),
    petalDensity: clamp(raw?.petalDensity, 0.0, 1.6, d.petalDensity),
    trailLength: clamp(raw?.trailLength, 0.0, 1.8, d.trailLength),
    blossomBloom: clamp(raw?.blossomBloom, 0.0, 1.6, d.blossomBloom),
    starlightDust: clamp(raw?.starlightDust, 0.0, 1.6, d.starlightDust),
  };
}

function sanitizeAurora(
  raw: Partial<AuroraShaderParams> | undefined,
  tier: AuraTierKey
): AuroraShaderParams {
  const d = createDefaultAuroraShaderParams(tier);
  const styleMode: AuroraStyleMode =
    raw?.styleMode === 'classic_refined'
      ? 'classic_refined'
      : raw?.styleMode === 'borealis'
        ? 'borealis'
        : 'classic';
  return {
    styleMode,
    curtainDepth: clamp(raw?.curtainDepth, 0.2, 1.6, d.curtainDepth),
    rayFineStructure: clamp(raw?.rayFineStructure, 0.1, 1.6, d.rayFineStructure),
    ribbonFlow: clamp(raw?.ribbonFlow, 0.0, 1.8, d.ribbonFlow),
    spectralShift: clamp(raw?.spectralShift, 0.0, 1.6, d.spectralShift),
    zenithBloom: clamp(raw?.zenithBloom, 0.0, 1.6, d.zenithBloom),
    polarStars: clamp(raw?.polarStars, 0.0, 1.6, d.polarStars),
  };
}

function sanitizeTsukiyomi(
  raw: Partial<TsukiyomiShaderParams> | undefined,
  tier: AuraTierKey
): TsukiyomiShaderParams {
  const d = createDefaultTsukiyomiShaderParams(tier);
  // Lunar Illumination deprecated; preserve Tsukiyomi in its classic original design.
  const styleMode: TsukiyomiStyleMode = 'classic';
  return {
    styleMode,
    lunarPhase: clamp(raw?.lunarPhase, 0.04, 1.0, d.lunarPhase),
    surfaceDetail: clamp(raw?.surfaceDetail, 0.1, 1.6, d.surfaceDetail),
    haloIntensity: clamp(raw?.haloIntensity, 0.0, 1.6, d.haloIntensity),
    mistDensity: clamp(raw?.mistDensity, 0.0, 1.6, d.mistDensity),
    earthshine: clamp(raw?.earthshine, 0.0, 1.5, d.earthshine),
    waterShimmer: clamp(raw?.waterShimmer, 0.0, 1.6, d.waterShimmer),
  };
}

function sanitizeTier(
  id: EssenceId,
  tier: AuraTierKey,
  raw: Partial<AuraTierCustomSettings> | undefined
): AuraTierCustomSettings {
  const d = createDefaultAuraTierSettings(id, tier);
  const intensity = clamp(raw?.intensity, 0, 3.0, d.intensity);
  const base: AuraTierCustomSettings = {
    hex: normalizeHex(raw?.hex, d.hex),
    colorTintStrength:
      id === 'solaris' ? 1.0 : clamp(raw?.colorTintStrength, 0, 1.0, d.colorTintStrength),
    intensity,
    rimIntensity:
      id === 'solaris'
        ? intensity
        : id === 'singularity'
          ? 0
          : clamp(raw?.rimIntensity, 0, 3.0, d.rimIntensity),
    spread: clamp(raw?.spread, 0, 2.0, d.spread),
    speed: clamp(raw?.speed, 0, 3.0, d.speed),
    centerClear: clamp(raw?.centerClear, 0, 1.0, d.centerClear),
  };
  if (id === 'singularity') {
    base.singularity = sanitizeSingularity(raw?.singularity);
  }
  if (id === 'mercury') {
    base.mercury = sanitizeMercury(raw?.mercury);
    base.mercuryFont = sanitizeMercuryFont(raw?.mercuryFont, tier);
  }
  if (id === 'kotodama') {
    base.aether = sanitizeAether(raw?.aether, tier);
  }
  if (id === 'sakura') {
    base.sakura = sanitizeSakura(raw?.sakura, tier);
  }
  if (id === 'aurora') {
    base.aurora = sanitizeAurora(raw?.aurora, tier);
  }
  if (id === 'tsukiyomi') {
    base.tsukiyomi = sanitizeTsukiyomi(raw?.tsukiyomi, tier);
  }
  return base;
}

function sanitizeSpectrumMixer(
  raw: Partial<SpectrumMixerParams> | undefined
): SpectrumMixerParams {
  const d = DEFAULT_SPECTRUM_MIXER_PARAMS;
  return {
    sourceSize: clamp(raw?.sourceSize, 0.4, 1.8, d.sourceSize),
    motionSpeed: clamp(raw?.motionSpeed, 0.0, 2.5, d.motionSpeed),
    blendSoftness: clamp(raw?.blendSoftness, 0.0, 1.0, d.blendSoftness),
    colorSeparation: clamp(raw?.colorSeparation, 0.0, 1.0, d.colorSeparation),
    vibrancy: clamp(raw?.vibrancy, 0.3, 1.8, d.vibrancy),
    luminosity: clamp(raw?.luminosity, 0.4, 1.6, d.luminosity),
    pointerInteraction: clamp(raw?.pointerInteraction, 0.0, 1.5, d.pointerInteraction),
    colorVariation: clamp(raw?.colorVariation, 0.0, 1.0, d.colorVariation),
    edgePrism: clamp(raw?.edgePrism, 0.0, 1.5, d.edgePrism),
  };
}

function sanitizeTuning(raw: Partial<PrototypeCardTuning> | undefined): PrototypeCardTuning {
  const d = DEFAULT_PROTOTYPE_TUNING;
  return {
    vibrancy: clamp(raw?.vibrancy, 0.2, 1.6, d.vibrancy),
    blendSpread: clamp(raw?.blendSpread, 0, 1.0, d.blendSpread),
    neonGlow: clamp(raw?.neonGlow, 0, 1.8, d.neonGlow),
    metallicReflection: clamp(raw?.metallicReflection, 0, 1.8, d.metallicReflection),
    chromaticAberration: clamp(raw?.chromaticAberration, 0, 1.8, d.chromaticAberration),
    lensFlareIntensity: clamp(raw?.lensFlareIntensity, 0, 1.8, d.lensFlareIntensity),
    rainbowSpeed: clamp(raw?.rainbowSpeed, 0, 2.5, d.rainbowSpeed),
    voidContrast: clamp(raw?.voidContrast, 0, 1.0, d.voidContrast),
    foilAndMotes: clamp(raw?.foilAndMotes, 0, 1.5, d.foilAndMotes),
    contourOpacity: clamp(raw?.contourOpacity, 0, 1.0, d.contourOpacity),
    hollowStroke: clamp(raw?.hollowStroke, 0.8, 3.2, d.hollowStroke),
    breathSpeed: clamp(raw?.breathSpeed, 0, 2.5, d.breathSpeed),
    tilt3D: typeof raw?.tilt3D === 'boolean' ? raw.tilt3D : d.tilt3D,
    minimalCard: typeof raw?.minimalCard === 'boolean' ? raw.minimalCard : d.minimalCard,
    soundEnabled: typeof raw?.soundEnabled === 'boolean' ? raw.soundEnabled : d.soundEnabled,
  };
}

export function auraTierSettingsEqual(
  a: AuraTierCustomSettings,
  b: AuraTierCustomSettings
): boolean {
  const baseEq =
    normalizeHex(a.hex) === normalizeHex(b.hex) &&
    Math.abs(a.colorTintStrength - b.colorTintStrength) < 0.001 &&
    Math.abs(a.intensity - b.intensity) < 0.001 &&
    Math.abs(a.rimIntensity - b.rimIntensity) < 0.001 &&
    Math.abs(a.spread - b.spread) < 0.001 &&
    Math.abs(a.speed - b.speed) < 0.001 &&
    Math.abs(a.centerClear - b.centerClear) < 0.001;
  if (!baseEq) return false;
  if (a.singularity || b.singularity) {
    const sa = a.singularity ?? DEFAULT_SINGULARITY_SHADER_PARAMS;
    const sb = b.singularity ?? DEFAULT_SINGULARITY_SHADER_PARAMS;
    const singEq =
      Math.abs(sa.density - sb.density) < 0.001 &&
      Math.abs(sa.turbulence - sb.turbulence) < 0.001 &&
      Math.abs(sa.doppler - sb.doppler) < 0.001 &&
      Math.abs(sa.starBrightness - sb.starBrightness) < 0.001 &&
      Math.abs(sa.cameraRollDeg - sb.cameraRollDeg) < 0.01 &&
      Math.abs(sa.cameraPitchDeg - sb.cameraPitchDeg) < 0.01 &&
      Math.abs(sa.cameraZoom - sb.cameraZoom) < 0.001;
    if (!singEq) return false;
  }
  if (a.mercury || b.mercury) {
    const ma = a.mercury ?? DEFAULT_MERCURY_SHADER_PARAMS;
    const mb = b.mercury ?? DEFAULT_MERCURY_SHADER_PARAMS;
    const mercEq =
      Math.abs(ma.metalness - mb.metalness) < 0.001 &&
      Math.abs(ma.roughness - mb.roughness) < 0.001 &&
      Math.abs(ma.blurStrength - mb.blurStrength) < 0.01 &&
      Math.abs(ma.grayscale - mb.grayscale) < 0.001 &&
      Math.abs(ma.warp - mb.warp) < 0.001 &&
      Math.abs(ma.warpScale - mb.warpScale) < 0.001 &&
      Math.abs(ma.shine - mb.shine) < 0.001 &&
      Math.abs(ma.bevel - mb.bevel) < 0.01 &&
      Math.abs(ma.glare - mb.glare) < 0.001 &&
      Math.abs(ma.radiusPx - mb.radiusPx) < 0.1 &&
      Math.abs(ma.antialiasing - mb.antialiasing) < 0.01;
    if (!mercEq) return false;
  }
  if (a.mercuryFont || b.mercuryFont) {
    const fa = a.mercuryFont ?? DEFAULT_MERCURY_FONT_PARAMS;
    const fb = b.mercuryFont ?? DEFAULT_MERCURY_FONT_PARAMS;
    const fontEq =
      fa.enabled === fb.enabled &&
      (fa.fontEngine ?? 'neon_metal') === (fb.fontEngine ?? 'neon_metal') &&
      (fa.reflectiveTheme ?? 'dark') === (fb.reflectiveTheme ?? 'dark') &&
      Math.abs(fa.intensity - fb.intensity) < 0.001 &&
      Math.abs(fa.metalness - fb.metalness) < 0.001 &&
      Math.abs(fa.roughness - fb.roughness) < 0.001 &&
      Math.abs(fa.blurStrength - fb.blurStrength) < 0.01 &&
      Math.abs(fa.grayscale - fb.grayscale) < 0.001 &&
      Math.abs(fa.warp - fb.warp) < 0.001 &&
      Math.abs(fa.warpScale - fb.warpScale) < 0.001 &&
      Math.abs(fa.bevel - fb.bevel) < 0.01 &&
      Math.abs(fa.shine - fb.shine) < 0.001 &&
      Math.abs(fa.glare - fb.glare) < 0.001 &&
      Math.abs(fa.antialiasing - fb.antialiasing) < 0.01 &&
      Math.abs(fa.speed - fb.speed) < 0.001 &&
      normalizeHex(fa.tintHex) === normalizeHex(fb.tintHex) &&
      Math.abs(fa.tintStrength - fb.tintStrength) < 0.001 &&
      Math.abs(fa.auraBlend - fb.auraBlend) < 0.001 &&
      Math.abs(fa.shadowDepth - fb.shadowDepth) < 0.001;
    if (!fontEq) return false;
  }
  if (a.aether || b.aether) {
    const aa = a.aether ?? DEFAULT_AETHER_SHADER_PARAMS;
    const ab = b.aether ?? DEFAULT_AETHER_SHADER_PARAMS;
    const aetherEq =
      (aa.styleMode ?? 'classic') === (ab.styleMode ?? 'classic') &&
      Math.abs((aa.sealScale ?? 1.0) - (ab.sealScale ?? 1.0)) < 0.001 &&
      Math.abs((aa.thermalRange ?? 0.9) - (ab.thermalRange ?? 0.9)) < 0.001 &&
      Math.abs((aa.chromeSaturation ?? 1.0) - (ab.chromeSaturation ?? 1.0)) < 0.001 &&
      Math.abs((aa.bevelDepth ?? 1.0) - (ab.bevelDepth ?? 1.0)) < 0.001 &&
      Math.abs((aa.rimGlint ?? 1.0) - (ab.rimGlint ?? 1.0)) < 0.001 &&
      Math.abs((aa.filmGrain ?? 0.22) - (ab.filmGrain ?? 0.22)) < 0.001 &&
      Math.abs(aa.facetDepth - ab.facetDepth) < 0.001 &&
      Math.abs(aa.refraction - ab.refraction) < 0.001 &&
      Math.abs(aa.dispersion - ab.dispersion) < 0.001 &&
      Math.abs(aa.crystalClarity - ab.crystalClarity) < 0.001 &&
      Math.abs(aa.edgeGleam - ab.edgeGleam) < 0.001 &&
      Math.abs(aa.parallax - ab.parallax) < 0.001;
    if (!aetherEq) return false;
  }
  if (a.sakura || b.sakura) {
    const ka = a.sakura ?? DEFAULT_SAKURA_SHADER_PARAMS;
    const kb = b.sakura ?? DEFAULT_SAKURA_SHADER_PARAMS;
    const sakuraEq =
      (ka.styleMode ?? 'classic') === (kb.styleMode ?? 'classic') &&
      Math.abs(ka.nebulaDepth - kb.nebulaDepth) < 0.001 &&
      Math.abs(ka.mistDensity - kb.mistDensity) < 0.001 &&
      Math.abs(ka.petalDensity - kb.petalDensity) < 0.001 &&
      Math.abs(ka.trailLength - kb.trailLength) < 0.001 &&
      Math.abs(ka.blossomBloom - kb.blossomBloom) < 0.001 &&
      Math.abs(ka.starlightDust - kb.starlightDust) < 0.001;
    if (!sakuraEq) return false;
  }
  if (a.aurora || b.aurora) {
    const ua = a.aurora ?? DEFAULT_AURORA_SHADER_PARAMS;
    const ub = b.aurora ?? DEFAULT_AURORA_SHADER_PARAMS;
    const auroraEq =
      (ua.styleMode ?? 'classic') === (ub.styleMode ?? 'classic') &&
      Math.abs(ua.curtainDepth - ub.curtainDepth) < 0.001 &&
      Math.abs(ua.rayFineStructure - ub.rayFineStructure) < 0.001 &&
      Math.abs(ua.ribbonFlow - ub.ribbonFlow) < 0.001 &&
      Math.abs(ua.spectralShift - ub.spectralShift) < 0.001 &&
      Math.abs(ua.zenithBloom - ub.zenithBloom) < 0.001 &&
      Math.abs(ua.polarStars - ub.polarStars) < 0.001;
    if (!auroraEq) return false;
  }
  if (a.tsukiyomi || b.tsukiyomi) {
    const ta = a.tsukiyomi ?? DEFAULT_TSUKIYOMI_SHADER_PARAMS;
    const tb = b.tsukiyomi ?? DEFAULT_TSUKIYOMI_SHADER_PARAMS;
    const tsukiEq =
      (ta.styleMode ?? 'classic') === (tb.styleMode ?? 'classic') &&
      Math.abs(ta.lunarPhase - tb.lunarPhase) < 0.001 &&
      Math.abs(ta.surfaceDetail - tb.surfaceDetail) < 0.001 &&
      Math.abs(ta.haloIntensity - tb.haloIntensity) < 0.001 &&
      Math.abs(ta.mistDensity - tb.mistDensity) < 0.001 &&
      Math.abs(ta.earthshine - tb.earthshine) < 0.001 &&
      Math.abs(ta.waterShimmer - tb.waterShimmer) < 0.001;
    if (!tsukiEq) return false;
  }
  return true;
}

export function spectrumMixerEqual(a: SpectrumMixerParams, b: SpectrumMixerParams): boolean {
  return (
    Math.abs(a.sourceSize - b.sourceSize) < 0.001 &&
    Math.abs(a.motionSpeed - b.motionSpeed) < 0.001 &&
    Math.abs(a.blendSoftness - b.blendSoftness) < 0.001 &&
    Math.abs(a.colorSeparation - b.colorSeparation) < 0.001 &&
    Math.abs(a.vibrancy - b.vibrancy) < 0.001 &&
    Math.abs(a.luminosity - b.luminosity) < 0.001 &&
    Math.abs(a.pointerInteraction - b.pointerInteraction) < 0.001 &&
    Math.abs(a.colorVariation - b.colorVariation) < 0.001 &&
    Math.abs(a.edgePrism - b.edgePrism) < 0.001
  );
}

export function tuningEqual(a: PrototypeCardTuning, b: PrototypeCardTuning): boolean {
  return (
    Math.abs(a.vibrancy - b.vibrancy) < 0.001 &&
    Math.abs(a.blendSpread - b.blendSpread) < 0.001 &&
    Math.abs(a.neonGlow - b.neonGlow) < 0.001 &&
    Math.abs(a.metallicReflection - b.metallicReflection) < 0.001 &&
    Math.abs(a.chromaticAberration - b.chromaticAberration) < 0.001 &&
    Math.abs(a.lensFlareIntensity - b.lensFlareIntensity) < 0.001 &&
    Math.abs(a.rainbowSpeed - b.rainbowSpeed) < 0.001 &&
    Math.abs(a.voidContrast - b.voidContrast) < 0.001 &&
    Math.abs(a.foilAndMotes - b.foilAndMotes) < 0.001 &&
    Math.abs(a.contourOpacity - b.contourOpacity) < 0.001 &&
    Math.abs(a.hollowStroke - b.hollowStroke) < 0.001 &&
    Math.abs(a.breathSpeed - b.breathSpeed) < 0.001 &&
    a.tilt3D === b.tilt3D &&
    a.minimalCard === b.minimalCard &&
    a.soundEnabled === b.soundEnabled
  );
}

export function perAuraConfigEqual(a: PerAuraGlobalConfig, b: PerAuraGlobalConfig): boolean {
  if (a.enabled !== b.enabled) return false;
  return AURA_TIER_KEYS.every((k) => auraTierSettingsEqual(a.tiers[k], b.tiers[k]));
}

export function cloneTierSettings(t: AuraTierCustomSettings): AuraTierCustomSettings {
  return {
    ...t,
    ...(t.singularity ? { singularity: { ...t.singularity } } : {}),
    ...(t.mercury ? { mercury: { ...t.mercury } } : {}),
    ...(t.mercuryFont ? { mercuryFont: { ...t.mercuryFont } } : {}),
    ...(t.aether ? { aether: { ...t.aether } } : {}),
    ...(t.sakura ? { sakura: { ...t.sakura } } : {}),
    ...(t.aurora ? { aurora: { ...t.aurora } } : {}),
    ...(t.tsukiyomi ? { tsukiyomi: { ...t.tsukiyomi } } : {}),
  };
}

export function cloneGlobalAuraConfig(cfg: GlobalAuraConfig): GlobalAuraConfig {
  const auras = {} as Record<EssenceId, PerAuraGlobalConfig>;
  for (const id of CONDENSED_ESSENCE_ORDER) {
    const src = cfg.auras[id];
    auras[id] = {
      enabled: src.enabled,
      tiers: {
        1: cloneTierSettings(src.tiers[1]),
        2: cloneTierSettings(src.tiers[2]),
        3: cloneTierSettings(src.tiers[3]),
        4: cloneTierSettings(src.tiers[4]),
        5: cloneTierSettings(src.tiers[5]),
      },
    };
  }
  return {
    version: 1,
    applyGlobally: cfg.applyGlobally,
    tiltStrengthDeg: clamp(cfg.tiltStrengthDeg, 0, 25, 10),
    mercuryMaterialMode: sanitizeMercuryMode(cfg.mercuryMaterialMode),
    bgMixerMode: sanitizeBgMixerMode(cfg.bgMixerMode),
    spectrumMixer: sanitizeSpectrumMixer(cfg.spectrumMixer),
    updatedAt: cfg.updatedAt,
    globalTuning: { ...cfg.globalTuning },
    auras,
  };
}

export function loadGlobalAuraConfig(): GlobalAuraConfig {
  const fallback = createDefaultGlobalAuraConfig();
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(GLOBAL_AURA_CONFIG_KEY);
    if (!raw) {
      // Seamless migration from earlier standalone Solaris Flare Rim store
      const legacySolaris = loadSolarisFlareConfig();
      fallback.auras.solaris.enabled = legacySolaris.enabled;
      for (const k of AURA_TIER_KEYS) {
        const s = legacySolaris.tiers[k];
        fallback.auras.solaris.tiers[k] = {
          hex: normalizeHex(s.hex, '#ff8f29'),
          colorTintStrength: 1.0,
          intensity: s.intensity,
          rimIntensity: s.intensity,
          spread: s.spread,
          speed: s.speed,
          centerClear: s.centerClear,
        };
      }
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<GlobalAuraConfig> | null;
    if (!parsed || typeof parsed !== 'object') return fallback;
    const auras = {} as Record<EssenceId, PerAuraGlobalConfig>;
    for (const id of CONDENSED_ESSENCE_ORDER) {
      const pAura = parsed.auras?.[id];
      auras[id] = {
        enabled: typeof pAura?.enabled === 'boolean' ? pAura.enabled : true,
        tiers: {
          1: sanitizeTier(id, 1, pAura?.tiers?.[1]),
          2: sanitizeTier(id, 2, pAura?.tiers?.[2]),
          3: sanitizeTier(id, 3, pAura?.tiers?.[3]),
          4: sanitizeTier(id, 4, pAura?.tiers?.[4]),
          5: sanitizeTier(id, 5, pAura?.tiers?.[5]),
        },
      };
    }
    return {
      version: 1,
      applyGlobally: typeof parsed.applyGlobally === 'boolean' ? parsed.applyGlobally : true,
      tiltStrengthDeg: clamp(parsed.tiltStrengthDeg, 0, 25, 10),
      mercuryMaterialMode: sanitizeMercuryMode(parsed.mercuryMaterialMode),
      bgMixerMode: sanitizeBgMixerMode(parsed.bgMixerMode),
      spectrumMixer: sanitizeSpectrumMixer(parsed.spectrumMixer),
      updatedAt:
        typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
          ? parsed.updatedAt
          : 0,
      globalTuning: sanitizeTuning(parsed.globalTuning),
      auras,
    };
  } catch {
    return fallback;
  }
}

export function saveGlobalAuraConfig(next: GlobalAuraConfig): GlobalAuraConfig {
  const cleanAuras = {} as Record<EssenceId, PerAuraGlobalConfig>;
  for (const id of CONDENSED_ESSENCE_ORDER) {
    const src = next.auras[id];
    cleanAuras[id] = {
      enabled: Boolean(src?.enabled ?? true),
      tiers: {
        1: sanitizeTier(id, 1, src?.tiers?.[1]),
        2: sanitizeTier(id, 2, src?.tiers?.[2]),
        3: sanitizeTier(id, 3, src?.tiers?.[3]),
        4: sanitizeTier(id, 4, src?.tiers?.[4]),
        5: sanitizeTier(id, 5, src?.tiers?.[5]),
      },
    };
  }
  const clean: GlobalAuraConfig = {
    version: 1,
    applyGlobally: Boolean(next.applyGlobally),
    tiltStrengthDeg: clamp(next.tiltStrengthDeg, 0, 25, 10),
    mercuryMaterialMode: sanitizeMercuryMode(next.mercuryMaterialMode),
    bgMixerMode: sanitizeBgMixerMode(next.bgMixerMode),
    spectrumMixer: sanitizeSpectrumMixer(next.spectrumMixer),
    updatedAt: Date.now(),
    globalTuning: sanitizeTuning(next.globalTuning),
    auras: cleanAuras,
  };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(GLOBAL_AURA_CONFIG_KEY, JSON.stringify(clean));
    }
  } catch {
    // ignore quota errors
  }
  // Keep legacy Solaris Flare Rim store in sync for full compatibility
  saveSolarisFlareConfig({
    version: 1,
    enabled: clean.applyGlobally && clean.auras.solaris.enabled,
    updatedAt: clean.updatedAt,
    tiers: {
      1: {
        hex: clean.auras.solaris.tiers[1].hex,
        intensity: clean.auras.solaris.tiers[1].intensity,
        spread: clean.auras.solaris.tiers[1].spread,
        speed: clean.auras.solaris.tiers[1].speed,
        centerClear: clean.auras.solaris.tiers[1].centerClear,
      },
      2: {
        hex: clean.auras.solaris.tiers[2].hex,
        intensity: clean.auras.solaris.tiers[2].intensity,
        spread: clean.auras.solaris.tiers[2].spread,
        speed: clean.auras.solaris.tiers[2].speed,
        centerClear: clean.auras.solaris.tiers[2].centerClear,
      },
      3: {
        hex: clean.auras.solaris.tiers[3].hex,
        intensity: clean.auras.solaris.tiers[3].intensity,
        spread: clean.auras.solaris.tiers[3].spread,
        speed: clean.auras.solaris.tiers[3].speed,
        centerClear: clean.auras.solaris.tiers[3].centerClear,
      },
      4: {
        hex: clean.auras.solaris.tiers[4].hex,
        intensity: clean.auras.solaris.tiers[4].intensity,
        spread: clean.auras.solaris.tiers[4].spread,
        speed: clean.auras.solaris.tiers[4].speed,
        centerClear: clean.auras.solaris.tiers[4].centerClear,
      },
      5: {
        hex: clean.auras.solaris.tiers[5].hex,
        intensity: clean.auras.solaris.tiers[5].intensity,
        spread: clean.auras.solaris.tiers[5].spread,
        speed: clean.auras.solaris.tiers[5].speed,
        centerClear: clean.auras.solaris.tiers[5].centerClear,
      },
    },
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<GlobalAuraConfig>(GLOBAL_AURA_CONFIG_EVENT, { detail: clean })
    );
  }
  return clean;
}

export interface AuraSaveGlobalOverrides {
  mercuryMaterialMode?: MercuryMaterialMode;
  tiltStrengthDeg?: number;
  tilt3D?: boolean;
}

export function saveSingleAuraTier(
  id: EssenceId,
  tier: AuraTierKey,
  settings: AuraTierCustomSettings,
  enabled?: boolean,
  globalOverrides?: AuraSaveGlobalOverrides
): GlobalAuraConfig {
  const cur = loadGlobalAuraConfig();
  return saveGlobalAuraConfig({
    ...cur,
    ...(globalOverrides?.mercuryMaterialMode
      ? { mercuryMaterialMode: sanitizeMercuryMode(globalOverrides.mercuryMaterialMode) }
      : {}),
    ...(typeof globalOverrides?.tiltStrengthDeg === 'number'
      ? { tiltStrengthDeg: clamp(globalOverrides.tiltStrengthDeg, 0, 25, cur.tiltStrengthDeg) }
      : {}),
    ...(typeof globalOverrides?.tilt3D === 'boolean'
      ? { globalTuning: { ...cur.globalTuning, tilt3D: globalOverrides.tilt3D } }
      : {}),
    auras: {
      ...cur.auras,
      [id]: {
        enabled: typeof enabled === 'boolean' ? enabled : cur.auras[id].enabled,
        tiers: {
          ...cur.auras[id].tiers,
          [tier]: sanitizeTier(id, tier, settings),
        },
      },
    },
  });
}

export function saveSingleAuraAllTiers(
  id: EssenceId,
  auraCfg: PerAuraGlobalConfig,
  globalOverrides?: AuraSaveGlobalOverrides
): GlobalAuraConfig {
  const cur = loadGlobalAuraConfig();
  return saveGlobalAuraConfig({
    ...cur,
    ...(globalOverrides?.mercuryMaterialMode
      ? { mercuryMaterialMode: sanitizeMercuryMode(globalOverrides.mercuryMaterialMode) }
      : {}),
    ...(typeof globalOverrides?.tiltStrengthDeg === 'number'
      ? { tiltStrengthDeg: clamp(globalOverrides.tiltStrengthDeg, 0, 25, cur.tiltStrengthDeg) }
      : {}),
    ...(typeof globalOverrides?.tilt3D === 'boolean'
      ? { globalTuning: { ...cur.globalTuning, tilt3D: globalOverrides.tilt3D } }
      : {}),
    auras: {
      ...cur.auras,
      [id]: {
        enabled: auraCfg.enabled,
        tiers: {
          1: sanitizeTier(id, 1, auraCfg.tiers[1]),
          2: sanitizeTier(id, 2, auraCfg.tiers[2]),
          3: sanitizeTier(id, 3, auraCfg.tiers[3]),
          4: sanitizeTier(id, 4, auraCfg.tiers[4]),
          5: sanitizeTier(id, 5, auraCfg.tiers[5]),
        },
      },
    },
  });
}

export function copyAuraTierToAllTiers(
  id: EssenceId,
  source: AuraTierCustomSettings,
  enabled?: boolean,
  globalOverrides?: AuraSaveGlobalOverrides
): GlobalAuraConfig {
  const cur = loadGlobalAuraConfig();
  const s = sanitizeTier(id, 5, source);
  return saveGlobalAuraConfig({
    ...cur,
    ...(globalOverrides?.mercuryMaterialMode
      ? { mercuryMaterialMode: sanitizeMercuryMode(globalOverrides.mercuryMaterialMode) }
      : {}),
    ...(typeof globalOverrides?.tiltStrengthDeg === 'number'
      ? { tiltStrengthDeg: clamp(globalOverrides.tiltStrengthDeg, 0, 25, cur.tiltStrengthDeg) }
      : {}),
    ...(typeof globalOverrides?.tilt3D === 'boolean'
      ? { globalTuning: { ...cur.globalTuning, tilt3D: globalOverrides.tilt3D } }
      : {}),
    auras: {
      ...cur.auras,
      [id]: {
        enabled: typeof enabled === 'boolean' ? enabled : cur.auras[id].enabled,
        tiers: {
          1: cloneTierSettings(s),
          2: cloneTierSettings(s),
          3: cloneTierSettings(s),
          4: cloneTierSettings(s),
          5: cloneTierSettings(s),
        },
      },
    },
  });
}

export function resetSingleAuraTier(id: EssenceId, tier: AuraTierKey): GlobalAuraConfig {
  return saveSingleAuraTier(id, tier, createDefaultAuraTierSettings(id, tier));
}

export function resetSingleAura(id: EssenceId): GlobalAuraConfig {
  return saveSingleAuraAllTiers(id, createDefaultPerAuraConfig(id));
}

export function saveGlobalMixerTuning(tuning: PrototypeCardTuning): GlobalAuraConfig {
  const cur = loadGlobalAuraConfig();
  return saveGlobalAuraConfig({
    ...cur,
    globalTuning: sanitizeTuning(tuning),
  });
}

export function resetGlobalMixerTuning(): GlobalAuraConfig {
  const cur = loadGlobalAuraConfig();
  return saveGlobalAuraConfig({
    ...cur,
    bgMixerMode: 'spectrum',
    spectrumMixer: { ...DEFAULT_SPECTRUM_MIXER_PARAMS },
    globalTuning: { ...DEFAULT_PROTOTYPE_TUNING },
  });
}

export function saveBackgroundMixerSettings(
  bgMixerMode: BackgroundMixerMode,
  spectrumMixer: SpectrumMixerParams
): GlobalAuraConfig {
  const cur = loadGlobalAuraConfig();
  return saveGlobalAuraConfig({
    ...cur,
    bgMixerMode: sanitizeBgMixerMode(bgMixerMode),
    spectrumMixer: sanitizeSpectrumMixer(spectrumMixer),
  });
}

export function saveGlobalTiltStrength(tiltStrengthDeg: number): GlobalAuraConfig {
  const cur = loadGlobalAuraConfig();
  return saveGlobalAuraConfig({
    ...cur,
    tiltStrengthDeg: clamp(tiltStrengthDeg, 0, 25, 10),
  });
}

export function saveMercuryMaterialMode(mercuryMaterialMode: MercuryMaterialMode): GlobalAuraConfig {
  const cur = loadGlobalAuraConfig();
  return saveGlobalAuraConfig({
    ...cur,
    mercuryMaterialMode: sanitizeMercuryMode(mercuryMaterialMode),
  });
}

export function setGlobalAuraApplyEnabled(applyGlobally: boolean): GlobalAuraConfig {
  const cur = loadGlobalAuraConfig();
  return saveGlobalAuraConfig({
    ...cur,
    applyGlobally,
  });
}

export function resetEntireGlobalAuraConfig(): GlobalAuraConfig {
  const cur = loadGlobalAuraConfig();
  const def = createDefaultGlobalAuraConfig();
  return saveGlobalAuraConfig({
    ...def,
    applyGlobally: cur.applyGlobally,
  });
}

/** Resolves normalized RGB [0..1] for any Aura tier's saved custom color. */
export function resolveAuraTierRgb(settings: AuraTierCustomSettings): readonly [number, number, number] {
  return hexToNormalizedRgb(settings.hex);
}

/** Builds a color-tint override map for buildPerTierStudioGrid(). */
export function buildAuraMeshTintOverrides(
  cfg: GlobalAuraConfig,
  tiers: Partial<Record<EssenceId, number>>
): Partial<Record<EssenceId, { rgb: [number, number, number]; strength: number }>> {
  const out: Partial<Record<EssenceId, { rgb: [number, number, number]; strength: number }>> = {};
  if (!cfg.applyGlobally) return out;
  for (const id of CONDENSED_ESSENCE_ORDER) {
    if (id === 'solaris') continue;
    const rawTier = tiers[id] ?? 0;
    if (rawTier <= 0) continue;
    const aCfg = cfg.auras[id];
    if (!aCfg?.enabled) continue;
    const key = Math.min(5, Math.max(1, Math.round(rawTier))) as AuraTierKey;
    const tCfg = aCfg.tiers[key];
    if (tCfg.colorTintStrength > 0.01) {
      const [r, g, b] = hexToNormalizedRgb(tCfg.hex);
      out[id] = {
        rgb: [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)],
        strength: tCfg.colorTintStrength,
      };
    }
  }
  return out;
}

export function useGlobalAuraConfig(): GlobalAuraConfig {
  const [config, setConfig] = useState<GlobalAuraConfig>(() => loadGlobalAuraConfig());

  useEffect(() => {
    const onCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<GlobalAuraConfig>).detail;
      setConfig(detail ?? loadGlobalAuraConfig());
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === GLOBAL_AURA_CONFIG_KEY || ev.key === null) {
        setConfig(loadGlobalAuraConfig());
      }
    };
    window.addEventListener(GLOBAL_AURA_CONFIG_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(GLOBAL_AURA_CONFIG_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return config;
}
