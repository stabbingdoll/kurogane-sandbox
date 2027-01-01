import React, { useEffect, useRef } from 'react';
import type { AuraTierKey } from '../../engine/globalAuraConfigStore';
import {
  buildOilSlickRamp,
  buildThermalLut,
  computeGlyphSignedField,
  evalAetherSealShape,
  getAetherTierEvolutionProfile,
  sampleSuperellipseContourPoint,
} from '../../engine/aetherAlchemyMath';
import {
  acquireAuraWebglSlot,
  releaseWebgl2ContextImmediately,
} from '../../utils/webglContextPool';

// =============================================================================
// AETHER ALCHEMY — UNIFIED DUAL-PASS WEBGL2 RENDERER
// Pass 1 (zIndex: 2): Morphing Thermochromic Superellipse Seal + Reactive Corona
//                     + T4 Astral Hairline Ring + T5 Sovereign Halo & Sparks
// Pass 2 (zIndex: 4): Exact-EDT SDF Oil-Slick Liquid-Chrome Kanji Typography
//                     with Traveling Rim Glints, Click Sweep & Outer Bloom
//
// Uses ONE single WebGL2 context (Pass 2 blitted synchronously to a transparent
// 2D kanji canvas at zIndex: 4 before Pass 1 renders the thermal seal at zIndex: 2).
// Automatically yields the kanji pass when Mercury's metallic kanji font is active.
// =============================================================================

const KANJI_STACK =
  '"Shippori Mincho", "Noto Serif JP", "Yu Mincho", "Hiragino Mincho ProN", "Noto Sans JP", serif';

export interface AetherAlchemyCanvasProps {
  width: number;
  height: number;
  borderRadius: number;
  tier: AuraTierKey;
  char: string;
  hasUnderlyingAura: boolean;
  /** When true (e.g. Mercury's metallic kanji font owns zIndex:4), skip Pass 2 kanji so zero doubling occurs. */
  suppressKanji?: boolean;
  intensity: number;
  speed: number;
  tintColor: readonly [number, number, number];
  tintStrength: number;
  sealScale: number;
  thermalRange: number;
  chromeSaturation: number;
  bevelDepth: number;
  rimGlint: number;
  filmGrain: number;
  pointerRef: React.MutableRefObject<{ x: number; y: number; active: boolean }>;
  compact?: boolean;
  bypassPoolLimit?: boolean;
  /** Incremented when card is clicked to fire a diagonal specular chrome sweep. */
  sweepTrigger?: number;
  onAvailabilityChange?: (live: boolean) => void;
  onKanjiLiveChange?: (kanjiLive: boolean) => void;
}

const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

// -----------------------------------------------------------------------------
// PASS 1: MORPHING THERMOCHROMIC SUPERELLIPSE SEAL + CORONA + ASTRAL RINGS
// -----------------------------------------------------------------------------
const SEAL_FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform float uIntensity;
uniform float uSealRadius;
uniform float uShapeN;
uniform float uShapeRot;
uniform float uClover;
uniform float uRipple;
uniform float uShapeScale;
uniform float uCyclePhase;
uniform float uHeatFront;
uniform float uThermalCeil;
uniform float uCoronaStrength;
uniform float uHasAstralRing;
uniform float uHasSovereignHalo;
uniform float uHasUnderlying;
uniform vec2 uPointer;
uniform float uSweepAge;
uniform sampler2D uThermalLut;

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

// Smooth radial superellipse SDF with softened star tips, 4-fold clover notches & organic ripple
float evalSealSdf(vec2 p, out float rShapeOut) {
  vec2 rp = rot2(-uShapeRot) * p;
  float len = length(rp);
  float theta = atan(rp.y, rp.x);
  float ca = max(abs(cos(theta)), 1e-4);
  float sa = max(abs(sin(theta)), 1e-4);
  float n = max(0.42, uShapeN);
  float rBase = pow(pow(ca, n) + pow(sa, n), -1.0 / n);
  // Soften sharp star vertices into blown sculptural tips
  float rSoft = rBase / pow(1.0 + pow(rBase / 1.36, 4.0), 0.25);
  float cloverMod = 1.0 - uClover * pow(sin(2.0 * theta), 2.0);
  float rippleMod = 1.0 + uRipple * sin(3.0 * theta + uCyclePhase * 6.2831853);
  rShapeOut = uSealRadius * uShapeScale * rSoft * cloverMod * rippleMod;
  return len - rShapeOut;
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 aspect = vec2(uRes.x / max(1.0, uRes.y), 1.0);
  // Normalized centered coordinates where card half-width ~ 0.76
  vec2 uv = (vUv - 0.5) * 2.0 * aspect;
  // Subtle parallax offset with shared card tilt
  vec2 p = uv - uPointer * vec2(0.065, -0.055);

  float rShape = 0.4;
  float d = evalSealSdf(p, rShape);
  float px = 2.0 / max(1.0, uRes.y);

  // Soft anti-aliased interior mask
  float inside = 1.0 - smoothstep(-px * 1.4, px * 1.6, d);
  float edgeDepth = clamp(-d / max(rShape, 0.08), 0.0, 1.0);

  // Rolling thermochromic heat front + organic liquid convection
  vec2 flowDir = normalize(vec2(0.68, -0.73));
  float diag = dot(p, flowDir) * 0.92 + dot(uPointer, vec2(0.28, -0.22));
  float conv =
    sin(p.x * 5.2 + uTime * 0.85 + sin(p.y * 4.4 - uTime * 0.6)) * 0.095 +
    cos(p.y * 6.1 - uTime * 0.72 + cos(p.x * 3.8 + uTime * 0.5)) * 0.065;

  // Edge-ahead thermal conduction: perimeter warms ahead of the deep core (signature OrbLoader look)
  float edgeLead = (1.0 - smoothstep(0.0, 0.48, edgeDepth)) * 0.26;
  float radialCore = (1.0 - edgeDepth) * 0.14;
  float sweepPulse = uSweepAge < 1.2
    ? exp(-pow((diag - (uSweepAge * 2.2 - 1.0)) * 4.2, 2.0)) * (1.0 - uSweepAge / 1.2) * 0.35
    : 0.0;

  // Wrap smoothly across [0..1] thermal cycle, gated by tier's thermal ceiling
  float rawHeat = fract(uHeatFront + diag * 0.42 + conv + edgeLead + radialCore + sweepPulse);
  // Mirror-fold smoothly so thermal front pulses seamlessly without hard seam
  float smoothHeat = 0.5 - 0.5 * cos(rawHeat * 6.2831853);
  // Bias toward hotter edge rim + subtle dark obsidian trough for sculptural 3D volume
  float heatSample = clamp(smoothHeat * 0.84 + edgeLead * 0.9 + sweepPulse * 0.5, 0.01, 0.99);
  vec3 thermalCol = texture(uThermalLut, vec2(heatSample, 0.5)).rgb;

  // 3D blown-relic volume shading inside the seal (recessed deep core + luminous caustic rim)
  float rimSpec = exp(-abs(d) * 34.0) * (0.45 + 0.55 * uThermalCeil);
  float innerGlass = 0.44 + 0.56 * smoothstep(0.0, 0.82, 1.0 - edgeDepth);
  // Subtle recessed dark-glass focal core right behind center kanji so chrome typography pops with luxury contrast
  float centerCalm = mix(0.68, 1.0, smoothstep(0.06, 0.34, length(p)));
  float coreShade = mix(0.62, 1.16, innerGlass) * centerCalm;
  // Subtle directional top-left specular dome highlight reacting to card tilt
  vec2 domeN = p / max(rShape, 0.1);
  vec2 lightDir = normalize(vec2(-0.55, 0.65) + uPointer * 0.45);
  float domeSpec = pow(max(0.0, dot(domeN, lightDir)), 3.0) * 0.26 * (1.0 - edgeDepth * 0.5);
  vec3 sealBody = thermalCol * coreShade + vec3(0.92, 0.96, 1.0) * (rimSpec * 0.52 + domeSpec);

  // Reactive atmospheric corona outside the seal (inherits perimeter thermal hue + glacial lavender veil)
  float edgeHeatSample = clamp(smoothHeat * 0.82 + 0.24, 0.02, 0.98);
  vec3 edgeThermal = texture(uThermalLut, vec2(edgeHeatSample, 0.5)).rgb;
  vec3 lavenderVeil = vec3(0.62, 0.68, 1.0);
  float outDist = max(0.0, d);
  float nearGlow = exp(-outDist * 8.5) * 0.72;
  float farGlow = exp(-outDist * 3.6) * 0.34;
  // Fade outer corona cleanly to 0 before card borders so zero box clipping occurs when stacked
  float frameFade = 1.0 - smoothstep(0.56, 0.92, max(abs(vUv.x - 0.5) * 2.0, abs(vUv.y - 0.5) * 2.0));
  vec3 coronaCol = mix(lavenderVeil, edgeThermal, 0.68) * (nearGlow + farGlow) * uCoronaStrength * frameFade;

  // T4+: Delicate counter-rotating concentric astral hairline ring
  vec3 ornamentCol = vec3(0.0);
  float ornamentAlpha = 0.0;
  if (uHasAstralRing > 0.5) {
    float rRing = uSealRadius * 1.24;
    float rLen = length(p);
    float ringD = abs(rLen - rRing);
    float aRing = atan(p.y, p.x) - uTime * 0.24;
    float arcDash = 0.55 + 0.45 * smoothstep(-0.2, 0.55, cos(aRing * 4.0));
    float ringLine = exp(-ringD * 220.0) * arcDash * frameFade;
    vec3 ringHue = mix(vec3(0.84, 0.90, 1.0), edgeThermal, 0.45);
    ornamentCol += ringHue * ringLine * 0.72;
    ornamentAlpha = max(ornamentAlpha, ringLine * 0.68);
  }

  // T5: Sovereign outer resonance arc + 4 cardinal diamond sparks
  if (uHasSovereignHalo > 0.5) {
    float rOuter = uSealRadius * 1.41;
    float rLen = length(p);
    float outerD = abs(rLen - rOuter);
    float aOut = atan(p.y, p.x) + uTime * 0.16;
    float fineTicks = 0.35 + 0.65 * pow(max(0.0, cos(aOut * 8.0)), 4.0);
    float outerLine = exp(-outerD * 260.0) * fineTicks * frameFade;
    vec3 goldIce = mix(vec3(1.0, 0.94, 0.80), edgeThermal, 0.35);
    ornamentCol += goldIce * outerLine * 0.58;
    ornamentAlpha = max(ornamentAlpha, outerLine * 0.52);

    // 4 cardinal diamond apex glints orbiting slowly
    float sparkRot = uTime * 0.12;
    for (int k = 0; k < 4; k++) {
      float ang = sparkRot + float(k) * 1.5707963;
      vec2 sp = vec2(cos(ang), sin(ang)) * rOuter;
      vec2 q = rot2(-ang) * (p - sp);
      float starD = pow(abs(q.x), 0.65) + pow(abs(q.y), 0.65);
      float pulse = 0.65 + 0.35 * sin(uTime * 2.4 + float(k) * 1.57);
      float spark = exp(-starD * 44.0) * pulse * frameFade;
      ornamentCol += vec3(1.0, 0.97, 0.90) * spark * 0.95;
      ornamentAlpha = max(ornamentAlpha, spark * 0.85);
    }
  }

  // Balance interior opacity when stacked over other Color Auras so underlying hues breathe through!
  float bodyOpacity = mix(0.92, 0.74, uHasUnderlying);
  float sealAlpha = inside * bodyOpacity;
  float coronaAlpha = clamp((nearGlow * 0.62 + farGlow * 0.30) * uCoronaStrength * frameFade, 0.0, 0.78);

  // Subtle dark velvet halo directly behind the kanji strokes so oil-slick chrome pops
  float intensityScale = clamp(uIntensity, 0.0, 2.5);
  vec3 finalRgb = (sealBody * sealAlpha + coronaCol * (1.0 - sealAlpha * 0.45) + ornamentCol) * intensityScale;
  float finalAlpha = clamp((max(sealAlpha, max(coronaAlpha, ornamentAlpha))) * min(1.25, intensityScale), 0.0, 1.0);

  // Subtle micro-dither to prevent 8-bit banding in dark corona tails
  float dither = (hash21(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
  finalRgb = max(vec3(0.0), finalRgb + dither);

  // Output premultiplied RGBA
  fragColor = vec4(finalRgb, finalAlpha);
}
`;

// -----------------------------------------------------------------------------
// PASS 2: EXACT-EDT SDF OIL-SLICK LIQUID-CHROME KANJI (SlickType-inspired)
// -----------------------------------------------------------------------------
const KANJI_FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform float uIntensity;
uniform float uSpreadPx;
uniform float uBevelPx;
uniform float uRimGlint;
uniform float uBloomStrength;
uniform float uFilmGrain;
uniform float uTierNorm;
uniform vec2 uPointer;
uniform float uSweepAge;
uniform vec2 uSdfScale;
uniform vec2 uSdfOffset;
uniform sampler2D uSdfTex;
uniform sampler2D uOilRamp;

// Degree-5 polynomial oil-slick reflection phase (SlickType optical curve)
float oilPoly5(float x) {
  float x2 = x * x;
  float x3 = x2 * x;
  float x4 = x2 * x2;
  float x5 = x4 * x;
  return 0.52 * x - 0.24 * x2 + 0.42 * x3 - 0.16 * x4 + 0.09 * x5;
}

// Degree-3 glossy studio exposure curve: deep obsidian-ink troughs snapping into bright chrome crests
vec3 chromeExpose3(vec3 c) {
  vec3 x = clamp(c, 0.0, 1.0);
  vec3 shaped = x * (0.68 + x * (0.72 - 0.24 * x));
  return clamp(shaped * 1.12, 0.0, 1.35);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  // Map full card UV into centered glyph SDF texture UV (flip Y for Canvas2D -> WebGL)
  vec2 cardUv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 gUv = (cardUv - uSdfOffset) / max(uSdfScale, vec2(1e-4));

  // Fast reject outside glyph bounding box + bloom margin
  if (gUv.x < -0.08 || gUv.x > 1.08 || gUv.y < -0.08 || gUv.y > 1.08) {
    fragColor = vec4(0.0);
    return;
  }

  vec2 clampedUv = clamp(gUv, 0.0, 1.0);
  float s = texture(uSdfTex, clampedUv).r;
  float sd = (s - 0.5) * 2.0 * uSpreadPx; // negative inside kanji, 0 on edge, positive outside

  // Smooth finite-difference SDF gradient for exact silky 3D sculpted bevel normals
  vec2 eps = vec2(1.5 / 224.0);
  float sx1 = texture(uSdfTex, clamp(gUv + vec2(eps.x, 0.0), 0.0, 1.0)).r;
  float sx0 = texture(uSdfTex, clamp(gUv - vec2(eps.x, 0.0), 0.0, 1.0)).r;
  float sy1 = texture(uSdfTex, clamp(gUv + vec2(0.0, eps.y), 0.0, 1.0)).r;
  float sy0 = texture(uSdfTex, clamp(gUv - vec2(0.0, eps.y), 0.0, 1.0)).r;
  vec2 rawGrad = vec2(sx1 - sx0, sy1 - sy0);
  float gLen = length(rawGrad);
  vec2 grad = gLen > 1e-5 ? rawGrad / gLen : vec2(0.0, -1.0);

  // Smooth crisp glyph coverage mask
  float aa = max(0.42, uSpreadPx * 0.036);
  float insideMask = 1.0 - smoothstep(-aa, aa, sd);

  // Exponential sculpted 3D bevel (flat chrome plateau inside, steep curved shoulder at stroke edge)
  float depthIn = max(0.0, -sd);
  float bevel = 1.0 - exp(-depthIn / max(1.2, uBevelPx));
  float slope = (1.0 - bevel) * (0.92 + 0.48 * uTierNorm);
  vec3 N = normalize(vec3(grad.x * slope, -grad.y * slope, 0.34 + bevel * 0.66));

  // View-dependent reflection & liquid oil-slick flow coordinate
  vec2 pLocal = (gUv - 0.5) * 2.0;
  float diag = pLocal.x * 0.62 - pLocal.y * 0.78;
  float flow =
    oilPoly5(diag * 0.92 + N.x * 0.64 - N.y * 0.50) +
    uPointer.x * 0.34 - uPointer.y * 0.26 +
    uTime * 0.085 +
    0.16 * sin(pLocal.y * 3.4 + N.x * 2.2 - uTime * 0.52) +
    0.11 * cos(pLocal.x * 3.9 - N.y * 1.9 + uTime * 0.40);

  // Interactive diagonal light sweep (triggered on click or sovereign T5 periodic breath)
  float clickWave = uSweepAge < 1.1
    ? exp(-pow((diag - (uSweepAge * 2.6 - 1.25)) * 5.0, 2.0)) * (1.0 - uSweepAge / 1.1)
    : 0.0;
  float sovereignBreath = uTierNorm > 0.9
    ? exp(-pow((diag - sin(uTime * 0.55) * 1.15) * 4.8, 2.0)) * 0.28
    : 0.0;
  float sweepBoost = clickWave * 0.92 + sovereignBreath;

  float rampU = fract(flow + sweepBoost * 0.22);
  vec3 oilCol = texture(uOilRamp, vec2(rampU, 0.5)).rgb;

  // Anisotropic specular highlight off the 3D stroke bevel
  vec3 L1 = normalize(vec3(-0.48 + uPointer.x * 0.75, 0.62 - uPointer.y * 0.7, 0.82));
  vec3 L2 = normalize(vec3(0.58 - uPointer.x * 0.45, -0.45 + uPointer.y * 0.45, 0.68));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);
  float spec1 = pow(max(0.0, dot(N, H1)), 26.0);
  float spec2 = pow(max(0.0, dot(N, H2)), 16.0) * 0.55;

  // Expose oil-slick body with deep glossy liquid-chrome contrast
  vec3 bodyCol = chromeExpose3(oilCol);
  // Subtle ivory-silver core lift at T1 transitioning into pure deep liquid-chrome oil-slick at T4-T5
  float brightLift = mix(0.24, 0.06, uTierNorm);
  bodyCol = mix(bodyCol, vec3(0.92, 0.95, 1.0), brightLift) + vec3(1.0, 0.98, 0.95) * (spec1 * 0.84 + spec2 * 0.36 + sweepBoost * 0.65);

  // Razor-thin bright traveling rim glints along the stroke perimeter (signature SlickType detail)
  float edgeBand = exp(-abs(sd + 0.85) * 1.15) * insideMask;
  float rimAngle = atan(grad.y, grad.x);
  float glintWaveA = pow(0.5 + 0.5 * cos(rimAngle * 2.0 - uTime * 1.35 + uPointer.x * 2.4), 5.0);
  float glintWaveB = pow(0.5 + 0.5 * cos(rimAngle * 3.0 + uTime * 0.92 - uPointer.y * 2.0), 7.0);
  float rimHighlight = edgeBand * (0.32 + 0.95 * glintWaveA + 0.68 * glintWaveB + sweepBoost * 0.85) * uRimGlint;
  vec3 rimTint = mix(vec3(0.97, 0.99, 1.0), oilCol * 1.25 + 0.25, 0.32);
  bodyCol += rimTint * rimHighlight;

  // Subtle tactile print grain inside the glossy chrome ink
  if (uFilmGrain > 0.005) {
    float g = (hash12(gl_FragCoord.xy + floor(uTime * 12.0) * 0.37) - 0.5) * 0.12 * uFilmGrain;
    bodyCol += g;
  }

  // Crisp dark contact shadow + tight halo outline beneath glyph so kanji reads with razor clarity over white-hot seal!
  vec2 shUv = clamp(gUv - vec2(0.009, 0.014), 0.0, 1.0);
  float shSd = (texture(uSdfTex, shUv).r - 0.5) * 2.0 * uSpreadPx;
  float dropShadow = (1.0 - smoothstep(-0.8, 4.6, shSd)) * (1.0 - insideMask) * 0.78;
  float tightRimShadow = exp(-max(0.0, sd) * 0.55) * (1.0 - insideMask) * 0.42;
  float shadowMask = clamp(dropShadow + tightRimShadow, 0.0, 0.88);

  // Edge-matched iridescent outer bloom hugging the Kanji silhouette
  float bloomFalloff = exp(-max(0.0, sd) / max(2.2, uSpreadPx * 0.34)) * (1.0 - insideMask);
  vec3 bloomCol = (oilCol * 0.85 + vec3(0.18, 0.22, 0.30)) * bloomFalloff * uBloomStrength * 0.50;
  float bloomAlpha = clamp(bloomFalloff * uBloomStrength * 0.38, 0.0, 0.52);

  float intensityGain = clamp(0.68 + uIntensity * 0.32, 0.2, 1.55);
  vec3 finalRgb = bodyCol * insideMask * intensityGain + bloomCol * intensityGain;
  float finalAlpha = clamp(insideMask + shadowMask * (1.0 - insideMask) + bloomAlpha * (1.0 - insideMask), 0.0, 1.0);

  // Premultiplied output (shadow contributes dark alpha with near-zero RGB)
  fragColor = vec4(finalRgb, finalAlpha);
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function linkProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

interface GlyphSdfData {
  size: number;
  spreadPx: number;
  bytes: Uint8Array;
  boxWidthNorm: number;
  boxHeightNorm: number;
  offsetXNorm: number;
  offsetYNorm: number;
}

const sdfCache = new Map<string, GlyphSdfData>();
let globalFontRevision = 0;
const requestedGlyphFonts = new Set<string>();

function ensureKanjiWebfontLoaded(glyph: string, onLoaded?: () => void): void {
  if (typeof document === 'undefined' || !('fonts' in document) || !document.fonts?.load) return;
  if (requestedGlyphFonts.has(glyph)) return;
  requestedGlyphFonts.add(glyph);
  document.fonts
    .load(`600 72px "Shippori Mincho"`, glyph)
    .then((loaded) => {
      if (loaded && loaded.length > 0) {
        globalFontRevision++;
        sdfCache.clear();
        onLoaded?.();
      }
    })
    .catch(() => {
      // ignore offline font errors
    });
}

function getOrBuildKanjiSdf(char: string, cardW: number, cardH: number, compact: boolean): GlyphSdfData {
  const glyph = char || '極';
  ensureKanjiWebfontLoaded(glyph);
  const sdfSize = compact ? 128 : 224;
  const spreadPx = compact ? 12 : 20;
  const glyphLen = Array.from(glyph).length;
  const fontSizePx = glyphLen >= 2 ? cardW * 0.34 : cardW * 0.45;
  // Square SDF box covers the kanji + generous bloom margin, centered on card
  const boxPx = Math.min(Math.max(fontSizePx * 1.62, cardW * 0.72), Math.min(cardW, cardH) * 0.96);
  const cacheKey = `${glyph}|${sdfSize}|${Math.round(fontSizePx)}|${Math.round(boxPx)}|f${globalFontRevision}`;
  const cached = sdfCache.get(cacheKey);
  if (cached) {
    return {
      ...cached,
      boxWidthNorm: boxPx / Math.max(1, cardW),
      boxHeightNorm: boxPx / Math.max(1, cardH),
      offsetXNorm: 0.5 - boxPx / (2 * Math.max(1, cardW)),
      offsetYNorm: 0.5 - boxPx / (2 * Math.max(1, cardH)),
    };
  }

  const off = document.createElement('canvas');
  off.width = sdfSize;
  off.height = sdfSize;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  const alpha = new Uint8Array(sdfSize * sdfSize);

  if (ctx) {
    ctx.clearRect(0, 0, sdfSize, sdfSize);
    const scaledFont = (fontSizePx / boxPx) * sdfSize;
    ctx.font = `600 ${scaledFont.toFixed(2)}px ${KANJI_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.lineJoin = 'round';
    // Subtle thickening stroke ensures fine Mincho horizontals hold a crisp 3D liquid-chrome bevel
    ctx.lineWidth = Math.max(1.0, scaledFont * 0.018);
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText(glyph, sdfSize * 0.5, sdfSize * 0.52);
    ctx.fillText(glyph, sdfSize * 0.5, sdfSize * 0.52);

    const img = ctx.getImageData(0, 0, sdfSize, sdfSize).data;
    for (let i = 0; i < sdfSize * sdfSize; i++) {
      alpha[i] = img[i * 4 + 3];
    }
  }

  const field = computeGlyphSignedField(alpha, sdfSize, sdfSize, spreadPx);
  const bytes = new Uint8Array(sdfSize * sdfSize);
  for (let i = 0; i < field.length; i++) {
    bytes[i] = Math.round(field[i] * 255);
  }

  const entry: GlyphSdfData = {
    size: sdfSize,
    spreadPx,
    bytes,
    boxWidthNorm: boxPx / Math.max(1, cardW),
    boxHeightNorm: boxPx / Math.max(1, cardH),
    offsetXNorm: 0.5 - boxPx / (2 * Math.max(1, cardW)),
    offsetYNorm: 0.5 - boxPx / (2 * Math.max(1, cardH)),
  };

  if (sdfCache.size > 36) {
    const firstKey = sdfCache.keys().next().value;
    if (firstKey !== undefined) sdfCache.delete(firstKey);
  }
  sdfCache.set(cacheKey, entry);
  return entry;
}

/** High-craft Canvas2D fallback for evicted compact thumbnails or WebGL2-disabled browsers. */
function renderAlchemyFallback2D(
  sealCtx: CanvasRenderingContext2D,
  kanjiCtx: CanvasRenderingContext2D | null,
  p: AetherAlchemyCanvasProps,
  tSec: number
) {
  const { width, height, tier } = p;
  const profile = getAetherTierEvolutionProfile(tier);
  const shape = evalAetherSealShape(tSec, tier, p.speed);
  const lut = buildThermalLut(
    Math.min(1, profile.thermalHeatCeiling * p.thermalRange),
    p.tintColor,
    p.tintStrength,
    64
  );

  const pickLut = (u: number): string => {
    const idx = Math.max(0, Math.min(63, Math.round(u * 63))) * 4;
    return `rgb(${lut[idx]},${lut[idx + 1]},${lut[idx + 2]})`;
  };

  sealCtx.clearRect(0, 0, width, height);
  const cx = width * 0.5 + p.pointerRef.current.x * width * 0.03;
  const cy = height * 0.5 + p.pointerRef.current.y * height * 0.03;
  const baseR = Math.min(width, height) * 0.44 * profile.sealRadius * p.sealScale * 1.65;

  // Corona
  sealCtx.save();
  const cGrad = sealCtx.createRadialGradient(cx, cy, baseR * 0.3, cx, cy, baseR * 1.85);
  cGrad.addColorStop(0, pickLut(0.85));
  cGrad.addColorStop(0.55, pickLut(0.38));
  cGrad.addColorStop(1, 'rgba(0,0,0,0)');
  sealCtx.globalAlpha = Math.min(0.68, profile.coronaStrength * 0.55 * p.intensity);
  sealCtx.fillStyle = cGrad;
  sealCtx.beginPath();
  sealCtx.arc(cx, cy, baseR * 1.85, 0, Math.PI * 2);
  sealCtx.fill();

  // Superellipse contour
  sealCtx.beginPath();
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const [x, y] = sampleSuperellipseContourPoint(theta, shape, baseR);
    if (i === 0) sealCtx.moveTo(cx + x, cy + y);
    else sealCtx.lineTo(cx + x, cy + y);
  }
  sealCtx.closePath();

  const sGrad = sealCtx.createLinearGradient(cx - baseR, cy - baseR, cx + baseR, cy + baseR);
  sGrad.addColorStop(0, pickLut(0.95));
  sGrad.addColorStop(0.45, pickLut(0.55));
  sGrad.addColorStop(1, pickLut(0.18));
  sealCtx.globalAlpha = p.hasUnderlyingAura ? 0.76 : 0.92;
  sealCtx.fillStyle = sGrad;
  sealCtx.fill();

  sealCtx.strokeStyle = 'rgba(240,246,255,0.52)';
  sealCtx.lineWidth = p.compact ? 0.8 : 1.3;
  sealCtx.stroke();

  if (profile.hasAstralRing) {
    sealCtx.strokeStyle = 'rgba(220,234,255,0.42)';
    sealCtx.lineWidth = p.compact ? 0.65 : 1.0;
    sealCtx.beginPath();
    sealCtx.arc(cx, cy, baseR * 1.32, 0, Math.PI * 2);
    sealCtx.stroke();
  }
  if (profile.hasSovereignHalo) {
    sealCtx.strokeStyle = 'rgba(255,244,210,0.42)';
    sealCtx.lineWidth = p.compact ? 0.6 : 0.9;
    sealCtx.beginPath();
    sealCtx.arc(cx, cy, baseR * 1.5, 0, Math.PI * 2);
    sealCtx.stroke();
  }
  sealCtx.restore();

  if (kanjiCtx) {
    kanjiCtx.clearRect(0, 0, width, height);
    if (!p.suppressKanji) {
      const glyph = p.char || '極';
      const glyphLen = Array.from(glyph).length;
      const fontSize = glyphLen >= 2 ? width * 0.34 : width * 0.45;
      kanjiCtx.save();
      kanjiCtx.font = `700 ${fontSize}px ${KANJI_STACK}`;
      kanjiCtx.textAlign = 'center';
      kanjiCtx.textBaseline = 'middle';
      kanjiCtx.fillStyle = 'rgba(0,0,0,0.68)';
      kanjiCtx.fillText(glyph, width * 0.5 + 1.5, height * 0.5 + 2.2);

      const kGrad = kanjiCtx.createLinearGradient(
        width * 0.25,
        height * 0.25,
        width * 0.75,
        height * 0.75
      );
      kGrad.addColorStop(0.0, '#f4c67a');
      kGrad.addColorStop(0.28, '#38bdf8');
      kGrad.addColorStop(0.54, '#e2e8f0');
      kGrad.addColorStop(0.78, '#a78bfa');
      kGrad.addColorStop(1.0, '#fde68a');
      kanjiCtx.fillStyle = kGrad;
      kanjiCtx.fillText(glyph, width * 0.5, height * 0.5);
      kanjiCtx.strokeStyle = 'rgba(255,255,255,0.65)';
      kanjiCtx.lineWidth = p.compact ? 0.6 : 1.0;
      kanjiCtx.strokeText(glyph, width * 0.5, height * 0.5);
      kanjiCtx.restore();
    }
  }
}

export const AetherAlchemyCanvas: React.FC<AetherAlchemyCanvasProps> = (props) => {
  const { width, height, borderRadius, compact = false, bypassPoolLimit = false } = props;
  const sealCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const kanjiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const sweepStartRef = useRef<number>(-10);
  const prevSweepTriggerRef = useRef<number>(props.sweepTrigger ?? 0);
  if ((props.sweepTrigger ?? 0) !== prevSweepTriggerRef.current) {
    prevSweepTriggerRef.current = props.sweepTrigger ?? 0;
    sweepStartRef.current = performance.now() * 0.001;
  }

  useEffect(() => {
    const glCanvas = sealCanvasRef.current;
    const kanjiCanvas = kanjiCanvasRef.current;
    const fbCanvas = fallbackCanvasRef.current;
    if (!glCanvas || !kanjiCanvas || !fbCanvas) return;

    let disposed = false;
    let evicted = false;
    let raf = 0;
    let gl: WebGL2RenderingContext | null = null;
    let releaseSlot: (() => void) | null = null;
    let sealProg: WebGLProgram | null = null;
    let kanjiProg: WebGLProgram | null = null;
    let thermalTex: WebGLTexture | null = null;
    let oilTex: WebGLTexture | null = null;
    let sdfTex: WebGLTexture | null = null;

    const cleanupGl = () => {
      if (gl) {
        if (thermalTex) gl.deleteTexture(thermalTex);
        if (oilTex) gl.deleteTexture(oilTex);
        if (sdfTex) gl.deleteTexture(sdfTex);
        if (sealProg) gl.deleteProgram(sealProg);
        if (kanjiProg) gl.deleteProgram(kanjiProg);
        releaseWebgl2ContextImmediately(gl);
      }
      gl = null;
      thermalTex = null;
      oilTex = null;
      sdfTex = null;
      sealProg = null;
      kanjiProg = null;
    };

    const priority = compact ? 'compact' : 'hero';
    if (!bypassPoolLimit) {
      releaseSlot = acquireAuraWebglSlot('aether', priority, () => {
        evicted = true;
        cleanupGl();
      });
    }

    const canUseWebgl = bypassPoolLimit || releaseSlot !== null;
    if (canUseWebgl) {
      gl = glCanvas.getContext('webgl2', {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
      });
    }

    const makeLutTex = (ctxGl: WebGL2RenderingContext, unit: number) => {
      const tex = ctxGl.createTexture();
      ctxGl.activeTexture(ctxGl.TEXTURE0 + unit);
      ctxGl.bindTexture(ctxGl.TEXTURE_2D, tex);
      ctxGl.texParameteri(ctxGl.TEXTURE_2D, ctxGl.TEXTURE_MIN_FILTER, ctxGl.LINEAR);
      ctxGl.texParameteri(ctxGl.TEXTURE_2D, ctxGl.TEXTURE_MAG_FILTER, ctxGl.LINEAR);
      ctxGl.texParameteri(ctxGl.TEXTURE_2D, ctxGl.TEXTURE_WRAP_S, ctxGl.CLAMP_TO_EDGE);
      ctxGl.texParameteri(ctxGl.TEXTURE_2D, ctxGl.TEXTURE_WRAP_T, ctxGl.CLAMP_TO_EDGE);
      return tex;
    };

    let sealLoc: Record<string, WebGLUniformLocation | null> = {};
    let kanjiLoc: Record<string, WebGLUniformLocation | null> = {};

    if (gl) {
      sealProg = linkProgram(gl, VERT_SRC, SEAL_FRAG_SRC);
      kanjiProg = linkProgram(gl, VERT_SRC, KANJI_FRAG_SRC);
      if (!sealProg || !kanjiProg) {
        cleanupGl();
      } else {
        thermalTex = makeLutTex(gl, 0);
        oilTex = makeLutTex(gl, 1);
        sdfTex = makeLutTex(gl, 2);

        const g = gl;
        const sp = sealProg;
        const kp = kanjiProg;
        sealLoc = {
          uRes: g.getUniformLocation(sp, 'uRes'),
          uTime: g.getUniformLocation(sp, 'uTime'),
          uIntensity: g.getUniformLocation(sp, 'uIntensity'),
          uSealRadius: g.getUniformLocation(sp, 'uSealRadius'),
          uShapeN: g.getUniformLocation(sp, 'uShapeN'),
          uShapeRot: g.getUniformLocation(sp, 'uShapeRot'),
          uClover: g.getUniformLocation(sp, 'uClover'),
          uRipple: g.getUniformLocation(sp, 'uRipple'),
          uShapeScale: g.getUniformLocation(sp, 'uShapeScale'),
          uCyclePhase: g.getUniformLocation(sp, 'uCyclePhase'),
          uHeatFront: g.getUniformLocation(sp, 'uHeatFront'),
          uThermalCeil: g.getUniformLocation(sp, 'uThermalCeil'),
          uCoronaStrength: g.getUniformLocation(sp, 'uCoronaStrength'),
          uHasAstralRing: g.getUniformLocation(sp, 'uHasAstralRing'),
          uHasSovereignHalo: g.getUniformLocation(sp, 'uHasSovereignHalo'),
          uHasUnderlying: g.getUniformLocation(sp, 'uHasUnderlying'),
          uPointer: g.getUniformLocation(sp, 'uPointer'),
          uSweepAge: g.getUniformLocation(sp, 'uSweepAge'),
          uThermalLut: g.getUniformLocation(sp, 'uThermalLut'),
        };
        kanjiLoc = {
          uRes: g.getUniformLocation(kp, 'uRes'),
          uTime: g.getUniformLocation(kp, 'uTime'),
          uIntensity: g.getUniformLocation(kp, 'uIntensity'),
          uSpreadPx: g.getUniformLocation(kp, 'uSpreadPx'),
          uBevelPx: g.getUniformLocation(kp, 'uBevelPx'),
          uRimGlint: g.getUniformLocation(kp, 'uRimGlint'),
          uBloomStrength: g.getUniformLocation(kp, 'uBloomStrength'),
          uFilmGrain: g.getUniformLocation(kp, 'uFilmGrain'),
          uTierNorm: g.getUniformLocation(kp, 'uTierNorm'),
          uPointer: g.getUniformLocation(kp, 'uPointer'),
          uSweepAge: g.getUniformLocation(kp, 'uSweepAge'),
          uSdfScale: g.getUniformLocation(kp, 'uSdfScale'),
          uSdfOffset: g.getUniformLocation(kp, 'uSdfOffset'),
          uSdfTex: g.getUniformLocation(kp, 'uSdfTex'),
          uOilRamp: g.getUniformLocation(kp, 'uOilRamp'),
        };
      }
    }

    // Detect software WebGL (SwiftShader) so we keep frames responsive without hogging CPU
    let isSoftwareGl = false;
    if (gl) {
      try {
        const rendererStr = String(gl.getParameter(gl.RENDERER) || '');
        if (/swiftshader|llvmpipe|software/i.test(rendererStr)) {
          isSoftwareGl = true;
        }
      } catch {
        // ignore
      }
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    propsRef.current.onAvailabilityChange?.(true);
    let lastKanjiLive = !propsRef.current.suppressKanji;
    propsRef.current.onKanjiLiveChange?.(lastKanjiLive);

    let lastThermalKey = '';
    let lastOilKey = '';
    let lastSdfKey = '';
    let cachedSdf: GlyphSdfData | null = null;
    let lastDrawMs = 0;
    const startSec = performance.now() * 0.001;
    // Slight deterministic phase offset per tier so T1..T5 strip showcases distinct morph poses immediately
    const tierPhaseOffset: Record<AuraTierKey, number> = { 1: 0.0, 2: 1.9, 3: 4.1, 4: 7.4, 5: 9.6 };

    const handleFontsLoaded = () => {
      if (disposed) return;
      globalFontRevision++;
      sdfCache.clear();
      lastSdfKey = '';
      cachedSdf = null;
      lastDrawMs = 0;
      if (reducedMotion) {
        raf = requestAnimationFrame(drawFrame);
      }
    };

    if (typeof document !== 'undefined' && 'fonts' in document && document.fonts) {
      document.fonts.ready?.then(handleFontsLoaded);
      document.fonts.addEventListener?.('loadingdone', handleFontsLoaded);
    }

    const drawFrame = (nowMs: number) => {
      if (disposed) return;
      const p = propsRef.current;

      const wantKanjiLive = !p.suppressKanji;
      if (wantKanjiLive !== lastKanjiLive) {
        lastKanjiLive = wantKanjiLive;
        p.onKanjiLiveChange?.(wantKanjiLive);
      }

      const minInterval = p.compact ? 95 : isSoftwareGl ? 55 : 16;
      if (lastDrawMs > 0 && nowMs - lastDrawMs < minInterval) {
        raf = requestAnimationFrame(drawFrame);
        return;
      }
      lastDrawMs = nowMs;

      const dpr = p.compact
        ? 1
        : Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, isSoftwareGl ? 1.25 : 1.75);
      const cw = Math.max(2, Math.round(p.width * dpr));
      const ch = Math.max(2, Math.round(p.height * dpr));

      const elapsedSec = reducedMotion
        ? tierPhaseOffset[p.tier]
        : (nowMs * 0.001 - startSec) + tierPhaseOffset[p.tier];

      // Fallback 2D path when WebGL2 context is unavailable or evicted
      if (!gl || evicted || !sealProg || !kanjiProg) {
        glCanvas.style.display = 'none';
        fbCanvas.style.display = 'block';
        if (fbCanvas.width !== cw || fbCanvas.height !== ch) {
          fbCanvas.width = cw;
          fbCanvas.height = ch;
        }
        if (kanjiCanvas.width !== cw || kanjiCanvas.height !== ch) {
          kanjiCanvas.width = cw;
          kanjiCanvas.height = ch;
        }
        const fbCtx = fbCanvas.getContext('2d');
        const kCtx = kanjiCanvas.getContext('2d');
        if (fbCtx) {
          fbCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          if (kCtx) kCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderAlchemyFallback2D(fbCtx, kCtx, p, elapsedSec);
        }
        if (!reducedMotion) raf = requestAnimationFrame(drawFrame);
        return;
      }

      fbCanvas.style.display = 'none';
      glCanvas.style.display = 'block';
      if (glCanvas.width !== cw || glCanvas.height !== ch) {
        glCanvas.width = cw;
        glCanvas.height = ch;
      }
      if (kanjiCanvas.width !== cw || kanjiCanvas.height !== ch) {
        kanjiCanvas.width = cw;
        kanjiCanvas.height = ch;
      }

      const profile = getAetherTierEvolutionProfile(p.tier);
      const shape = evalAetherSealShape(elapsedSec, p.tier, p.speed);
      const effThermalCeil = Math.max(0.18, Math.min(1.0, profile.thermalHeatCeiling * p.thermalRange));
      const effChromeSat = Math.max(0.12, Math.min(1.55, profile.chromeSaturation * p.chromeSaturation));
      const tintKey = `${p.tintColor[0].toFixed(2)},${p.tintColor[1].toFixed(2)},${p.tintColor[2].toFixed(2)},${p.tintStrength.toFixed(2)}`;

      // Upload thermal LUT texture only when parameters change
      const thermalKey = `${effThermalCeil.toFixed(3)}|${tintKey}`;
      if (thermalKey !== lastThermalKey && thermalTex) {
        lastThermalKey = thermalKey;
        const lutData = buildThermalLut(effThermalCeil, p.tintColor, p.tintStrength, 256);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, thermalTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, lutData);
      }

      // Upload oil-slick ramp texture only when parameters change
      const oilKey = `${effChromeSat.toFixed(3)}|${tintKey}`;
      if (oilKey !== lastOilKey && oilTex) {
        lastOilKey = oilKey;
        const rampData = buildOilSlickRamp(effChromeSat, p.tintColor, p.tintStrength, 256);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, oilTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, rampData);
      }

      // Upload exact-EDT Kanji SDF texture only when char, dimensions, or webfont revision change
      const sdfKey = `${p.char}|${Math.round(p.width)}x${Math.round(p.height)}|${p.compact ? 1 : 0}|f${globalFontRevision}`;
      if ((sdfKey !== lastSdfKey || !cachedSdf) && sdfTex) {
        lastSdfKey = sdfKey;
        cachedSdf = getOrBuildKanjiSdf(p.char, p.width, p.height, Boolean(p.compact));
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, sdfTex);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.R8,
          cachedSdf.size,
          cachedSdf.size,
          0,
          gl.RED,
          gl.UNSIGNED_BYTE,
          cachedSdf.bytes
        );
      }

      const sweepAge = Math.max(0, nowMs * 0.001 - sweepStartRef.current);
      const pxPtr = p.pointerRef.current.x;
      const pyPtr = p.pointerRef.current.y;

      gl.viewport(0, 0, cw, ch);
      gl.disable(gl.BLEND);

      // =======================================================================
      // PASS 2 FIRST: OIL-SLICK LIQUID-CHROME KANJI -> BLIT TO zIndex: 4 CANVAS
      // =======================================================================
      const kCtx = kanjiCanvas.getContext('2d');
      if (kCtx) {
        kCtx.setTransform(1, 0, 0, 1, 0, 0);
        kCtx.clearRect(0, 0, cw, ch);
        if (!p.suppressKanji && cachedSdf) {
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.useProgram(kanjiProg);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, oilTex);
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, sdfTex);

          gl.uniform2f(kanjiLoc.uRes, cw, ch);
          gl.uniform1f(kanjiLoc.uTime, elapsedSec * Math.max(0.0, p.speed));
          gl.uniform1f(kanjiLoc.uIntensity, p.intensity);
          gl.uniform1f(kanjiLoc.uSpreadPx, cachedSdf.spreadPx);
          gl.uniform1f(
            kanjiLoc.uBevelPx,
            (p.compact ? 3.2 : 5.6) * profile.kanjiBevelScale * p.bevelDepth
          );
          gl.uniform1f(kanjiLoc.uRimGlint, profile.rimGlintStrength * p.rimGlint);
          gl.uniform1f(kanjiLoc.uBloomStrength, profile.kanjiBloomStrength * p.rimGlint);
          gl.uniform1f(kanjiLoc.uFilmGrain, p.filmGrain);
          gl.uniform1f(kanjiLoc.uTierNorm, (p.tier - 1) / 4);
          gl.uniform2f(kanjiLoc.uPointer, pxPtr, pyPtr);
          gl.uniform1f(kanjiLoc.uSweepAge, sweepAge);
          gl.uniform2f(kanjiLoc.uSdfScale, cachedSdf.boxWidthNorm, cachedSdf.boxHeightNorm);
          gl.uniform2f(kanjiLoc.uSdfOffset, cachedSdf.offsetXNorm, cachedSdf.offsetYNorm);
          gl.uniform1i(kanjiLoc.uOilRamp, 1);
          gl.uniform1i(kanjiLoc.uSdfTex, 2);

          gl.drawArrays(gl.TRIANGLES, 0, 3);
          // Synchronously copy Pass 2 before Pass 1 clears the WebGL2 framebuffer
          kCtx.drawImage(glCanvas, 0, 0);
        }
      }

      // =======================================================================
      // PASS 1: MORPHING THERMOCHROMIC SEAL + CORONA + ASTRAL RINGS AT zIndex: 2
      // =======================================================================
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(sealProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, thermalTex);

      gl.uniform2f(sealLoc.uRes, cw, ch);
      gl.uniform1f(sealLoc.uTime, elapsedSec * Math.max(0.0, p.speed));
      gl.uniform1f(sealLoc.uIntensity, p.intensity);
      gl.uniform1f(sealLoc.uSealRadius, profile.sealRadius * p.sealScale);
      gl.uniform1f(sealLoc.uShapeN, shape.n);
      gl.uniform1f(sealLoc.uShapeRot, shape.rot);
      gl.uniform1f(sealLoc.uClover, shape.clover);
      gl.uniform1f(sealLoc.uRipple, shape.ripple);
      gl.uniform1f(sealLoc.uShapeScale, shape.scale);
      gl.uniform1f(sealLoc.uCyclePhase, shape.cyclePhase);
      gl.uniform1f(sealLoc.uHeatFront, shape.heatFront);
      gl.uniform1f(sealLoc.uThermalCeil, effThermalCeil);
      gl.uniform1f(sealLoc.uCoronaStrength, profile.coronaStrength);
      gl.uniform1f(sealLoc.uHasAstralRing, profile.hasAstralRing ? 1.0 : 0.0);
      gl.uniform1f(sealLoc.uHasSovereignHalo, profile.hasSovereignHalo ? 1.0 : 0.0);
      gl.uniform1f(sealLoc.uHasUnderlying, p.hasUnderlyingAura ? 1.0 : 0.0);
      gl.uniform2f(sealLoc.uPointer, pxPtr, pyPtr);
      gl.uniform1f(sealLoc.uSweepAge, sweepAge);
      gl.uniform1i(sealLoc.uThermalLut, 0);

      gl.drawArrays(gl.TRIANGLES, 0, 3);

      if (!reducedMotion) {
        raf = requestAnimationFrame(drawFrame);
      }
    };

    raf = requestAnimationFrame(drawFrame);

    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      if (typeof document !== 'undefined' && 'fonts' in document && document.fonts) {
        document.fonts.removeEventListener?.('loadingdone', handleFontsLoaded);
      }
      propsRef.current.onAvailabilityChange?.(false);
      propsRef.current.onKanjiLiveChange?.(false);
      cleanupGl();
      if (releaseSlot) releaseSlot();
    };
  }, [compact, bypassPoolLimit]);

  return (
    <>
      {/* Pass 1: Morphing Thermochromic Superellipse Seal + Corona + Astral Rings */}
      <canvas
        ref={sealCanvasRef}
        aria-hidden="true"
        data-testid="aether-alchemy-seal-canvas"
        data-tier={props.tier}
        style={{
          position: 'absolute',
          inset: 0,
          width,
          height,
          borderRadius,
          pointerEvents: 'none',
          zIndex: 2,
        }}
      />
      {/* Fallback 2D Seal canvas when WebGL2 is unavailable or evicted */}
      <canvas
        ref={fallbackCanvasRef}
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          width,
          height,
          borderRadius,
          pointerEvents: 'none',
          display: 'none',
          zIndex: 2,
        }}
      />
      {/* Pass 2: Exact-EDT SDF Oil-Slick Liquid-Chrome Kanji Typography */}
      <canvas
        ref={kanjiCanvasRef}
        aria-hidden="true"
        data-testid="aether-alchemy-kanji-canvas"
        style={{
          position: 'absolute',
          inset: 0,
          width,
          height,
          borderRadius,
          pointerEvents: 'none',
          zIndex: 4,
        }}
      />
    </>
  );
};
