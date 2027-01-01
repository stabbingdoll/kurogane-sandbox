// =============================================================================
// AURORA BOREALIS — PURE MATH & T1–T5 NATURAL PHENOMENON EVOLUTION ENGINE
// Layered volumetric curtains of luminous northern light with folded 3D depth,
// fine vertical geomagnetic striations, delicate emerald->teal->cyan->violet
// spectral transitions, and weightless drifting light ribbons.
// Strictly pure TypeScript (zero DOM/WebGL) for fast deterministic unit tests.
// =============================================================================

import type { AuraTierKey } from './globalAuraConfigStore';

export type RgbNorm = readonly [number, number, number];

export interface AuroraTierEvolutionProfile {
  tier: AuraTierKey;
  stageName: string;
  /** Number of layered 3D-folded boreal light curtains [1..5]. */
  curtainLayers: number;
  /** Vertical curtain reach & atmospheric expanse [0.34..1.0]. */
  curtainSpan: number;
  /** Fine vertical geomagnetic field-line striation crispness [0.22..1.0]. */
  rayDetail: number;
  /** Organic wave folding & 3D limb-brightening complexity [0.30..1.0]. */
  foldComplexity: number;
  /** High-altitude spectral shift into arctic cyan & whisper violet crown [0.08..1.0]. */
  spectralShift: number;
  /** Number of weightless flowing gossamer light-ribbon streams [1..5]. */
  streamCount: number;
  /** Polar night sky starfield & zenith sparkle richness [0.28..1.0]. */
  polarStarlight: number;
  /** Unlocks T5 subtle magnetic zenith shimmer & upper-corona resonance. */
  hasZenithCorona: boolean;
  /** Depth parallax separation under 3D card tilt [0.45..1.20]. */
  parallaxDepth: number;
  /** Fluid momentum tempo multiplier. */
  tempoScale: number;
}

export interface AuroraPalette {
  /** Deep arctic midnight pine-obsidian night sky */
  skyVoidRgb: RgbNorm;
  /** Rich boreal emerald lower curtain base (#10b981) */
  emeraldRgb: RgbNorm;
  /** Radiant northern jade-teal mid curtain (#2dd4bf) */
  tealRgb: RgbNorm;
  /** Crisp arctic cyan spectral transition (#38bdf8) */
  cyanRgb: RgbNorm;
  /** Luminous mint-ice lower ionization edge (#a7f3d0) */
  mintEdgeRgb: RgbNorm;
  /** Delicate high-altitude nitrogen-oxygen violet crown (#8b5cf6) */
  violetCrownRgb: RgbNorm;
}

export interface AuroraCurtainRibbonPoint {
  /** Normalized card X [0..1] */
  x: number;
  /** Normalized card Y [0..1] (lower luminous ridge of the folded curtain) */
  y: number;
  /** Normalized upward height of vertical geomagnetic rays from this point */
  rayHeight: number;
  /** Local limb-brightened intensity [0..1] (brighter where curtain folds tangentially) */
  luminance: number;
  /** Spectral blend [0 = pure emerald-mint, 1 = arctic cyan-teal] */
  spectralMix: number;
  /** Edge taper [0..1] so ribbons dissolve seamlessly near boundaries */
  taper: number;
}

export interface AuroraFlowStreamPoint {
  x: number;
  y: number;
  widthFactor: number;
  spectralPhase: number;
}

// =============================================================================
// 1. MEANINGFUL T1–T5 NATURAL PHENOMENON PROFILES
// =============================================================================

const AURORA_TIER_PROFILES: Record<AuraTierKey, AuroraTierEvolutionProfile> = {
  1: {
    tier: 1,
    stageName: 'Polar Whisper',
    curtainLayers: 1,
    curtainSpan: 0.36,
    rayDetail: 0.26,
    foldComplexity: 0.32,
    spectralShift: 0.12,
    streamCount: 1,
    polarStarlight: 0.30,
    hasZenithCorona: false,
    parallaxDepth: 0.48,
    tempoScale: 0.72,
  },
  2: {
    tier: 2,
    stageName: 'Drifting Veil',
    curtainLayers: 2,
    curtainSpan: 0.54,
    rayDetail: 0.46,
    foldComplexity: 0.50,
    spectralShift: 0.30,
    streamCount: 2,
    polarStarlight: 0.48,
    hasZenithCorona: false,
    parallaxDepth: 0.66,
    tempoScale: 0.84,
  },
  3: {
    tier: 3,
    stageName: 'Boreal Currents',
    curtainLayers: 3,
    curtainSpan: 0.72,
    rayDetail: 0.68,
    foldComplexity: 0.68,
    spectralShift: 0.54,
    streamCount: 3,
    polarStarlight: 0.68,
    hasZenithCorona: false,
    parallaxDepth: 0.86,
    tempoScale: 0.94,
  },
  4: {
    tier: 4,
    stageName: 'Geomagnetic Symphony',
    curtainLayers: 4,
    curtainSpan: 0.88,
    rayDetail: 0.86,
    foldComplexity: 0.86,
    spectralShift: 0.78,
    streamCount: 4,
    polarStarlight: 0.85,
    hasZenithCorona: false,
    parallaxDepth: 1.04,
    tempoScale: 1.04,
  },
  5: {
    tier: 5,
    stageName: 'Borealis Sovereign',
    curtainLayers: 5,
    curtainSpan: 1.0,
    rayDetail: 1.0,
    foldComplexity: 1.0,
    spectralShift: 1.0,
    streamCount: 5,
    polarStarlight: 1.0,
    hasZenithCorona: true,
    parallaxDepth: 1.20,
    tempoScale: 1.12,
  },
};

export function getAuroraTierEvolutionProfile(tier: AuraTierKey): AuroraTierEvolutionProfile {
  return AURORA_TIER_PROFILES[tier];
}

// =============================================================================
// 2. SIGNATURE NORTHERN EMERALD / TEAL / CYAN-VIOLET PALETTE + TINT BLENDING
// =============================================================================

const BASE_AURORA_PALETTE: AuroraPalette = {
  skyVoidRgb: [0.008, 0.048, 0.052],       // #020c0d deep arctic midnight pine-slate
  emeraldRgb: [0.063, 0.725, 0.506],       // #10b981 signature boreal emerald
  tealRgb: [0.176, 0.831, 0.749],          // #2dd4bf radiant northern jade-teal
  cyanRgb: [0.220, 0.741, 0.973],          // #38bdf8 crisp arctic sky cyan
  mintEdgeRgb: [0.655, 0.953, 0.816],      // #a7f3d0 luminous ionization edge mint
  violetCrownRgb: [0.545, 0.361, 0.965],   // #8b5cf6 delicate upper-atmosphere violet
};

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function tintColorPreserveLum(base: RgbNorm, tint: RgbNorm, strength: number): RgbNorm {
  const k = clamp01(strength);
  if (k <= 0.001) return base;
  const lum = 0.299 * base[0] + 0.587 * base[1] + 0.114 * base[2];
  const tMax = Math.max(0.08, tint[0], tint[1], tint[2]);
  const tr = clamp01((tint[0] / tMax) * lum * 1.15 + lum * lum * 0.16);
  const tg = clamp01((tint[1] / tMax) * lum * 1.15 + lum * lum * 0.16);
  const tb = clamp01((tint[2] / tMax) * lum * 1.15 + lum * lum * 0.16);
  return [lerp(base[0], tr, k), lerp(base[1], tg, k), lerp(base[2], tb, k)];
}

/**
 * Resolves Aurora's boreal spectrum, preserving its iconic emerald-teal-cyan-violet
 * identity at `tintStrength = 0` and smoothly harmonizing with Color Wheel tints when raised.
 */
export function resolveAuroraPalette(
  tintRgb: RgbNorm = [0.063, 0.725, 0.506],
  tintStrength = 0
): AuroraPalette {
  const k = clamp01(tintStrength);
  if (k <= 0.001) return BASE_AURORA_PALETTE;
  return {
    skyVoidRgb: tintColorPreserveLum(BASE_AURORA_PALETTE.skyVoidRgb, tintRgb, k * 0.5),
    emeraldRgb: tintColorPreserveLum(BASE_AURORA_PALETTE.emeraldRgb, tintRgb, k * 0.94),
    tealRgb: tintColorPreserveLum(BASE_AURORA_PALETTE.tealRgb, tintRgb, k * 0.88),
    cyanRgb: tintColorPreserveLum(BASE_AURORA_PALETTE.cyanRgb, tintRgb, k * 0.65),
    mintEdgeRgb: tintColorPreserveLum(BASE_AURORA_PALETTE.mintEdgeRgb, tintRgb, k * 0.45),
    violetCrownRgb: tintColorPreserveLum(BASE_AURORA_PALETTE.violetCrownRgb, tintRgb, k * 0.45),
  };
}

// =============================================================================
// 3. ORGANIC 3D-FOLDED CURTAIN RIBBONS & WEIGHTLESS FLOWING LIGHT STREAMS
// =============================================================================

/**
 * Samples one undulating, perspective-folded Aurora Borealis curtain ridge across the card.
 * Uses incommensurate harmonic frequencies so intensity and folding feel natural and never repetitive.
 */
export function sampleAuroraCurtainRibbon(
  layerIdx: number,
  layerCount: number,
  tSec: number,
  foldComplexity: number,
  pointerX = 0,
  pointerY = 0,
  segments = 36
): AuroraCurtainRibbonPoint[] {
  const count = Math.max(1, layerCount);
  const depthFrac = count === 1 ? 0.5 : layerIdx / (count - 1); // 0 = far high curtain, 1 = near sweeping curtain
  const safeSegs = Math.max(8, Math.min(72, Math.round(segments)));
  const pts: AuroraCurtainRibbonPoint[] = [];

  // Distinct irrational-ratio phase speeds so curtains drift past one another fluidly
  const speed = 0.24 + depthFrac * 0.14;
  const pA = tSec * speed + layerIdx * 2.17;
  const pB = tSec * (speed * 0.618) - layerIdx * 1.43;
  const pC = tSec * (speed * 1.414) + layerIdx * 3.09;

  // Vertical altitude band: far curtains hang higher, nearer curtains swoop gracefully lower
  const baseY = 0.24 + depthFrac * 0.52;
  const tiltSlope = (layerIdx % 2 === 0 ? -1 : 1) * (0.14 + depthFrac * 0.08);
  const parallaxShiftX = pointerX * (0.018 + depthFrac * 0.042);
  const parallaxShiftY = pointerY * (0.015 + depthFrac * 0.036);

  for (let i = 0; i <= safeSegs; i++) {
    const u = i / safeSegs;
    const centeredU = u - 0.5;

    // Perspective S-fold displacement along both Y and subtle X compression (simulates 3D sheet turning)
    const foldAmp = 0.065 + 0.055 * clamp01(foldComplexity);
    const wave1 = Math.sin(u * Math.PI * 2.35 + pA) * foldAmp;
    const wave2 = Math.cos(u * Math.PI * 4.15 - pB) * foldAmp * 0.44;
    const wave3 = Math.sin(u * Math.PI * 6.8 + pC) * foldAmp * 0.18 * clamp01(foldComplexity);

    // Subtle horizontal fold bunching where the 3D curtain curves toward the viewer
    const xFold = Math.sin(u * Math.PI * 3.2 + pB) * 0.045 * clamp01(foldComplexity);
    const x = -0.06 + u * 1.12 + xFold + parallaxShiftX;
    const y = baseY + centeredU * tiltSlope + wave1 + wave2 + wave3 + parallaxShiftY;

    // Approximate local fold tangent derivative for realistic optical limb-brightening
    const slope =
      Math.cos(u * Math.PI * 2.35 + pA) * 2.35 +
      -Math.sin(u * Math.PI * 4.15 - pB) * 4.15 * 0.44;
    const limbBoost = 0.48 + 0.52 * clamp01(Math.abs(slope) * 0.34);

    // Organic travelling geomagnetic shimmer wave along the curtain
    const shimmer =
      0.55 +
      0.28 * Math.sin(u * 13.5 - tSec * (0.95 + depthFrac * 0.45) + layerIdx * 1.7) +
      0.17 * Math.cos(u * 23.0 + tSec * 0.62 - layerIdx * 2.9);

    const taper = Math.pow(Math.max(0, Math.sin(u * Math.PI)), 0.55);
    const luminance = clamp01(limbBoost * shimmer * (0.58 + 0.42 * depthFrac));

    // Vertical geomagnetic ray height varies organically along the ribbon
    const rayHeight =
      (0.20 + 0.18 * depthFrac) *
      (0.68 + 0.32 * Math.sin(u * 9.2 + pC) * 0.5 + 0.25 * limbBoost);

    const spectralMix = clamp01(
      0.25 + 0.55 * (0.5 + 0.5 * Math.sin(u * 4.8 + pB * 1.3 + depthFrac * 1.9))
    );

    pts.push({
      x,
      y,
      rayHeight,
      luminance,
      spectralMix,
      taper,
    });
  }

  return pts;
}

/**
 * Samples a delicate, weightless gossamer light-ribbon stream drifting gracefully
 * across the aurora sky (communicating automaticity & effortless momentum).
 */
export function sampleAuroraFlowStream(
  streamIdx: number,
  streamCount: number,
  tSec: number,
  pointerX = 0,
  pointerY = 0,
  segments = 24
): AuroraFlowStreamPoint[] {
  const count = Math.max(1, streamCount);
  const safeSegs = Math.max(6, Math.min(48, Math.round(segments)));
  const lane = (streamIdx + 0.5) / count;
  const dir = streamIdx % 2 === 0 ? 1 : -1;
  const phase = tSec * (0.34 + (streamIdx % 3) * 0.09) + streamIdx * 2.1;

  const pts: AuroraFlowStreamPoint[] = [];
  for (let i = 0; i <= safeSegs; i++) {
    const u = i / safeSegs;
    const baseX = dir > 0 ? -0.08 + u * 1.16 : 1.08 - u * 1.16;
    const baseY = 0.16 + lane * 0.66 - (u - 0.5) * 0.26 * dir;
    const ribbonWave =
      Math.sin(u * Math.PI * 2.4 + phase) * 0.085 +
      Math.cos(u * Math.PI * 4.2 - phase * 0.72 + streamIdx) * 0.032;

    const x = baseX + Math.sin(u * Math.PI * 2.0 + phase * 0.6) * 0.028 + pointerX * 0.04;
    const y = baseY + ribbonWave + pointerY * 0.032;
    const taper = Math.pow(Math.max(0, Math.sin(u * Math.PI)), 0.72);
    const spectralPhase = clamp01(0.5 + 0.5 * Math.sin(u * Math.PI * 1.8 + phase * 0.5 + streamIdx));

    pts.push({
      x,
      y,
      widthFactor: taper,
      spectralPhase,
    });
  }
  return pts;
}
