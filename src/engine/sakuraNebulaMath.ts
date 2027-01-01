// =============================================================================
// SAKURA COSMIC NEBULA — PURE MATH & T1–T5 EVOLUTION ENGINE
// Organic, ethereal rose-magenta cosmic nebula with volumetric dust lanes,
// silk stardust currents, 3D-tumbling luminous petals & comet trails.
// Strictly pure TypeScript (zero DOM/WebGL) for fast deterministic unit tests.
// =============================================================================

import type { AuraTierKey } from './globalAuraConfigStore';

export type RgbNorm = readonly [number, number, number];

export interface SakuraTierEvolutionProfile {
  tier: AuraTierKey;
  stageName: string;
  /** Fraction of card filled by glowing rose-magenta nebula clouds [0.35..1.0]. */
  nebulaCoverage: number;
  /** Domain-warped volumetric FBM turbulence & filament detail [0.35..1.0]. */
  mistComplexity: number;
  /** Luminous ionized magenta-to-pearl cloud rim sheen [0.18..1.0]. */
  ionRimGlow: number;
  /** Ethereal 5-fold astronomical blossom nebula structure strength [0..1.0]. */
  blossomHeartStrength: number;
  /** Unlocks delicate T5 double-harmonic celestial blossom filigree arcs. */
  hasSovereignFiligree: boolean;
  /** Number of sweeping curved silk stardust ribbon currents. */
  ribbonCount: number;
  /** Base count of multi-depth 3D-tumbling luminous petal particles. */
  petalCount: number;
  /** Base curved stardust wake trail length multiplier [0.35..1.25]. */
  trailScale: number;
  /** Star-nursery micro-star & diamond glint richness [0.25..1.0]. */
  starlightRichness: number;
  /** Depth parallax separation under card 3D tilt [0.4..1.15]. */
  parallaxDepth: number;
  /** Motion tempo multiplier for tier poise. */
  tempoScale: number;
}

export interface SakuraPalette {
  /** Deep velvet plum-obsidian space shadow */
  voidRgb: RgbNorm;
  /** Rich cosmic magenta-orchid emission */
  magentaRgb: RgbNorm;
  /** Luminous sakura rose mid-nebula */
  roseRgb: RgbNorm;
  /** Ethereal pale blush-pearl highlight */
  blushRgb: RgbNorm;
  /** Rare warm pearl-ivory stardust crest */
  pearlRgb: RgbNorm;
}

export interface SakuraPetalState {
  index: number;
  /** Normalized card X [0..1] */
  x: number;
  /** Normalized card Y [0..1] */
  y: number;
  /** Depth layer [0 = far misty bokeh, 0.5 = mid silk, 1 = near luminous crisp] */
  depth: number;
  /** Base size multiplier relative to card width */
  sizeNorm: number;
  /** In-plane rotation angle (radians) */
  rot: number;
  /** 3D tumbling foreshortening along minor axis [0.26..1.0] */
  tumbleScale: number;
  /** Luminous pulse opacity [0..1] */
  alpha: number;
  /** Direction of instantaneous travel (radians) for aligning comet wake */
  heading: number;
  /** Palette blend factor [0 = rich rose-magenta, 1 = pale luminous pearl-blush] */
  warmth: number;
}

export interface TrailSample {
  x: number;
  y: number;
  /** 0 at petal head -> 1 at faded tail tip */
  t: number;
}

// =============================================================================
// 1. MEANINGFUL T1–T5 BOTANICAL-COSMIC EVOLUTION PROFILES
// =============================================================================

const SAKURA_TIER_PROFILES: Record<AuraTierKey, SakuraTierEvolutionProfile> = {
  1: {
    tier: 1,
    stageName: 'First Whisper',
    nebulaCoverage: 0.36,
    mistComplexity: 0.38,
    ionRimGlow: 0.22,
    blossomHeartStrength: 0.0,
    hasSovereignFiligree: false,
    ribbonCount: 1,
    petalCount: 5,
    trailScale: 0.38,
    starlightRichness: 0.26,
    parallaxDepth: 0.45,
    tempoScale: 0.68,
  },
  2: {
    tier: 2,
    stageName: 'Rose Drift',
    nebulaCoverage: 0.54,
    mistComplexity: 0.55,
    ionRimGlow: 0.42,
    blossomHeartStrength: 0.14,
    hasSovereignFiligree: false,
    ribbonCount: 2,
    petalCount: 9,
    trailScale: 0.58,
    starlightRichness: 0.45,
    parallaxDepth: 0.65,
    tempoScale: 0.80,
  },
  3: {
    tier: 3,
    stageName: 'Nebula Currents',
    nebulaCoverage: 0.72,
    mistComplexity: 0.74,
    ionRimGlow: 0.64,
    blossomHeartStrength: 0.36,
    hasSovereignFiligree: false,
    ribbonCount: 3,
    petalCount: 14,
    trailScale: 0.82,
    starlightRichness: 0.66,
    parallaxDepth: 0.85,
    tempoScale: 0.92,
  },
  4: {
    tier: 4,
    stageName: 'Celestial Bloom',
    nebulaCoverage: 0.88,
    mistComplexity: 0.89,
    ionRimGlow: 0.84,
    blossomHeartStrength: 0.68,
    hasSovereignFiligree: false,
    ribbonCount: 4,
    petalCount: 19,
    trailScale: 1.04,
    starlightRichness: 0.84,
    parallaxDepth: 1.02,
    tempoScale: 1.02,
  },
  5: {
    tier: 5,
    stageName: 'Hanafubuki Sovereign',
    nebulaCoverage: 1.0,
    mistComplexity: 1.0,
    ionRimGlow: 1.0,
    blossomHeartStrength: 1.0,
    hasSovereignFiligree: true,
    ribbonCount: 5,
    petalCount: 24,
    trailScale: 1.24,
    starlightRichness: 1.0,
    parallaxDepth: 1.18,
    tempoScale: 1.10,
  },
};

export function getSakuraTierEvolutionProfile(tier: AuraTierKey): SakuraTierEvolutionProfile {
  return SAKURA_TIER_PROFILES[tier];
}

// =============================================================================
// 2. SIGNATURE PINK / MAGENTA PALETTE + CUSTOM COLOR-WHEEL TINT BLENDING
// =============================================================================

const BASE_SAKURA_PALETTE: SakuraPalette = {
  voidRgb: [0.075, 0.018, 0.082],      // #130515 deep plum-obsidian cosmos
  magentaRgb: [0.76, 0.145, 0.51],     // #c22582 rich cosmic orchid-magenta
  roseRgb: [0.957, 0.447, 0.714],      // #f472b6 signature radiant sakura pink
  blushRgb: [0.988, 0.812, 0.910],     // #fccfe8 translucent luminous petal blush
  pearlRgb: [1.0, 0.945, 0.972],       // #fff1f8 delicate rose-pearl stardust crest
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
  const tr = clamp01((tint[0] / tMax) * lum * 1.16 + lum * lum * 0.18);
  const tg = clamp01((tint[1] / tMax) * lum * 1.16 + lum * lum * 0.18);
  const tb = clamp01((tint[2] / tMax) * lum * 1.16 + lum * lum * 0.18);
  return [lerp(base[0], tr, k), lerp(base[1], tg, k), lerp(base[2], tb, k)];
}

/**
 * Resolves the Sakura cosmic nebula palette, preserving its signature pink/magenta
 * identity at `tintStrength = 0` and smoothly adopting Color Wheel tints when raised.
 */
export function resolveSakuraPalette(
  tintRgb: RgbNorm = [0.957, 0.447, 0.714],
  tintStrength = 0
): SakuraPalette {
  const k = clamp01(tintStrength);
  if (k <= 0.001) return BASE_SAKURA_PALETTE;
  return {
    voidRgb: tintColorPreserveLum(BASE_SAKURA_PALETTE.voidRgb, tintRgb, k * 0.55),
    magentaRgb: tintColorPreserveLum(BASE_SAKURA_PALETTE.magentaRgb, tintRgb, k * 0.92),
    roseRgb: tintColorPreserveLum(BASE_SAKURA_PALETTE.roseRgb, tintRgb, k * 0.95),
    blushRgb: tintColorPreserveLum(BASE_SAKURA_PALETTE.blushRgb, tintRgb, k * 0.65),
    pearlRgb: tintColorPreserveLum(BASE_SAKURA_PALETTE.pearlRgb, tintRgb, k * 0.35),
  };
}

// =============================================================================
// 3. DETERMINISTIC MULTI-DEPTH PETAL KINEMATICS & CURVED STARDUST TRAILS
// =============================================================================

function hashUnit(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Evaluates a single luminous petal-particle's organic swirling position, depth layer,
 * 3D tumbling foreshortening, and heading along an ethereal cosmic breeze.
 */
export function evalSakuraPetalState(
  index: number,
  tSec: number,
  tier: AuraTierKey,
  pointerX = 0,
  pointerY = 0
): SakuraPetalState {
  const profile = SAKURA_TIER_PROFILES[tier];
  const h1 = hashUnit(index * 1.13 + 3.7);
  const h2 = hashUnit(index * 2.41 + 11.3);
  const h3 = hashUnit(index * 3.79 + 29.1);
  const h4 = hashUnit(index * 5.17 + 47.9);

  // Assign continuous depth: far misty bokeh (0..0.33), mid silk (0.33..0.72), near crisp (0.72..1.0)
  const depth = Math.pow(h3, 0.85);
  const speed = (0.042 + depth * 0.055) * profile.tempoScale;
  const phase = tSec * speed + h1 * 10.0;

  // Flowing diagonal wind current with gentle sinusoidal vortex curl
  const rawX = (phase * (0.78 + h2 * 0.35) + h4) % 1.24;
  const rawY = (phase * (0.64 + (1 - h2) * 0.28) + h2 * 1.15) % 1.24;

  const swirlA = phase * 3.4 + index * 1.7;
  const swirlB = phase * 2.1 - index * 2.3;
  const flutterX = Math.sin(swirlA) * (0.042 + depth * 0.025) + Math.cos(swirlB) * 0.018;
  const flutterY = Math.cos(swirlA * 0.82) * (0.032 + depth * 0.018);

  // Subtle parallax displacement driven by card 3D pointer tilt
  const pShiftX = pointerX * (depth - 0.35) * 0.065 * profile.parallaxDepth;
  const pShiftY = pointerY * (depth - 0.35) * 0.055 * profile.parallaxDepth;

  const x = rawX - 0.12 + flutterX + pShiftX;
  const y = rawY - 0.12 + flutterY + pShiftY;

  // Instantaneous derivative for accurate tangent heading
  const vx = (0.78 + h2 * 0.35) * speed + Math.cos(swirlA) * 3.4 * speed * (0.042 + depth * 0.025);
  const vy = (0.64 + (1 - h2) * 0.28) * speed - Math.sin(swirlA * 0.82) * 2.78 * speed * (0.032 + depth * 0.018);
  const heading = Math.atan2(vy, vx);

  // Edge fade so petals enter and depart like cosmic mist instead of popping at edges
  const marginX = Math.min(x + 0.08, 1.08 - x);
  const marginY = Math.min(y + 0.08, 1.08 - y);
  const edgeFade = clamp01(Math.min(marginX, marginY) / 0.16);

  // Gentle breathing luminosity pulse
  const twinkle = 0.72 + 0.28 * Math.sin(tSec * (1.1 + h4 * 1.4) + index * 2.3);
  const alpha = edgeFade * twinkle * (0.36 + depth * 0.54);

  // 3D tumbling foreshortening (petal gently turns edge-on and opens face-on)
  const tumbleWave = Math.sin(tSec * (0.85 + h2 * 1.1) + index * 1.9);
  const tumbleScale = 0.28 + 0.72 * Math.abs(tumbleWave);
  const rot = heading + Math.sin(tSec * 0.9 + index * 2.7) * 0.55;

  const sizeNorm = (0.012 + depth * 0.020) * (0.82 + h4 * 0.38);

  return {
    index,
    x,
    y,
    depth,
    sizeNorm,
    rot,
    tumbleScale,
    alpha,
    heading,
    warmth: h4,
  };
}

/**
 * Samples a smooth curved gossamer comet-trail behind a drifting Sakura petal.
 * Returns `steps` points ordered from head (`t=0`) to tail (`t=1`), avoiding wrap discontinuities.
 */
export function evalSakuraPetalTrail(
  index: number,
  tSec: number,
  tier: AuraTierKey,
  trailLengthMult = 1.0,
  pointerX = 0,
  pointerY = 0,
  steps = 7
): TrailSample[] {
  const profile = SAKURA_TIER_PROFILES[tier];
  const safeSteps = Math.max(2, Math.min(16, Math.round(steps)));
  const spanSec = 0.75 * profile.trailScale * Math.max(0.1, trailLengthMult);
  const out: TrailSample[] = [];

  let prevX = 0;
  let prevY = 0;
  for (let s = 0; s < safeSteps; s++) {
    const frac = s / (safeSteps - 1);
    const st = evalSakuraPetalState(index, tSec - frac * spanSec, tier, pointerX, pointerY);
    if (s > 0 && (Math.abs(st.x - prevX) > 0.35 || Math.abs(st.y - prevY) > 0.35)) {
      // Stop trail cleanly at wrap-around boundary so no line ever streaks across the card
      break;
    }
    out.push({ x: st.x, y: st.y, t: frac });
    prevX = st.x;
    prevY = st.y;
  }

  return out;
}

/**
 * Evaluates a graceful organic silk stardust current curve across the card
 * (used for T1–T5 flowing rose-pearl calligraphy-like cosmic streams).
 */
export function sampleSakuraRibbonCurve(
  ribbonIdx: number,
  ribbonCount: number,
  tSec: number,
  pointerX = 0,
  pointerY = 0,
  segments = 24
): Array<{ x: number; y: number; widthFactor: number }> {
  const count = Math.max(1, ribbonCount);
  const lane = (ribbonIdx + 0.5) / count;
  const pts: Array<{ x: number; y: number; widthFactor: number }> = [];
  const phase = tSec * (0.28 + (ribbonIdx % 3) * 0.08) + ribbonIdx * 1.9;
  const dir = ribbonIdx % 2 === 0 ? 1 : -1;

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    // Graceful S-curve sweeping diagonally across the card
    const baseX = dir > 0 ? -0.10 + u * 1.20 : 1.10 - u * 1.20;
    const baseY = 0.14 + lane * 0.72 + (u - 0.5) * 0.32 * dir;
    const wave1 = Math.sin(u * Math.PI * 2.1 + phase) * 0.095;
    const wave2 = Math.cos(u * Math.PI * 3.4 - phase * 0.7 + ribbonIdx) * 0.042;
    const x = baseX + wave2 * 0.55 + pointerX * 0.035;
    const y = baseY + wave1 + pointerY * 0.035;
    // Taper delicately at both ends like silk brush strokes
    const taper = Math.sin(u * Math.PI);
    pts.push({ x, y, widthFactor: Math.pow(Math.max(0, taper), 0.75) });
  }
  return pts;
}
