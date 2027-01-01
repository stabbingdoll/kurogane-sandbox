// =============================================================================
// TSUKIYOMI LUNAR ILLUMINATION — Pure Celestial Optics, Phase & Palette Math
// Zero DOM / WebGL dependencies so every lunar tier curve, phase light vector,
// palette resolution, and optical shimmer trajectory is deterministically testable.
// =============================================================================

export type TsukiyomiTier = 1 | 2 | 3 | 4 | 5;
export type RgbNorm = readonly [number, number, number];

export interface TsukiyomiTierEvolutionProfile {
  tier: TsukiyomiTier;
  label: string;
  /** Default illuminated lunar phase fraction: 0.0 = new moon, 0.5 = quarter, 1.0 = full moon. */
  defaultPhase: number;
  /** Moon angular radius in normalized card aspect space (0.18..0.33). */
  moonRadius: number;
  /** Moon vertical offset (y in normalized card coords, slightly elevated above center). */
  moonOffsetY: number;
  /** Selenographic surface detail & crater relief crispness (0..1.25). */
  surfaceRelief: number;
  /** Soft atmospheric silver-violet aureole intensity around the lunar disc (0..1.25). */
  aureoleStrength: number;
  /** Translucent nocturnal cirrus cloud mist layers (0..1.15). */
  cirrusDensity: number;
  /** Subtle dark-side earthshine (ashen indigo glow revealing unlit hemisphere). */
  earthshine: number;
  /** Delicate 22-degree ice-crystal lunar halo (tsukikasa) strength (0 at T1-T2, blooms T3-T5). */
  iceHaloStrength: number;
  /** T5 sovereign paraselenae (moon-dog ice crystal glints) & tranquil horizon shimmer. */
  hasParaselenae: boolean;
  /** Subtle moonlit water shimmer hint near lower indigo horizon (T3+). */
  reflectionShimmer: number;
  /** Pointer parallax depth multiplier. */
  parallaxDepth: number;
  /** Gentle drift cadence multiplier. */
  tempoScale: number;
}

export interface TsukiyomiPalette {
  /** Deep midnight indigo sky void. */
  midnightSkyRgb: RgbNorm;
  /** Cool twilight indigo midtone. */
  indigoRgb: RgbNorm;
  /** Pale lunar violet / periwinkle atmospheric glow. */
  paleVioletRgb: RgbNorm;
  /** Pure cool silver moonlight illumination. */
  silverLightRgb: RgbNorm;
  /** Crisp ice-azure atmospheric halo dispersion accent. */
  iceHaloRgb: RgbNorm;
  /** Subtle cool indigo-slate shadow for lunar maria & dark hemisphere earthshine. */
  mariaShadowRgb: RgbNorm;
}

export interface LunarMistStreakPoint {
  x: number;
  y: number;
  widthFactor: number;
  silverLit: number;
}

const TSUKIYOMI_TIER_PROFILES: Record<TsukiyomiTier, TsukiyomiTierEvolutionProfile> = {
  1: {
    tier: 1,
    label: 'New Moon Glimmer',
    defaultPhase: 0.16,
    moonRadius: 0.185,
    moonOffsetY: 0.15,
    surfaceRelief: 0.45,
    aureoleStrength: 0.34,
    cirrusDensity: 0.28,
    earthshine: 0.26,
    iceHaloStrength: 0.0,
    hasParaselenae: false,
    reflectionShimmer: 0.0,
    parallaxDepth: 0.45,
    tempoScale: 0.68,
  },
  2: {
    tier: 2,
    label: 'Silver Crescent',
    defaultPhase: 0.34,
    moonRadius: 0.205,
    moonOffsetY: 0.135,
    surfaceRelief: 0.66,
    aureoleStrength: 0.54,
    cirrusDensity: 0.46,
    earthshine: 0.32,
    iceHaloStrength: 0.10,
    hasParaselenae: false,
    reflectionShimmer: 0.14,
    parallaxDepth: 0.65,
    tempoScale: 0.78,
  },
  3: {
    tier: 3,
    label: 'Quarter Illumination',
    defaultPhase: 0.56,
    moonRadius: 0.225,
    moonOffsetY: 0.12,
    surfaceRelief: 0.86,
    aureoleStrength: 0.74,
    cirrusDensity: 0.66,
    earthshine: 0.36,
    iceHaloStrength: 0.34,
    hasParaselenae: false,
    reflectionShimmer: 0.36,
    parallaxDepth: 0.85,
    tempoScale: 0.88,
  },
  4: {
    tier: 4,
    label: 'Luminous Gibbous',
    defaultPhase: 0.78,
    moonRadius: 0.245,
    moonOffsetY: 0.11,
    surfaceRelief: 1.04,
    aureoleStrength: 0.96,
    cirrusDensity: 0.86,
    earthshine: 0.38,
    iceHaloStrength: 0.72,
    hasParaselenae: false,
    reflectionShimmer: 0.62,
    parallaxDepth: 1.05,
    tempoScale: 0.96,
  },
  5: {
    tier: 5,
    label: 'Sovereign Full Moon',
    defaultPhase: 0.96,
    moonRadius: 0.265,
    moonOffsetY: 0.10,
    surfaceRelief: 1.18,
    aureoleStrength: 1.18,
    cirrusDensity: 1.04,
    earthshine: 0.42,
    iceHaloStrength: 1.08,
    hasParaselenae: true,
    reflectionShimmer: 0.88,
    parallaxDepth: 1.25,
    tempoScale: 1.04,
  },
};

export function getTsukiyomiTierEvolutionProfile(tier: number): TsukiyomiTierEvolutionProfile {
  const clamped = Math.min(5, Math.max(1, Math.round(tier))) as TsukiyomiTier;
  return TSUKIYOMI_TIER_PROFILES[clamped];
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function mixRgb(a: RgbNorm, b: RgbNorm, t: number): RgbNorm {
  const k = clamp01(t);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function scaleRgb(c: RgbNorm, s: number): RgbNorm {
  return [clamp01(c[0] * s), clamp01(c[1] * s), clamp01(c[2] * s)];
}

/**
 * Resolves Tsukiyomi's signature cool indigo, pale violet, and silver lunar palette.
 * At tintStrength = 0, preserves the curated midnight-indigo/lavender/silver identity.
 * When tinted via Color Wheel, shifts atmospheric indigo/violet harmonics while retaining
 * cool silver moonlight legibility and optical depth.
 */
export function resolveTsukiyomiPalette(
  tintRgb: RgbNorm,
  tintStrength: number
): TsukiyomiPalette {
  const k = clamp01(tintStrength);
  const t: RgbNorm = [clamp01(tintRgb[0]), clamp01(tintRgb[1]), clamp01(tintRgb[2])];

  // Signature Tsukiyomi foundation: cool midnight indigo, periwinkle-violet & crisp silver
  const baseMidnight: RgbNorm = [0.020, 0.028, 0.095]; // #050718
  const baseIndigo: RgbNorm = [0.220, 0.275, 0.690]; // #3846b0
  const basePaleViolet: RgbNorm = [0.565, 0.595, 0.965]; // #9098f6
  const baseSilver: RgbNorm = [0.925, 0.945, 0.995]; // #ecf1fe
  const baseIceHalo: RgbNorm = [0.710, 0.855, 0.985]; // #b5dafb
  const baseMariaShadow: RgbNorm = [0.105, 0.130, 0.295]; // #1b214b

  if (k <= 0.001) {
    return {
      midnightSkyRgb: baseMidnight,
      indigoRgb: baseIndigo,
      paleVioletRgb: basePaleViolet,
      silverLightRgb: baseSilver,
      iceHaloRgb: baseIceHalo,
      mariaShadowRgb: baseMariaShadow,
    };
  }

  const deepTint = scaleRgb(t, 0.14);
  const brightTint = mixRgb(t, [0.94, 0.96, 1.0], 0.58);
  const violetShift = mixRgb(t, [0.72, 0.66, 0.98], 0.36);

  return {
    midnightSkyRgb: mixRgb(baseMidnight, deepTint, k * 0.65),
    indigoRgb: mixRgb(baseIndigo, t, k * 0.72),
    paleVioletRgb: mixRgb(basePaleViolet, violetShift, k * 0.78),
    silverLightRgb: mixRgb(baseSilver, brightTint, k * 0.42),
    iceHaloRgb: mixRgb(baseIceHalo, mixRgb(t, [0.82, 0.92, 1.0], 0.5), k * 0.55),
    mariaShadowRgb: mixRgb(baseMariaShadow, scaleRgb(t, 0.34), k * 0.55),
  };
}

/**
 * Computes a normalized 3D sunlight direction vector illuminating the lunar sphere
 * from a phase fraction in [0..1]:
 *   - 0.00: New Moon (sun directly behind moon -> z = -1)
 *   - 0.25: Waxing Crescent (grazing light from upper-right edge)
 *   - 0.50: First Quarter (clean vertical/slightly tilted terminator through center -> z ≈ 0)
 *   - 0.75: Waxing Gibbous (wide illuminated disc with curved shadow terminator on left)
 *   - 1.00: Full Moon (nearly face-on illumination -> z ≈ +1, subtle grazing angle for crater relief)
 *
 * Also supports subtle pointer-driven tilt parallax so hovering shifts the lunar terminator slightly.
 */
export function computeLunarLightDir(
  phaseFraction: number,
  pointerX = 0,
  pointerY = 0
): [number, number, number] {
  const p = clamp01(phaseFraction);
  // Map phase 0..1 -> angle pi..0.12 (so even full moon keeps a whisper of 3D limb relief!)
  const theta = (1 - p) * (Math.PI - 0.14) + 0.07;
  // Gentle astronomical ecliptic tilt (~16 deg) so crescents & terminators feel natural, never rigid vertical
  const tiltY = 0.24 + Math.max(-0.22, Math.min(0.22, -pointerY * 0.16));
  const rawX = Math.sin(theta) + Math.max(-0.22, Math.min(0.22, pointerX * 0.14));
  const rawY = Math.sin(theta) * tiltY + 0.08 * (1 - p);
  const rawZ = Math.cos(theta);

  const len = Math.hypot(rawX, rawY, rawZ) || 1;
  return [rawX / len, rawY / len, rawZ / len];
}

/**
 * Samples a delicate nocturnal moonlit cirrus mist band drifting gently across the card.
 * Points closer to the lunar disc receive higher `silverLit` forward-scattering illumination.
 */
export function sampleLunarCirrusBand(
  bandIndex: number,
  bandCount: number,
  timeSec: number,
  moonCenterX: number,
  moonCenterY: number,
  pointerX: number,
  pointerY: number,
  segments = 20
): LunarMistStreakPoint[] {
  const count = Math.max(1, bandCount);
  const segs = Math.max(6, segments);
  const frac = count === 1 ? 0.5 : bandIndex / (count - 1);
  const drift = timeSec * (0.045 + 0.022 * frac) + bandIndex * 1.93;
  const baseY = 0.22 + frac * 0.58 + pointerY * (0.015 + frac * 0.025);

  const pts: LunarMistStreakPoint[] = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const x = -0.06 + u * 1.12 + pointerX * (0.018 + frac * 0.028);
    const wave =
      Math.sin(u * 4.2 + drift) * 0.024 +
      Math.cos(u * 7.8 - drift * 0.7 + bandIndex * 2.1) * 0.011;
    const y = baseY + wave;

    const edgeTaper = Math.sin(Math.PI * u);
    const dx = x - moonCenterX;
    const dy = (y - moonCenterY) * 1.25;
    const dist = Math.hypot(dx, dy);
    const silverLit = Math.exp(-dist * dist * 5.8);

    pts.push({
      x,
      y,
      widthFactor: Math.max(0, Math.pow(edgeTaper, 0.75)),
      silverLit: clamp01(silverLit),
    });
  }
  return pts;
}
