/**
 * Sakura Classic · Refined Petals & Rose Breeze — Pure Deterministic Math Module
 *
 * Elevates Sakura Classic on the original 6×7 B-spline mesh while preserving
 * its signature pink/magenta rose identity and airy, timeless simplicity:
 * - Soft feathered rose-blush silk breeze wisps (zero hard edges)
 * - Gentle diffused magenta/blush luminous blooms
 * - 3D-tumbling translucent notched cherry blossom petals with inner glow
 * - Delicate drifting rose-pearl pollen glints
 * - Seamless multi-Aura harmony & center kanji sanctuary clearing
 *
 * Zero DOM / Canvas dependencies for deterministic `node:test` verification.
 */

export interface SakuraClassicRefinedProfile {
  /** Normalized progression across T1..T5 (0.22..1.0). */
  tierNorm: number;
  /** Number of drifting notched sakura petals (full card). */
  petalCount: number;
  /** Number of softly feathered silk breeze wisps (T1=1 -> T5=4). */
  breezeCount: number;
  /** Number of soft diffused rose/magenta mist blooms. */
  bloomCount: number;
  /** Number of delicate drifting rose-pearl pollen motes (T2+). */
  moteCount: number;
  /** Subtle luminous 5-petal blossom crest strength (T3.5+). */
  crestAlpha: number;
  /** Base atmospheric luminance multiplier. */
  baseAlpha: number;
}

export interface RefinedSakuraBreeze {
  x0: number;
  y0: number;
  cp1X: number;
  cp1Y: number;
  cp2X: number;
  cp2Y: number;
  x1: number;
  y1: number;
  outerWidth: number;
  midWidth: number;
  coreWidth: number;
  alpha: number;
  hueMix: number;
}

export interface RefinedSakuraPetal {
  x: number;
  y: number;
  size: number;
  rotation: number;
  /** Subtle 3D flutter foreshortening along local X (0.42..1.0). */
  flutterX: number;
  /** Subtle 3D flutter foreshortening along local Y (0.68..1.0). */
  flutterY: number;
  /** 0 = soft distant background petal, 1 = crisp foreground petal. */
  depth: number;
  alpha: number;
  /** 0 = deep rose-magenta, 1 = pearl blush pink. */
  toneMix: number;
  /** Velocity unit direction for delicate short wake shimmer. */
  vx: number;
  vy: number;
}

export interface RefinedSakuraMote {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  warmPearl: boolean;
}

export interface SakuraClassicRgb {
  r: number;
  g: number;
  b: number;
}

export interface SakuraClassicPalette {
  /** Luminous pearl-blush petal highlight (#fdf2f8). */
  pearlBlush: SakuraClassicRgb;
  /** Soft classic sakura pink (#fbcfe8). */
  petalPink: SakuraClassicRgb;
  /** Vibrant rose-blossom body (#f472b6). */
  roseMid: SakuraClassicRgb;
  /** Deep magenta celestial mist (#db2777). */
  magentaDeep: SakuraClassicRgb;
}

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Returns the continuous visual evolution profile for Sakura Classic Refined
 * across T1..T5. Starts airy and delicate at T1 and blooms into an ethereal,
 * cohesive petal drift at T5 without ever looking cluttered.
 */
export function getSakuraClassicRefinedProfile(tier: number): SakuraClassicRefinedProfile {
  const t = clamp(tier, 0.5, 5);
  const progress = clamp((t - 1) / 4, 0, 1);
  const tierNorm = lerp(0.22, 1.0, progress);

  return {
    tierNorm,
    petalCount: Math.round(lerp(5, 14, progress)),
    breezeCount: Math.round(lerp(1, 4, progress)),
    bloomCount: Math.round(lerp(2, 5, progress)),
    moteCount: t < 1.65 ? 0 : Math.round(lerp(4, 14, clamp((t - 1.65) / 3.35, 0, 1))),
    crestAlpha: t < 3.4 ? 0 : clamp((t - 3.3) / 1.7, 0, 1) * 0.24,
    baseAlpha: lerp(0.52, 0.98, Math.pow(progress, 0.85)),
  };
}

/**
 * Softly balances Sakura Classic Refined opacity when stacked with other
 * color Auras (Aurora, Redshift, Starlight, Tsukiyomi, etc.) so its petals
 * and rose breeze weave seamlessly without muddying neighboring hues.
 */
export function computeSakuraMultiAuraBlendFactor(
  hasOtherColorAura: boolean,
  tier: number
): number {
  if (!hasOtherColorAura) return 1.0;
  const progress = clamp((tier - 1) / 4, 0, 1);
  return lerp(0.76, 0.86, progress);
}

/**
 * Keeps the central kanji legible by softening atmospheric wisps and blooms
 * passing directly behind `(0.5, 0.5)` based on `centerClear` (0..1).
 */
export function computeSakuraCenterSanctuary(
  xNorm: number,
  yNorm: number,
  centerClear: number
): number {
  const cc = clamp(centerClear, 0, 1);
  const dx = (clamp(xNorm, 0, 1) - 0.5) * 2;
  const dy = (clamp(yNorm, 0, 1) - 0.5) * 2;
  const dist = Math.hypot(dx, dy * 0.92);
  const mask = smoothstep(0.14, 0.72, dist);
  const floor = lerp(0.95, 0.44, cc);
  return lerp(floor, 1.0, mask);
}

/**
 * Samples a softly feathered, gently curving rose-blush breeze wisp that sweeps
 * diagonally across the card (upper-left -> lower-right arc) with zero hard edges.
 */
export function sampleRefinedSakuraBreeze(params: {
  index: number;
  count: number;
  phase: number;
  tier: number;
  width: number;
  height: number;
  spread: number;
  centerClear: number;
  hasOtherColorAura: boolean;
  pointerX: number;
  pointerY: number;
  compact: boolean;
}): RefinedSakuraBreeze {
  const {
    index,
    count,
    phase,
    tier,
    width,
    height,
    spread,
    centerClear,
    hasOtherColorAura,
    pointerX,
    pointerY,
    compact,
  } = params;

  const safeCount = Math.max(1, count);
  const profile = getSakuraClassicRefinedProfile(tier);
  const spreadMul = clamp(spread, 0.4, 1.8);
  const ptrX = clamp(pointerX, -1, 1);
  const ptrY = clamp(pointerY, -1, 1);

  // Distribute sweeping breeze bands smoothly across upper/mid/lower card arcs
  const u = (index + 0.5) / safeCount;
  const baseYNorm = lerp(0.18, 0.82, u);
  const drift = Math.sin(phase * 0.42 + index * 1.73) * 0.055;
  const wave = Math.cos(phase * 0.54 + index * 2.11) * 0.068;

  const y0Norm = clamp(baseYNorm - 0.11 + drift + ptrY * 0.03, 0.05, 0.92);
  const y1Norm = clamp(baseYNorm + 0.12 - drift * 0.7 + ptrY * 0.03, 0.08, 0.95);

  const x0 = clamp(0.05 + (index % 2) * 0.04 + ptrX * 0.025, 0.03, 0.25) * width;
  const x1 = clamp(0.95 - ((index + 1) % 2) * 0.04 + ptrX * 0.025, 0.75, 0.97) * width;
  const y0 = y0Norm * height;
  const y1 = y1Norm * height;

  const cp1X = lerp(x0, x1, 0.34) + Math.sin(phase * 0.38 + index) * width * 0.04;
  const cp1Y = clamp(lerp(y0Norm, y1Norm, 0.32) - 0.065 + wave, 0.04, 0.96) * height;
  const cp2X = lerp(x0, x1, 0.68) - Math.cos(phase * 0.33 + index) * width * 0.04;
  const cp2Y = clamp(lerp(y0Norm, y1Norm, 0.68) + 0.065 - wave * 0.8, 0.04, 0.96) * height;

  const compactScale = compact ? 0.74 : 1.0;
  const baseWidth =
    width *
    (0.11 + 0.035 * profile.tierNorm) *
    lerp(0.8, 1.2, clamp((spreadMul - 0.4) / 1.4, 0, 1)) *
    compactScale;

  const pulse = 0.74 + 0.26 * Math.sin(phase * 0.65 + index * 1.9);
  const centerMul = computeSakuraCenterSanctuary(0.5, baseYNorm, centerClear);
  const multiMul = computeSakuraMultiAuraBlendFactor(hasOtherColorAura, tier);

  return {
    x0,
    y0,
    cp1X,
    cp1Y,
    cp2X,
    cp2Y,
    x1,
    y1,
    outerWidth: Math.max(7, baseWidth * 1.45),
    midWidth: Math.max(4, baseWidth * 0.72),
    coreWidth: Math.max(1.8, baseWidth * 0.24),
    alpha: clamp(profile.baseAlpha * pulse * centerMul * multiMul, 0.05, 1.15),
    hueMix: clamp(0.5 + 0.45 * Math.sin(index * 1.55 + phase * 0.22), 0, 1),
  };
}

/**
 * Samples a single graceful, 3D-tumbling notched sakura petal drifting along
 * an organic breeze trajectory with smooth edge fade-in/out so petals never
 * pop abruptly at card borders.
 */
export function sampleRefinedSakuraPetal(params: {
  index: number;
  count: number;
  phase: number;
  tier: number;
  width: number;
  height: number;
  centerClear: number;
  hasOtherColorAura: boolean;
  pointerX: number;
  pointerY: number;
  compact: boolean;
}): RefinedSakuraPetal {
  const {
    index,
    count,
    phase,
    tier,
    width,
    height,
    centerClear,
    hasOtherColorAura,
    pointerX,
    pointerY,
    compact,
  } = params;

  const safeCount = Math.max(1, count);
  const profile = getSakuraClassicRefinedProfile(tier);
  const seed = index * 53.7 + 11.3;
  const depth = ((index * 0.6180339887) % 1); // Golden-ratio depth distribution 0..1

  const speed = 0.068 + depth * 0.044 + (index % 3) * 0.01;
  const cycle = (((phase * speed + index / safeCount + 0.13 * Math.sin(seed)) % 1) + 1) % 1;

  // Gentle diagonal spring-breeze flow (top-left -> bottom-right with airy S-sway)
  const lane = ((index * 0.381966 + 0.09) % 1);
  const swayX = Math.sin(cycle * Math.PI * 2.2 + seed) * 0.075;
  const swayY = Math.cos(cycle * Math.PI * 1.8 + seed * 0.7) * 0.032;

  const rawXNorm = ((lane * 0.85 + cycle * 0.62 + swayX + clamp(pointerX, -1, 1) * (0.025 + depth * 0.03)) % 1 + 1) % 1;
  const rawYNorm = clamp(cycle * 1.08 - 0.04 + swayY + clamp(pointerY, -1, 1) * (0.018 + depth * 0.02), -0.05, 1.05);

  // Smooth fade at wrap boundaries so petals dissolve gently at edges
  const edgeFadeY = smoothstep(-0.02, 0.12, rawYNorm) * (1 - smoothstep(0.88, 1.02, rawYNorm));
  const edgeFadeX = smoothstep(0.0, 0.08, rawXNorm) * (1 - smoothstep(0.92, 1.0, rawXNorm));
  const edgeFade = clamp(edgeFadeY * edgeFadeX, 0, 1);

  const baseSize = (compact ? 3.2 : 5.6) * lerp(0.68, 1.28, depth) * lerp(0.92, 1.08, profile.tierNorm);
  const tumblePhase = phase * (0.85 + depth * 0.65) + seed;
  const flutterX = 0.48 + 0.52 * Math.abs(Math.cos(tumblePhase * 0.72));
  const flutterY = 0.72 + 0.28 * Math.abs(Math.sin(tumblePhase * 0.55 + 0.6));
  const rotation = phase * (0.36 + (index % 2 === 0 ? 0.18 : -0.15)) + seed + Math.sin(tumblePhase * 0.5) * 0.35;

  const centerMul = computeSakuraCenterSanctuary(rawXNorm, clamp(rawYNorm, 0, 1), centerClear * 0.55);
  const multiMul = computeSakuraMultiAuraBlendFactor(hasOtherColorAura, tier);
  const alpha = clamp(
    lerp(0.32, 0.78, depth) * profile.baseAlpha * edgeFade * centerMul * multiMul,
    0,
    0.88
  );

  // Approximate drift tangent for short subtle petal wake dust
  const vx = 0.62 + Math.cos(cycle * Math.PI * 2.2 + seed) * 0.35;
  const vy = 1.05;
  const vLen = Math.hypot(vx, vy) || 1;

  return {
    x: rawXNorm * width,
    y: rawYNorm * height,
    size: baseSize,
    rotation,
    flutterX,
    flutterY,
    depth,
    alpha,
    toneMix: clamp(0.25 + depth * 0.65 + 0.1 * Math.sin(seed), 0, 1),
    vx: vx / vLen,
    vy: vy / vLen,
  };
}

/**
 * Samples a tiny drifting rose-pearl shimmer mote (T2+).
 */
export function sampleRefinedSakuraMote(params: {
  index: number;
  count: number;
  phase: number;
  tier: number;
  width: number;
  height: number;
  hasOtherColorAura: boolean;
  compact: boolean;
}): RefinedSakuraMote {
  const { index, count, phase, tier, width, height, hasOtherColorAura, compact } = params;
  const safeCount = Math.max(1, count);
  const seed = index * 37.9 + 5.1;
  const cycle = (((phase * (0.045 + (index % 4) * 0.012) + index / safeCount) % 1) + 1) % 1;
  const xNorm = (((index * 0.293 + cycle * 0.35 + Math.sin(phase * 0.5 + seed) * 0.04) % 1) + 1) % 1;
  const yNorm = clamp(cycle, 0.04, 0.96);
  const twinkle = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(phase * 1.65 + seed), 1.6);
  const edgeFade = smoothstep(0.03, 0.14, yNorm) * (1 - smoothstep(0.86, 0.97, yNorm));
  const multiMul = computeSakuraMultiAuraBlendFactor(hasOtherColorAura, tier);

  return {
    x: xNorm * width,
    y: yNorm * height,
    radius: (compact ? 0.85 : 1.35) * (0.7 + (index % 3) * 0.28),
    alpha: clamp(0.46 * twinkle * edgeFade * multiMul, 0, 0.6),
    warmPearl: index % 3 === 0,
  };
}

function parseHexRgb(hex: string | undefined): SakuraClassicRgb | null {
  if (!hex) return null;
  const cleaned = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return null;
  return {
    r: parseInt(cleaned.slice(0, 2), 16),
    g: parseInt(cleaned.slice(2, 4), 16),
    b: parseInt(cleaned.slice(4, 6), 16),
  };
}

function mixRgb(a: SakuraClassicRgb, b: SakuraClassicRgb, t: number): SakuraClassicRgb {
  const k = clamp(t, 0, 1);
  return {
    r: Math.round(lerp(a.r, b.r, k)),
    g: Math.round(lerp(a.g, b.g, k)),
    b: Math.round(lerp(a.b, b.b, k)),
  };
}

/**
 * Resolves Sakura Classic Refined's signature rose-pink & magenta palette while
 * smoothly honoring custom color-wheel tints when enabled.
 */
export function resolveSakuraClassicPalette(
  customHex: string | undefined,
  tintStrength: number
): SakuraClassicPalette {
  const base: SakuraClassicPalette = {
    pearlBlush: { r: 253, g: 242, b: 248 }, // #fdf2f8
    petalPink: { r: 251, g: 207, b: 232 }, // #fbcfe8
    roseMid: { r: 244, g: 114, b: 182 }, // #f472b6
    magentaDeep: { r: 219, g: 39, b: 119 }, // #db2777
  };

  const parsed = parseHexRgb(customHex);
  const strength = clamp(tintStrength, 0, 1);
  if (!parsed || strength <= 0.01) {
    return base;
  }

  const lifted: SakuraClassicRgb = {
    r: Math.min(255, Math.round(lerp(parsed.r, 255, 0.42))),
    g: Math.min(255, Math.round(lerp(parsed.g, 255, 0.42))),
    b: Math.min(255, Math.round(lerp(parsed.b, 255, 0.42))),
  };

  return {
    pearlBlush: mixRgb(base.pearlBlush, lifted, strength * 0.55),
    petalPink: mixRgb(base.petalPink, lifted, strength * 0.72),
    roseMid: mixRgb(base.roseMid, parsed, strength * 0.85),
    magentaDeep: mixRgb(base.magentaDeep, parsed, strength * 0.8),
  };
}
