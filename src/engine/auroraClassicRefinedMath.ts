/**
 * Aurora Classic · Refined Veils — Pure Deterministic Math Module
 *
 * Replaces rigid rectangular Canvas2D stripes with softly feathered,
 * gently swaying luminous aurora veils, an undulating lower ionization hem,
 * and vertically tapered geomagnetic shimmer filaments.
 *
 * Zero DOM / Canvas dependencies so every geometric and mixing invariant
 * can be verified directly with fast deterministic `node:test` unit tests.
 */

export interface AuroraClassicRefinedProfile {
  /** Normalized progression across T1..T5 (0.18..1.0). */
  tierNorm: number;
  /** Number of overlapping feathered aurora veils (full card). */
  veilCount: number;
  /** Base atmospheric luminance multiplier. */
  baseAlpha: number;
  /** Organic S-curve horizontal sway amplitude (fraction of card width). */
  swayAmplitude: number;
  /** Undulating lower ionization ribbon glow strength. */
  hemGlowAlpha: number;
  /** Number of delicate tapered geomagnetic filaments (T2+). */
  filamentCount: number;
  /** High-altitude arctic-cyan / spectral whisper blend (0..1). */
  upperSpectralRatio: number;
  /** T3+ Precision Dial prominence multiplier. */
  dialAlpha: number;
}

export interface RefinedAuroraVeil {
  /** Bottom ionized anchor X coordinate (px). */
  xBot: number;
  /** Bottom ionized anchor Y coordinate (px). */
  yBot: number;
  /** Lower cubic Bezier control point X (px). */
  cp1X: number;
  /** Lower cubic Bezier control point Y (px). */
  cp1Y: number;
  /** Upper cubic Bezier control point X (px). */
  cp2X: number;
  /** Upper cubic Bezier control point Y (px). */
  cp2Y: number;
  /** Upper dissolved tip X coordinate (px). */
  xTop: number;
  /** Upper dissolved tip Y coordinate (px). */
  yTop: number;
  /** Soft wide atmospheric halo stroke width (px). */
  outerWidth: number;
  /** Luminous body stroke width (px). */
  midWidth: number;
  /** Delicate ionized core stroke width (px). */
  coreWidth: number;
  /** Final veil opacity multiplier (0..1.4). */
  alpha: number;
  /** Per-veil emerald -> teal -> arctic-cyan color blend (0..1). */
  hueMix: number;
}

export interface RefinedAuroraFilament {
  xBot: number;
  yBot: number;
  cp1X: number;
  cp1Y: number;
  cp2X: number;
  cp2Y: number;
  xTop: number;
  yTop: number;
  alpha: number;
  lineWidth: number;
}

export interface AuroraClassicRgb {
  r: number;
  g: number;
  b: number;
}

export interface AuroraClassicPalette {
  /** Bright luminous lower ionization core (mint-emerald). */
  mintCore: AuroraClassicRgb;
  /** Signature mid-curtain aurora emerald. */
  emeraldMid: AuroraClassicRgb;
  /** Flowing mid-upper jade-teal mist. */
  tealBody: AuroraClassicRgb;
  /** Upper-altitude arctic cyan whisper. */
  arcticTop: AuroraClassicRgb;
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
 * Returns the continuous visual evolution profile for Aurora Classic Refined
 * across tiers T1..T5. Designed to stay clean, airy, and classic while growing
 * richer in veil layering, ionization hem glow, and shimmer filaments.
 */
export function getAuroraClassicRefinedProfile(tier: number): AuroraClassicRefinedProfile {
  const t = clamp(tier, 0.5, 5);
  const progress = clamp((t - 1) / 4, 0, 1);
  const tierNorm = lerp(0.22, 1.0, progress);

  return {
    tierNorm,
    veilCount: Math.round(lerp(3, 7, progress)),
    baseAlpha: lerp(0.46, 0.96, Math.pow(progress, 0.85)),
    swayAmplitude: lerp(0.024, 0.052, progress),
    hemGlowAlpha: lerp(0.16, 0.58, Math.pow(progress, 0.9)),
    filamentCount: t < 1.65 ? 0 : Math.round(lerp(2, 5, clamp((t - 1.65) / 3.35, 0, 1))),
    upperSpectralRatio: lerp(0.14, 0.48, progress),
    dialAlpha: t < 2.5 ? 0 : clamp((t - 2.3) / 2.2, 0, 1),
  };
}

/**
 * Calibrates veil opacity when Aurora Classic Refined is stacked with other
 * color-bearing Auras (Sakura, Redshift, Starlight, Tsukiyomi, etc.) so its
 * atmospheric veils weave seamlessly without overpowering or graying out
 * underlying palettes.
 */
export function computeMultiAuraBlendFactor(hasOtherColorAura: boolean, tier: number): number {
  if (!hasOtherColorAura) return 1.0;
  const progress = clamp((tier - 1) / 4, 0, 1);
  return lerp(0.74, 0.84, progress);
}

/**
 * Gently clears the center kanji zone (`xNorm` near 0.5) according to the
 * Aura Creator's `centerClear` slider (0..1) while preserving luminous veils
 * around the left/right card margins.
 */
export function computeCenterSanctuaryFactor(xNorm: number, centerClear: number): number {
  const cc = clamp(centerClear, 0, 1);
  const distFromCenter = Math.abs(clamp(xNorm, 0, 1) - 0.5) * 2; // 0 at center, 1 at edge
  const sanctuaryMask = smoothstep(0.06, 0.62, distFromCenter);
  const centerFloor = lerp(0.95, 0.42, cc);
  return lerp(centerFloor, 1.0, sanctuaryMask);
}

/**
 * Evaluates the undulating lower ionization curtain height `yNorm` (0..1)
 * along a horizontal coordinate `xNorm` (0..1), creating the signature
 * sweeping ribbon arc of real northern lights rather than random flat bars.
 */
export function sampleAuroraCurtainHemY(
  xNorm: number,
  phase: number,
  pointerY: number
): number {
  const x = clamp(xNorm, 0, 1);
  // Gentle diagonal sweep (higher on left, dipping gracefully near center-right, lifting at right)
  const arch = Math.sin(x * Math.PI * 1.15 - 0.28) * 0.075;
  const wave1 = Math.sin(x * Math.PI * 2.1 + phase * 0.55) * 0.042;
  const wave2 = Math.cos(x * Math.PI * 3.4 - phase * 0.38) * 0.022;
  const ptrShift = clamp(pointerY, -1, 1) * 0.035;
  return clamp(0.68 + arch + wave1 + wave2 + ptrShift, 0.46, 0.84);
}

/**
 * Samples a single softly feathered, S-curved Aurora veil anchored to the
 * undulating lower ionization hem and dissolving organically upward into space.
 */
export function sampleRefinedAuroraVeil(params: {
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
}): RefinedAuroraVeil {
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
  const profile = getAuroraClassicRefinedProfile(tier);
  const spreadMul = clamp(spread, 0.35, 1.8);
  const ptrX = clamp(pointerX, -1, 1);
  const ptrY = clamp(pointerY, -1, 1);

  // Evenly distribute veils across the card with graceful organic sway
  const u = (index + 0.5) / safeCount;
  const baseXNorm = lerp(0.11, 0.89, u);
  const driftX =
    Math.sin(phase * 0.52 + index * 1.47) * profile.swayAmplitude +
    Math.cos(phase * 0.31 + index * 2.23) * (profile.swayAmplitude * 0.45) +
    ptrX * (0.032 + (index % 3) * 0.011);

  const xBotNorm = clamp(baseXNorm + driftX, 0.05, 0.95);
  const yBotNorm =
    sampleAuroraCurtainHemY(xBotNorm, phase, ptrY) +
    Math.sin(phase * 0.42 + index * 1.91) * 0.032;

  // Vertical drape height: reaches delicately toward the upper card sky
  const drapeHeightNorm = clamp(
    (0.46 + 0.14 * Math.sin(phase * 0.37 + index * 1.63) + 0.08 * profile.tierNorm) *
      lerp(0.78, 1.18, clamp((spreadMul - 0.35) / 1.45, 0, 1)),
    0.34,
    0.72
  );
  const yTopNorm = clamp(yBotNorm - drapeHeightNorm, 0.02, Math.max(0.12, yBotNorm - 0.24));

  // Graceful S-curve bend (magnetic field-line curvature + wind shear aloft)
  const leanTop =
    (Math.sin(phase * 0.46 + index * 1.18) * 0.055 + ptrX * 0.04) *
    (index % 2 === 0 ? 1 : -0.85);
  const midWave = Math.cos(phase * 0.62 + index * 1.85) * 0.034;

  const xBot = xBotNorm * width;
  const yBot = clamp(yBotNorm, 0.42, 0.88) * height;
  const yTop = yTopNorm * height;
  const xTop = clamp(xBotNorm + leanTop, 0.03, 0.97) * width;

  const cp1X = clamp(xBotNorm + midWave + leanTop * 0.25, 0.03, 0.97) * width;
  const cp1Y = lerp(yBot, yTop, 0.34);
  const cp2X = clamp(xBotNorm - midWave * 0.65 + leanTop * 0.78, 0.03, 0.97) * width;
  const cp2Y = lerp(yBot, yTop, 0.72);

  // Feathered concentric stroke widths (outer atmospheric mist -> mid curtain -> ionized core)
  const breathe = 0.86 + 0.24 * Math.sin(phase * 0.68 + index * 1.37);
  const compactScale = compact ? 0.78 : 1.0;
  const baseWidth = width * (0.145 + 0.045 * profile.tierNorm) * breathe * lerp(0.82, 1.22, clamp((spreadMul - 0.35) / 1.45, 0, 1)) * compactScale;

  const outerWidth = Math.max(8, baseWidth * 1.42);
  const midWidth = Math.max(5, baseWidth * 0.74);
  const coreWidth = Math.max(2.2, baseWidth * 0.28);

  // Organic shimmer pulsing + multi-Aura balance + center kanji sanctuary
  const pulse = 0.72 + 0.28 * Math.sin(phase * 0.82 + index * 2.09);
  const multiAuraMul = computeMultiAuraBlendFactor(hasOtherColorAura, tier);
  const centerSanctuary = computeCenterSanctuaryFactor(xBotNorm, centerClear);

  // Keep edge-framing veils subtly richer and center veils softer for readability
  const alpha = clamp(profile.baseAlpha * pulse * multiAuraMul * centerSanctuary, 0.06, 1.25);
  const hueMix = clamp(
    0.5 + 0.42 * Math.sin(index * 1.42 + phase * 0.26) + (u - 0.5) * 0.28,
    0,
    1
  );

  return {
    xBot,
    yBot,
    cp1X,
    cp1Y,
    cp2X,
    cp2Y,
    xTop,
    yTop,
    outerWidth,
    midWidth,
    coreWidth,
    alpha,
    hueMix,
  };
}

/**
 * Samples a delicate, vertically tapered geomagnetic shimmer filament
 * aligned with the flowing veils.
 */
export function sampleRefinedAuroraFilament(params: {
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
}): RefinedAuroraFilament {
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
  const profile = getAuroraClassicRefinedProfile(tier);
  const u = (index + 0.5) / safeCount;
  const xNorm = clamp(
    lerp(0.14, 0.86, u) +
      Math.sin(phase * 0.64 + index * 1.93) * 0.048 +
      clamp(pointerX, -1, 1) * 0.036,
    0.06,
    0.94
  );
  const yBotNorm = sampleAuroraCurtainHemY(xNorm, phase, pointerY) + 0.015;
  const span = 0.36 + 0.14 * Math.sin(phase * 0.52 + index * 2.17);
  const yTopNorm = clamp(yBotNorm - span, 0.06, yBotNorm - 0.2);

  const sway = Math.sin(phase * 0.58 + index * 1.54) * 0.036;
  const xBot = xNorm * width;
  const yBot = yBotNorm * height;
  const xTop = clamp(xNorm + sway, 0.04, 0.96) * width;
  const yTop = yTopNorm * height;

  const cp1X = clamp(xNorm + sway * 0.3 + Math.cos(phase * 0.72 + index) * 0.016, 0.04, 0.96) * width;
  const cp1Y = lerp(yBot, yTop, 0.35);
  const cp2X = clamp(xNorm + sway * 0.85 - Math.cos(phase * 0.72 + index) * 0.012, 0.04, 0.96) * width;
  const cp2Y = lerp(yBot, yTop, 0.72);

  const twinkle = 0.55 + 0.45 * Math.sin(phase * 1.35 + index * 2.61);
  const alpha = clamp(
    profile.baseAlpha *
      0.42 *
      twinkle *
      computeMultiAuraBlendFactor(hasOtherColorAura, tier) *
      computeCenterSanctuaryFactor(xNorm, centerClear),
    0.04,
    0.55
  );

  return {
    xBot,
    yBot,
    cp1X,
    cp1Y,
    cp2X,
    cp2Y,
    xTop,
    yTop,
    alpha,
    lineWidth: compact ? 0.75 : 1.05,
  };
}

function parseHexRgb(hex: string | undefined): AuroraClassicRgb | null {
  if (!hex) return null;
  const cleaned = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return null;
  return {
    r: parseInt(cleaned.slice(0, 2), 16),
    g: parseInt(cleaned.slice(2, 4), 16),
    b: parseInt(cleaned.slice(4, 6), 16),
  };
}

function mixRgb(a: AuroraClassicRgb, b: AuroraClassicRgb, t: number): AuroraClassicRgb {
  const k = clamp(t, 0, 1);
  return {
    r: Math.round(lerp(a.r, b.r, k)),
    g: Math.round(lerp(a.g, b.g, k)),
    b: Math.round(lerp(a.b, b.b, k)),
  };
}

/**
 * Resolves Aurora Classic Refined's signature emerald / jade-teal / arctic-cyan
 * palette while smoothly harmonizing with custom color-wheel tints when enabled.
 */
export function resolveAuroraClassicPalette(
  customHex: string | undefined,
  tintStrength: number
): AuroraClassicPalette {
  const base: AuroraClassicPalette = {
    mintCore: { r: 167, g: 243, b: 208 }, // #a7f3d0
    emeraldMid: { r: 52, g: 211, b: 153 }, // #34d399
    tealBody: { r: 45, g: 212, b: 191 }, // #2dd4bf
    arcticTop: { r: 103, g: 232, b: 249 }, // #67e8f9
  };

  const parsed = parseHexRgb(customHex);
  const strength = clamp(tintStrength, 0, 1);
  if (!parsed || strength <= 0.01) {
    return base;
  }

  // Lift tint slightly for luminous core so screen-blended Aurora never turns muddy
  const liftedTint: AuroraClassicRgb = {
    r: Math.min(255, Math.round(lerp(parsed.r, 255, 0.34))),
    g: Math.min(255, Math.round(lerp(parsed.g, 255, 0.34))),
    b: Math.min(255, Math.round(lerp(parsed.b, 255, 0.34))),
  };

  return {
    mintCore: mixRgb(base.mintCore, liftedTint, strength * 0.72),
    emeraldMid: mixRgb(base.emeraldMid, parsed, strength * 0.85),
    tealBody: mixRgb(base.tealBody, parsed, strength * 0.78),
    arcticTop: mixRgb(base.arcticTop, liftedTint, strength * 0.62),
  };
}
