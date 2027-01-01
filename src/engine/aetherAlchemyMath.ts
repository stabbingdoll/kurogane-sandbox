// =============================================================================
// AETHER ALCHEMY — PURE MATH & T1–T5 EVOLUTION ENGINE
// Inspired by thermochromic morphing superellipse SDFs (OrbLoader) and exact
// 2D Euclidean Distance Transform oil-slick liquid-chrome typography (SlickType).
// Strictly pure TypeScript with zero DOM/WebGL dependencies for fast unit tests.
// =============================================================================

import type { AuraTierKey } from './globalAuraConfigStore';

export type RgbTriple = readonly [number, number, number];

export interface AetherTierEvolutionProfile {
  tier: AuraTierKey;
  stageName: string;
  /** Number of keyframes active in the cyclic morph (1 = static star, 2 = star/diamond, 4 = +circle/squircle, 6 = +clover/organic). */
  morphStageCount: number;
  /** Base normalized seal radius relative to card half-width. */
  sealRadius: number;
  /** Peak thermal conduction window [0..1] (0.20 = quenched cobalt-indigo, 1.0 = full incandescent white-core). */
  thermalHeatCeiling: number;
  /** Ambient thermal corona glow strength. */
  coronaStrength: number;
  /** Whether the T4+ counter-rotating astral hairline resonance ring is unlocked. */
  hasAstralRing: boolean;
  /** Whether the T5 sovereign outer halo & twin cardinal diamond sparks are unlocked. */
  hasSovereignHalo: boolean;
  /** Kanji oil-slick iridescent saturation multiplier. */
  chromeSaturation: number;
  /** Kanji 3D EDT bevel height multiplier. */
  kanjiBevelScale: number;
  /** Kanji razor-thin traveling specular rim glint intensity. */
  rimGlintStrength: number;
  /** Kanji outer stroke bloom intensity. */
  kanjiBloomStrength: number;
  /** Relative animation tempo multiplier for tier dignity. */
  tempoScale: number;
}

export interface AetherSealShapeState {
  /** Superellipse exponent n: <1 pinched 4-point star, 1 diamond, 2 circle, >2 squircle. */
  n: number;
  /** Radians rotation around Z. */
  rot: number;
  /** 4-fold clover indentation depth [0..0.3]. */
  clover: number;
  /** Organic harmonic contour ripple amplitude [0..0.1]. */
  ripple: number;
  /** Radius multiplier for breathing / visual weight preservation across morphs. */
  scale: number;
  /** Current normalized thermal front phase [0..1]. */
  heatFront: number;
  /** Current normalized shape cycle [0..1]. */
  cyclePhase: number;
}

// =============================================================================
// 1. MEANINGFUL T1–T5 MATERIAL EVOLUTION PROFILES
// =============================================================================

const TIER_EVOLUTION_PROFILES: Record<AuraTierKey, AetherTierEvolutionProfile> = {
  1: {
    tier: 1,
    stageName: 'Quenched Relic',
    morphStageCount: 1, // Static 4-point astral star
    sealRadius: 0.34,
    thermalHeatCeiling: 0.24, // Cool sapphire-indigo & glacial lavender only
    coronaStrength: 0.34,
    hasAstralRing: false,
    hasSovereignHalo: false,
    chromeSaturation: 0.38, // Restrained gunmetal-cobalt chrome kanji
    kanjiBevelScale: 0.62,
    rimGlintStrength: 0.28,
    kanjiBloomStrength: 0.16,
    tempoScale: 0.55,
  },
  2: {
    tier: 2,
    stageName: 'Tempered Bismuth',
    morphStageCount: 2, // Star <-> Diamond gentle transition
    sealRadius: 0.40,
    thermalHeatCeiling: 0.46, // Indigo -> deep crimson & rose-amber conduction
    coronaStrength: 0.52,
    hasAstralRing: false,
    hasSovereignHalo: false,
    chromeSaturation: 0.66, // Flowing cobalt-bronze oil-slick bands
    kanjiBevelScale: 0.78,
    rimGlintStrength: 0.52,
    kanjiBloomStrength: 0.34,
    tempoScale: 0.74,
  },
  3: {
    tier: 3,
    stageName: 'Living Superellipse',
    morphStageCount: 4, // Star -> Diamond -> Circle -> Squircle
    sealRadius: 0.46,
    thermalHeatCeiling: 0.74, // Full cobalt -> crimson -> vermilion -> gold thermal wave
    coronaStrength: 0.72,
    hasAstralRing: false,
    hasSovereignHalo: false,
    chromeSaturation: 0.90, // Full multi-band iridescent oil-slick spectrum
    kanjiBevelScale: 0.96,
    rimGlintStrength: 0.78,
    kanjiBloomStrength: 0.54,
    tempoScale: 0.92,
  },
  4: {
    tier: 4,
    stageName: 'Harmonic Clover',
    morphStageCount: 6, // Unlocks 4-fold clover & organic harmonic ripple
    sealRadius: 0.51,
    thermalHeatCeiling: 0.90, // Approaches incandescent yellow-white edge front
    coronaStrength: 0.88,
    hasAstralRing: true, // Counter-rotating concentric astral hairline ring
    hasSovereignHalo: false,
    chromeSaturation: 1.06, // High-contrast mirror oil-slick with double rim catchlights
    kanjiBevelScale: 1.12,
    rimGlintStrength: 1.04,
    kanjiBloomStrength: 0.74,
    tempoScale: 1.04,
  },
  5: {
    tier: 5,
    stageName: 'Thermochromic Sovereign',
    morphStageCount: 6, // Full sovereign 12s metamorphosis
    sealRadius: 0.52,
    thermalHeatCeiling: 1.0, // Peak incandescent white-core & glacial lavender transitions
    coronaStrength: 1.02,
    hasAstralRing: true,
    hasSovereignHalo: true, // Twin cardinal diamond sparks + outer resonance halo
    chromeSaturation: 1.24, // Sovereign obsidian-indigo troughs snapping into blazing crests
    kanjiBevelScale: 1.25,
    rimGlintStrength: 1.32,
    kanjiBloomStrength: 0.92,
    tempoScale: 1.12,
  },
};

export function getAetherTierEvolutionProfile(tier: AuraTierKey): AetherTierEvolutionProfile {
  return TIER_EVOLUTION_PROFILES[tier];
}

// =============================================================================
// 2. CYCLIC CATMULL-ROM SUPERELLIPSE MORPHING (OrbLoader-inspired)
// =============================================================================

interface SealKeyframe {
  n: number;
  rot: number;
  clover: number;
  ripple: number;
  scale: number;
}

const FULL_SEAL_KEYFRAMES: readonly SealKeyframe[] = [
  // 0: 4-pointed astral star
  { n: 0.56, rot: 0.0, clover: 0.0, ripple: 0.0, scale: 1.24 },
  // 1: sharp beveled diamond
  { n: 1.02, rot: 0.0, clover: 0.0, ripple: 0.0, scale: 1.08 },
  // 2: pure harmonic orb
  { n: 2.0, rot: Math.PI / 8, clover: 0.0, ripple: 0.0, scale: 0.94 },
  // 3: tilted squircle jewel
  { n: 4.1, rot: Math.PI / 4, clover: 0.0, ripple: 0.0, scale: 0.90 },
  // 4: 4-fold temple clover
  { n: 2.25, rot: Math.PI / 4, clover: 0.27, ripple: 0.0, scale: 1.02 },
  // 5: organic liquid resonance
  { n: 1.72, rot: Math.PI / 8, clover: 0.05, ripple: 0.075, scale: 0.99 },
];

export const AETHER_SEAL_LOOP_SECONDS = 12.0;

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/**
 * Evaluates the morphing superellipse seal geometry for any time `tSeconds` and tier (T1..T5).
 * Lower tiers unlock fewer geometric stages so the card physically evolves across mastery.
 */
export function evalAetherSealShape(
  tSeconds: number,
  tier: AuraTierKey,
  speed = 1.0
): AetherSealShapeState {
  const profile = TIER_EVOLUTION_PROFILES[tier];
  const safeSpeed = Math.max(0, Number.isFinite(speed) ? speed : 1.0);
  const effectiveT = Math.max(0, tSeconds) * safeSpeed * profile.tempoScale;
  const cyclePhase = (effectiveT % AETHER_SEAL_LOOP_SECONDS) / AETHER_SEAL_LOOP_SECONDS;
  const heatFront = ((effectiveT * 0.145) % 1 + 1) % 1;

  // T1: Quenched static 4-point star with delicate micro-breathing only
  if (profile.morphStageCount <= 1) {
    const breath = Math.sin(effectiveT * 0.9) * 0.025;
    return {
      n: 0.58 + breath * 0.4,
      rot: Math.sin(effectiveT * 0.35) * 0.04,
      clover: 0,
      ripple: 0,
      scale: 1.18 + breath,
      heatFront,
      cyclePhase,
    };
  }

  // T2: Gentle cosine oscillation between 4-point star and crystalline diamond
  if (profile.morphStageCount === 2) {
    const u = 0.5 - 0.5 * Math.cos(cyclePhase * Math.PI * 2);
    const k0 = FULL_SEAL_KEYFRAMES[0];
    const k1 = FULL_SEAL_KEYFRAMES[1];
    return {
      n: k0.n + (k1.n - k0.n) * u,
      rot: Math.sin(cyclePhase * Math.PI * 2) * 0.12,
      clover: 0,
      ripple: 0,
      scale: k0.scale + (k1.scale - k0.scale) * u,
      heatFront,
      cyclePhase,
    };
  }

  // T3 uses first 4 stages (Star -> Diamond -> Orb -> Squircle); T4/T5 use all 6 stages
  const count = Math.min(FULL_SEAL_KEYFRAMES.length, profile.morphStageCount);
  const pos = cyclePhase * count;
  const i = Math.floor(pos) % count;
  const f = pos - Math.floor(pos);

  const k0 = FULL_SEAL_KEYFRAMES[(i - 1 + count) % count];
  const k1 = FULL_SEAL_KEYFRAMES[i];
  const k2 = FULL_SEAL_KEYFRAMES[(i + 1) % count];
  const k3 = FULL_SEAL_KEYFRAMES[(i + 2) % count];

  return {
    n: Math.max(0.42, catmullRom(k0.n, k1.n, k2.n, k3.n, f)),
    rot: catmullRom(k0.rot, k1.rot, k2.rot, k3.rot, f),
    clover: Math.max(0, catmullRom(k0.clover, k1.clover, k2.clover, k3.clover, f)),
    ripple: Math.max(0, catmullRom(k0.ripple, k1.ripple, k2.ripple, k3.ripple, f)),
    scale: Math.max(0.75, catmullRom(k0.scale, k1.scale, k2.scale, k3.scale, f)),
    heatFront,
    cyclePhase,
  };
}

// =============================================================================
// 3. EXACT 2D EUCLIDEAN DISTANCE TRANSFORM (Meijster / Felzenszwalb-Huttenlocher)
// Computes exact signed distance field from a rasterized Kanji alpha mask so
// the SlickType oil-slick bevel & rim glint shader works on ANY Japanese Kanji!
// =============================================================================

/**
 * Exact 1D squared Euclidean Distance Transform in O(n).
 * Uses Float64Array so INF + q*q retains full 53-bit precision with zero staircasing.
 */
export function edt1d(
  f: Float64Array,
  n: number,
  v: Int32Array,
  z: Float64Array,
  d: Float64Array
): void {
  v[0] = 0;
  z[0] = -1e20;
  z[1] = 1e20;
  let k = 0;

  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k] && k > 0) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = 1e20;
  }

  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const dx = q - v[k];
    d[q] = dx * dx + f[v[k]];
  }
}

function edt2d(grid: Float64Array, w: number, h: number): Float64Array {
  const maxDim = Math.max(w, h);
  const f = new Float64Array(maxDim);
  const d = new Float64Array(maxDim);
  const v = new Int32Array(maxDim);
  const z = new Float64Array(maxDim + 1);
  const tmp = new Float64Array(w * h);

  // Pass 1: columns
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    edt1d(f, h, v, z, d);
    for (let y = 0; y < h; y++) tmp[y * w + x] = d[y];
  }

  // Pass 2: rows
  const out = new Float64Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) f[x] = tmp[row + x];
    edt1d(f, w, v, z, d);
    for (let x = 0; x < w; x++) out[row + x] = Math.sqrt(d[x]);
  }
  return out;
}

/**
 * Converts a grayscale alpha mask (0..255) into a normalized signed distance field
 * stored in [0..1] (0.5 = exact glyph edge, <0.5 = inside glyph, >0.5 = outside),
 * matching the `SlickType` SDF shader convention (`sd = (s - 0.5) * 2.0 * spread`).
 */
export function computeGlyphSignedField(
  alpha: Uint8Array | Uint8ClampedArray,
  w: number,
  h: number,
  spreadPx: number
): Float32Array {
  const n = w * h;
  const INF = 1e9;
  const outer = new Float64Array(n);
  const inner = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    const a = alpha[i] / 255;
    if (a >= 0.5) {
      outer[i] = 0;
      inner[i] = INF;
    } else {
      outer[i] = INF;
      inner[i] = 0;
    }
  }

  const dOut = edt2d(outer, w, h);
  const dIn = edt2d(inner, w, h);
  const invSpan = 1 / Math.max(1e-3, 2 * spreadPx);
  const field = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const a = alpha[i] / 255;
    let signed: number;
    if (a >= 0.5) {
      signed = -(dIn[i] - 0.5) + (1.0 - a);
    } else {
      signed = dOut[i] - 0.5 - a;
    }
    const norm = 0.5 + signed * invSpan;
    field[i] = norm < 0 ? 0 : norm > 1 ? 1 : norm;
  }

  return field;
}

// =============================================================================
// 4. INFRARED THERMAL LUT (30-stop OrbLoader-inspired) & OIL-SLICK RAMP (SlickType)
// =============================================================================

const THERMAL_STOPS: ReadonlyArray<RgbTriple> = [
  [18, 42, 168],    // deep cobalt
  [24, 62, 198],    // electric sapphire
  [38, 76, 210],    // royal blue
  [66, 72, 206],    // cobalt-violet
  [84, 58, 186],    // indigo-plum
  [58, 32, 128],    // dark amethyst
  [24, 14, 56],     // obsidian thermal trough
  [52, 14, 68],     // deep plum
  [112, 16, 72],    // crimson shadow
  [168, 22, 58],    // ruby
  [208, 34, 42],    // crimson-vermilion
  [234, 64, 28],    // vermilion
  [248, 102, 22],   // solar orange
  [255, 142, 24],   // molten tangerine
  [255, 182, 36],   // liquid amber
  [255, 216, 74],   // bright gold
  [255, 240, 148],  // pale incandescent gold
  [255, 252, 226],  // white-hot core
  [238, 244, 255],  // glacial ice-white
  [204, 214, 255],  // glacial lavender
  [158, 174, 248],  // periwinkle aurora
  [104, 130, 236],  // cool cerulean
  [54, 88, 216],    // cobalt return
  [24, 54, 188],    // deep cobalt
];

/** Closed-loop iridescent oil-slick spectrum (amber -> rust -> ink -> violet -> cobalt -> cyan-mint -> pale gold). */
const OIL_SLICK_STOPS: ReadonlyArray<{ t: number; rgb: RgbTriple }> = [
  { t: 0.0, rgb: [244, 198, 122] },  // pale molten gold
  { t: 0.14, rgb: [224, 132, 62] },  // warm amber-copper
  { t: 0.28, rgb: [148, 52, 36] },   // burnt bismuth rust
  { t: 0.40, rgb: [14, 11, 24] },    // deep obsidian-ink trough
  { t: 0.52, rgb: [98, 46, 172] },   // anodized violet
  { t: 0.66, rgb: [42, 112, 238] },  // electric cobalt chrome
  { t: 0.80, rgb: [78, 228, 222] },  // cyan-mint thin-film crest
  { t: 0.91, rgb: [222, 238, 252] }, // mirror platinum glint
  { t: 1.0, rgb: [244, 198, 122] },  // seamless closed-loop wrap
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function blendTintPreserveLum(
  r: number,
  g: number,
  b: number,
  tintRgb: readonly [number, number, number],
  tintStrength: number
): [number, number, number] {
  if (tintStrength <= 0.001) return [r, g, b];
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const tMax = Math.max(0.05, tintRgb[0], tintRgb[1], tintRgb[2]);
  const tr = Math.min(255, (tintRgb[0] / tMax) * lum * 255 * 1.15 + lum * lum * 42);
  const tg = Math.min(255, (tintRgb[1] / tMax) * lum * 255 * 1.15 + lum * lum * 42);
  const tb = Math.min(255, (tintRgb[2] / tMax) * lum * 255 * 1.15 + lum * lum * 42);
  const k = clamp01(tintStrength);
  return [lerp(r, tr, k), lerp(g, tg, k), lerp(b, tb, k)];
}

/**
 * Builds a 256×1 RGBA8 thermal LUT texture buffer for the morphing Aether Seal.
 * `heatCeiling` gates how far along the thermal ramp the palette can reach (T1 stays cool sapphire-indigo,
 * T5 reaches full incandescent white-core & glacial lavender).
 */
export function buildThermalLut(
  heatCeiling = 1.0,
  tintRgb: readonly [number, number, number] = [0.49, 0.83, 0.99],
  tintStrength = 0.0,
  width = 256
): Uint8Array {
  const out = new Uint8Array(width * 4);
  const stops = THERMAL_STOPS;
  const maxIdx = stops.length - 1;
  const ceil = Math.max(0.15, Math.min(1.0, heatCeiling));

  for (let i = 0; i < width; i++) {
    const u = (i / Math.max(1, width - 1)) * ceil;
    const f = u * maxIdx;
    const i0 = Math.min(maxIdx, Math.floor(f));
    const i1 = Math.min(maxIdx, i0 + 1);
    const frac = f - i0;
    const c0 = stops[i0];
    const c1 = stops[i1];
    const r = lerp(c0[0], c1[0], frac);
    const g = lerp(c0[1], c1[1], frac);
    const b = lerp(c0[2], c1[2], frac);
    const [br, bg, bb] = blendTintPreserveLum(r, g, b, tintRgb, tintStrength * 0.72);
    const o = i * 4;
    out[o] = Math.round(Math.max(0, Math.min(255, br)));
    out[o + 1] = Math.round(Math.max(0, Math.min(255, bg)));
    out[o + 2] = Math.round(Math.max(0, Math.min(255, bb)));
    out[o + 3] = 255;
  }

  return out;
}

/**
 * Builds a 256×1 RGBA8 closed-loop iridescent oil-slick palette texture for the
 * WebGL2 Slick Liquid-Chrome Kanji shader.
 */
export function buildOilSlickRamp(
  saturation = 1.0,
  tintRgb: readonly [number, number, number] = [0.49, 0.83, 0.99],
  tintStrength = 0.0,
  width = 256
): Uint8Array {
  const out = new Uint8Array(width * 4);
  const sat = Math.max(0, Math.min(1.6, saturation));

  for (let i = 0; i < width; i++) {
    const u = i / Math.max(1, width - 1);
    let s0 = OIL_SLICK_STOPS[0];
    let s1 = OIL_SLICK_STOPS[OIL_SLICK_STOPS.length - 1];
    for (let k = 0; k < OIL_SLICK_STOPS.length - 1; k++) {
      if (u >= OIL_SLICK_STOPS[k].t && u <= OIL_SLICK_STOPS[k + 1].t) {
        s0 = OIL_SLICK_STOPS[k];
        s1 = OIL_SLICK_STOPS[k + 1];
        break;
      }
    }
    const span = Math.max(1e-4, s1.t - s0.t);
    const frac = clamp01((u - s0.t) / span);
    let r = lerp(s0.rgb[0], s1.rgb[0], frac);
    let g = lerp(s0.rgb[1], s1.rgb[1], frac);
    let b = lerp(s0.rgb[2], s1.rgb[2], frac);

    // Apply saturation scaling around luminance so T1 stays refined gunmetal-cobalt
    // while T5 pops into blazing thin-film iridescent oil-slick
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    r = lum + (r - lum) * sat;
    g = lum + (g - lum) * sat;
    b = lum + (b - lum) * sat;

    const [br, bg, bb] = blendTintPreserveLum(
      Math.max(0, Math.min(255, r)),
      Math.max(0, Math.min(255, g)),
      Math.max(0, Math.min(255, b)),
      tintRgb,
      tintStrength * 0.65
    );

    const o = i * 4;
    out[o] = Math.round(Math.max(0, Math.min(255, br)));
    out[o + 1] = Math.round(Math.max(0, Math.min(255, bg)));
    out[o + 2] = Math.round(Math.max(0, Math.min(255, bb)));
    out[o + 3] = 255;
  }

  return out;
}

/**
 * Computes a superellipse polar contour point (used by the compact Canvas2D fallback
 * so T1–T5 progression strip thumbnails share identical morphing geometry with WebGL2).
 */
export function sampleSuperellipseContourPoint(
  theta: number,
  state: AetherSealShapeState,
  baseRadius: number
): [number, number] {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const exp = Math.max(0.42, state.n);
  const rDenom = Math.pow(
    Math.pow(Math.abs(c), exp) + Math.pow(Math.abs(s), exp),
    1 / exp
  );
  const baseR = rDenom > 1e-4 ? 1 / rDenom : 1;
  // Soften sharp star tips so T1/T2 feel sculpted like blown glass/metal
  const softened = Math.min(baseR, 1.38);
  const cloverMod = 1 - state.clover * Math.pow(Math.sin(2 * theta), 2);
  const rippleMod = 1 + state.ripple * Math.sin(3 * theta + state.cyclePhase * Math.PI * 2);
  const r = baseRadius * state.scale * softened * cloverMod * rippleMod;
  const a = theta + state.rot;
  return [Math.cos(a) * r, Math.sin(a) * r];
}
