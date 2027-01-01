import React, { useEffect, useRef } from 'react';
import type { AuraTierKey } from '../../engine/globalAuraConfigStore';
import {
  getAuroraTierEvolutionProfile,
  resolveAuroraPalette,
  sampleAuroraCurtainRibbon,
  sampleAuroraFlowStream,
  type AuroraPalette,
  type RgbNorm,
} from '../../engine/auroraBorealisMath';
import {
  acquireAuraWebglSlot,
  releaseWebgl2ContextImmediately,
} from '../../utils/webglContextPool';

// =============================================================================
// AURORA BOREALIS — HYBRID WEBGL2 VOLUMETRIC CURTAINS + CANVAS2D SILK RIBBONS
// Layer A (WebGL2, zIndex: 1):
//   Multi-plane 3D-folded Aurora Borealis curtains with sharp luminous lower
//   ionization rims (mint-emerald), tall feathery vertical geomagnetic field-line
//   striations converging subtly toward the polar zenith, delicate spectral
//   altitude transitions (emerald -> jade-teal -> arctic cyan -> upper-atmosphere
//   violet), twinkling arctic stars, and 3D tilt parallax.
//   Smoothly switches to translucent premultiplied curtains of light when stacked
//   with Sakura or other Color Auras so palettes weave harmoniously.
// Layer B (Canvas2D, zIndex: 1):
//   Weightless flowing gossamer light streams, crisp folded ionization edge glints,
//   and T5 subtle zenith resonance shimmer.
// =============================================================================

export interface AuroraBorealisCanvasProps {
  width: number;
  height: number;
  borderRadius: number;
  tier: AuraTierKey;
  /** True when another base color Aura (Sakura, Starlight, Quasar, etc.) is active underneath. */
  hasOtherColorAura: boolean;
  intensity: number;
  speed: number;
  centerClear: number;
  tintColor: readonly [number, number, number];
  tintStrength: number;
  curtainDepth: number;
  rayFineStructure: number;
  ribbonFlow: number;
  spectralShift: number;
  zenithBloom: number;
  polarStars: number;
  pointerRef: React.MutableRefObject<{ x: number; y: number; active: boolean }>;
  compact?: boolean;
  bypassPoolLimit?: boolean;
  onAvailabilityChange?: (live: boolean) => void;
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

const AURORA_FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform float uIntensity;
uniform float uCurtainDepth;
uniform float uRayFine;
uniform float uRibbonFlow;
uniform float uSpectralShift;
uniform float uZenithBloom;
uniform float uPolarStars;
uniform float uCenterClear;

uniform float uCurtainLayers;
uniform float uCurtainSpan;
uniform float uRayDetail;
uniform float uFoldComplex;
uniform float uTierSpectral;
uniform float uHasZenithCorona;
uniform float uParallaxDepth;
uniform float uHasOtherColor;
uniform vec2 uPointer;

uniform vec3 uSkyVoid;
uniform vec3 uEmerald;
uniform vec3 uTeal;
uniform vec3 uCyan;
uniform vec3 uMintEdge;
uniform vec3 uVioletCrown;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2(vec2 p) {
  float v = 0.58 * vnoise(p);
  p = mat2(0.80, -0.60, 0.60, 0.80) * p * 2.08 + vec2(13.7, 9.1);
  v += 0.42 * vnoise(p);
  return v;
}

float starField(vec2 uv, float scale, float density, float t) {
  vec2 gv = uv * scale;
  vec2 id = floor(gv);
  vec2 f = fract(gv) - 0.5;
  float h = hash21(id);
  if (h < 1.0 - density) return 0.0;
  vec2 off = vec2(hash21(id + 17.3), hash21(id + 51.9)) - 0.5;
  vec2 d = f - off * 0.65;
  float dist = length(d);
  float tw = 0.55 + 0.45 * sin(t * (1.7 + fract(h * 17.3) * 2.6) + h * 62.83);
  float core = smoothstep(0.082, 0.0, dist);
  float halo = exp(-dist * 20.0) * 0.36;
  return (core + halo) * tw;
}

void main() {
  float aspect = uRes.x / max(1.0, uRes.y);
  // Note: vUv.y = 0 at bottom, 1 at top (natural sky altitude orientation!)
  vec2 uv = vUv;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float r = length(p);

  float t = uTime * (0.28 + 0.22 * clamp(uRibbonFlow, 0.0, 1.8));
  vec2 ptr = clamp(uPointer, vec2(-1.0), vec2(1.0)) * uParallaxDepth;

  // Deep arctic midnight night sky (velvet obsidian pine-navy so glowing curtains pop dramatically)
  vec3 skyCol = mix(
    uSkyVoid * 0.42,
    uSkyVoid * 0.88 + vec3(0.002, 0.011, 0.020),
    smoothstep(0.0, 1.0, uv.y)
  );

  // Authentic geomagnetic perspective: field lines converge gently toward a distant zenith far ABOVE the card
  vec2 zenithCenter = vec2(0.5 + ptr.x * 0.04, 2.05);
  vec2 toZenith = uv - zenithCenter;
  float magTilt = toZenith.x / max(0.55, abs(toZenith.y));

  vec3 auroraAccum = vec3(0.0);
  float totalCurtainLum = 0.0;

  float activeLayers = clamp(uCurtainLayers, 1.0, 5.0);
  float foldAmt = clamp(uFoldComplex, 0.2, 1.2) * (0.58 + 0.42 * clamp(uRibbonFlow, 0.0, 1.8));
  float fineAmt = clamp(uRayDetail * uRayFine, 0.08, 1.8);
  float specAmt = clamp(uTierSpectral * uSpectralShift, 0.0, 1.7);
  float depthScale = clamp(uCurtainDepth, 0.2, 1.6);

  // Evaluate up to 5 3D-folded Borealis curtains from distant high-altitude veils to sweeping foreground arcs
  for (int idx = 0; idx < 5; idx++) {
    float fi = float(idx);
    float layerVis = smoothstep(fi - 0.15, fi + 0.55, activeLayers);
    if (layerVis <= 0.005) continue;

    float depthFrac = fi / 4.0; // 0 = distant upper veil, 1 = foreground sweeping arc
    vec2 lp = uv + ptr * (0.018 + depthFrac * 0.062);

    // Non-repeating incommensurate phases per curtain so movement stays fluid & organic
    float sp = 0.58 + depthFrac * 0.36;
    float phA = t * sp + fi * 2.37;
    float phB = t * (sp * 0.618) - fi * 1.61;
    float phC = t * (sp * 1.31) + fi * 3.17;

    // Sweeping diagonal drapery across the heavens with subtle 3D crossing depth
    float diagSlope = (mod(fi, 2.0) < 0.5 ? 0.34 : -0.26) * (0.68 + 0.32 * depthFrac);
    float xCoord = lp.x + magTilt * (0.16 + 0.08 * depthFrac);

    // Smooth domain-warped S-fold curve defining this curtain's crisp lower ionization edge
    float warpN = fbm2(vec2(xCoord * (1.45 + fi * 0.28) + phB * 0.36, fi * 2.9 + phA * 0.12));
    float sinFold =
      sin(xCoord * (2.85 + fi * 0.62) + phA + warpN * 2.1) * (0.078 + 0.044 * foldAmt) +
      cos(xCoord * (5.6 - fi * 0.48) - phB * 1.15) * (0.026 + 0.020 * foldAmt);

    // Distinct vertical altitude spacing so dark velvet sky breathes cleanly between curtains
    float baseAlt = mix(0.66, 0.18, depthFrac) + (0.5 - uCurtainSpan * 0.5) * 0.14;
    float ridgeY = baseAlt + (lp.x - 0.5) * diagSlope + sinFold;

    // Signed altitude above this curtain's lower glowing ionization edge
    float h = lp.y - ridgeY;

    // Tight crisp lower falloff + tall feathery upward geomagnetic drapery
    float rayReach = (0.20 + 0.21 * uCurtainSpan) * (0.76 + 0.34 * warpN);
    float belowMask = exp(-pow(max(0.0, -h) / 0.017, 2.0));
    float aboveMask = exp(-pow(max(0.0, h) / max(0.075, rayReach), 1.12));
    float curtainEnvelope = (h < 0.0 ? belowMask : aboveMask) * smoothstep(-0.045, 0.008, h);

    // Optical limb-brightening where the folded curtain turns tangent to our line of sight
    float foldGrad =
      cos(xCoord * (2.85 + fi * 0.62) + phA + warpN * 2.1) * 0.68 +
      sin(xCoord * (5.6 - fi * 0.48) - phB * 1.15) * 0.32;
    float limbBright = 0.34 + 0.92 * pow(abs(foldGrad), 1.55);

    // High-contrast organic substorm patches (bright glowing knots + quiet dark stretches)
    float stormRaw = fbm2(vec2(xCoord * 1.95 - phA * 0.34, fi * 4.7 + lp.y * 0.55));
    float stormPatch = pow(smoothstep(0.18, 0.84, stormRaw), 1.45);

    // Fine silky vertical geomagnetic field-line striations rising along magnetic field vectors!
    float rayU = xCoord * (21.0 + fi * 4.8) + sin(lp.y * 1.8 + phB) * 0.22;
    float fine1 = vnoise(vec2(rayU, lp.y * 1.15 - phC * 0.32));
    float fine2 = vnoise(vec2(rayU * 2.35 + 11.4, lp.y * 1.85 + phA * 0.22));
    float fine3 = vnoise(vec2(rayU * 4.1 + 3.7, lp.y * 0.85 - phB * 0.42));
    float rays = pow(clamp(fine1 * 0.52 + fine2 * 0.32 + fine3 * 0.16, 0.0, 1.0), 1.65);
    float rayMod = mix(0.55, 0.16 + 1.65 * rays, clamp(fineAmt * 0.82, 0.0, 1.0));

    // Crisp luminous lower ionization border (iconic aurora green-mint filament at h ≈ 0)
    float lowerEdge = exp(-pow(h / 0.014, 2.0))
      * (0.28 + 0.82 * stormPatch)
      * limbBright
      * (0.45 + 0.55 * clamp(uZenithBloom, 0.0, 1.6));

    // Combine volumetric density for this curtain sheet
    float density = curtainEnvelope * rayMod * limbBright * (0.14 + 0.96 * stormPatch);
    density *= layerVis * (0.50 + 0.50 * depthFrac) * (0.52 + 0.48 * depthScale);

    // Altitude-driven authentic Borealis emission spectrum:
    //   0.00..0.14: electric mint-emerald lower ionization border (atomic oxygen 557.7 nm)
    //   0.14..0.48: deep jewel northern emerald -> glacial jade-teal
    //   0.48..0.78: luminous arctic cyan-turquoise
    //   0.78..1.00: delicate high-altitude nitrogen violet-amethyst crown
    float altNorm = clamp(h / max(0.08, rayReach * 1.28), 0.0, 1.0);
    vec3 pureEmerald = mix(uEmerald, vec3(0.04, 0.84, 0.54), 0.35);
    vec3 colLow = mix(uMintEdge, pureEmerald, smoothstep(0.0, 0.14, altNorm));
    vec3 colMid = mix(colLow, uTeal, smoothstep(0.16, 0.54, altNorm));
    float cyanShift = smoothstep(0.32, 0.76, altNorm) * clamp(0.28 + 0.50 * specAmt, 0.0, 0.88);
    vec3 colHigh = mix(colMid, uCyan, cyanShift);
    float violetShift = smoothstep(0.48, 0.94, altNorm) * clamp(specAmt * 0.76, 0.0, 0.90);
    vec3 curtainCol = mix(colHigh, uVioletCrown, violetShift);

    // Add sharp jewel-emerald lower ionization border without milky whitewash
    vec3 edgeCol = mix(pureEmerald, uMintEdge, 0.56);
    vec3 layerEmission = curtainCol * density * 0.78 + edgeCol * lowerEdge * 0.52 * layerVis;
    auroraAccum += layerEmission;
    totalCurtainLum += density * 0.56 + lowerEdge * 0.44 * layerVis;
  }

  // T5 Organic Polar Substorm Crown (broad, billowing upper-atmosphere violet-cyan-emerald drapery, ZERO pinwheel spokes!)
  if (uHasZenithCorona > 0.5 && uZenithBloom > 0.05) {
    float crownX = uv.x + magTilt * 0.24;
    float crownWave = fbm2(vec2(crownX * 3.4 + t * 0.26, uv.y * 2.1 - t * 0.18));
    float crownRays = pow(vnoise(vec2(crownX * 26.0 + crownWave * 2.2, uv.y * 1.4 - t * 0.35)), 1.75);
    float crownBand = smoothstep(0.42, 0.94, uv.y) * smoothstep(0.22, 0.82, crownWave);
    float crownAmt = crownBand * (0.38 + 0.95 * crownRays) * 0.34 * clamp(uZenithBloom, 0.0, 1.6);
    vec3 crownCol = mix(
      mix(uTeal, uCyan, 0.55),
      uVioletCrown,
      smoothstep(0.56, 0.96, uv.y) * clamp(0.45 + 0.45 * specAmt, 0.0, 0.92)
    );
    auroraAccum += crownCol * crownAmt;
    totalCurtainLum += crownAmt * 0.65;
  }

  // Delicate glacial horizon glow near the card base
  float horizonGlow = exp(-uv.y * 5.8) * clamp(totalCurtainLum * 0.22, 0.0, 0.34);
  auroraAccum += mix(uEmerald, uTeal, 0.35) * horizonGlow * 0.24;

  // Crisp polar night starfield twinkling gently through the dark velvet breaks between curtains
  float starAmt = clamp(uPolarStars, 0.0, 1.6);
  float sFar = starField(p + ptr * 0.02 + vec2(0.13, 0.27), 27.0, 0.10, uTime * 0.85);
  float sNear = starField(p + ptr * 0.045 + vec2(0.67, 0.19), 16.0, 0.055, uTime * 1.15);
  float curtainOcc = clamp(1.0 - totalCurtainLum * 0.52, 0.18, 1.0);
  vec3 starCol = mix(vec3(0.84, 0.99, 1.0), uMintEdge, 0.28) * (sFar * 0.78 + sNear * 1.18) * starAmt * curtainOcc;

  // Soft dark polar sanctuary directly behind the central Kanji so lettering pops crisply
  float centerSanctuary = exp(-r * r * 10.5) * clamp(uCenterClear, 0.0, 1.0) * 0.46;

  // Compose final color with jewel-like saturation preservation
  vec3 col = skyCol + auroraAccum + starCol;
  col = mix(col, skyCol + uEmerald * 0.055, centerSanctuary);

  // Refined polar edge vignette (keeps corners deep velvet cosmos)
  float edgeVig = smoothstep(1.18, 0.22, r);
  col *= mix(0.58, 1.04, edgeVig);

  // Master intensity scaling + contrast-preserving tone mapping (prevents pastel milky desaturation!)
  float inten = clamp(uIntensity, 0.0, 2.4);
  col *= (0.36 + 0.64 * inten);
  vec3 mapped = col / (1.0 + col * 0.62);
  // Subtle chromatic vibrance lift so emerald, jade-teal, cyan & violet remain rich and jewel-toned
  float luma = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), mapped, 1.18);
  col = clamp(col, 0.0, 1.0);

  // Multi-Aura composition:
  // - Solo / with optical/material/rim Auras (Mercury/Solaris/Singularity/Aether): full polar cosmos
  // - Stacked with Sakura / Starlight / other Color Auras: pure translucent premultiplied light curtains
  //   so Sakura's pink-magenta nebula shines cleanly right through Aurora's flowing emerald curtains!
  float outAlpha = 1.0;
  if (uHasOtherColor > 0.5) {
    vec3 lightRaw = (auroraAccum + starCol * 0.65) * (0.42 + 0.58 * inten);
    vec3 lightMap = lightRaw / (1.0 + lightRaw * 0.58);
    float lightLuma = dot(lightMap, vec3(0.2126, 0.7152, 0.0722));
    lightMap = clamp(mix(vec3(lightLuma), lightMap, 1.22), 0.0, 1.0);
    float lightStrength = clamp(totalCurtainLum * 0.52 + (sFar + sNear) * 0.26, 0.0, 0.80);
    outAlpha = clamp(lightStrength * (0.64 + 0.22 * uCurtainSpan) * clamp(inten, 0.25, 1.0), 0.0, 0.80);
    col = lightMap * 1.14;
  }

  fragColor = vec4(col * outAlpha, outAlpha);
}
`;

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function rgbCss(rgb: RgbNorm, alpha: number): string {
  const r = Math.round(Math.max(0, Math.min(1, rgb[0])) * 255);
  const g = Math.round(Math.max(0, Math.min(1, rgb[1])) * 255);
  const b = Math.round(Math.max(0, Math.min(1, rgb[2])) * 255);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function mixRgb(a: RgbNorm, b: RgbNorm, t: number): RgbNorm {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

/**
 * High-craft Canvas2D Aurora Borealis fallback used on compact thumbnails under CPU software WebGL
 * or whenever WebGL2 is unavailable/evicted.
 */
function drawFallbackAuroraCurtains(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tSec: number,
  props: AuroraBorealisCanvasProps,
  palette: AuroraPalette
): void {
  const profile = getAuroraTierEvolutionProfile(props.tier);
  const inten = Math.max(0.25, Math.min(2.0, props.intensity));
  const ptr = props.pointerRef.current;
  const px = ptr.active ? ptr.x : 0;
  const py = ptr.active ? ptr.y : 0;

  if (!props.hasOtherColorAura) {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, 'rgba(1, 9, 13, 1)');
    bg.addColorStop(0.55, rgbCss(palette.skyVoidRgb, 1));
    bg.addColorStop(1, 'rgba(1, 7, 9, 1)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const layers = Math.max(1, Math.min(props.compact ? 4 : 5, profile.curtainLayers));
  const segs = props.compact ? 22 : 34;
  const specAmt = Math.min(1.4, profile.spectralShift * props.spectralShift);

  for (let l = 0; l < layers; l++) {
    const pts = sampleAuroraCurtainRibbon(
      l,
      layers,
      tSec,
      profile.foldComplexity,
      px,
      py,
      segs
    );
    const layerAlpha =
      (props.hasOtherColorAura ? 0.24 : 0.36) *
      (0.52 + 0.48 * (l / Math.max(1, layers - 1))) *
      Math.min(1.25, inten);

    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const lum = pt.luminance * pt.taper * layerAlpha;
      if (lum <= 0.018) continue;
      const sx = pt.x * w;
      const sy = pt.y * h;
      const rayH = pt.rayHeight * h * (0.72 + 0.42 * profile.curtainSpan);
      const colW = Math.max(2.6, (w / segs) * 1.9);

      const g = ctx.createLinearGradient(sx, sy + rayH * 0.10, sx, sy - rayH);
      g.addColorStop(0, rgbCss(palette.emeraldRgb, 0));
      g.addColorStop(0.11, rgbCss(palette.mintEdgeRgb, Math.min(0.75, lum * 1.1)));
      g.addColorStop(0.28, rgbCss(mixRgb(palette.emeraldRgb, palette.tealRgb, pt.spectralMix), lum * 0.92));
      g.addColorStop(0.64, rgbCss(mixRgb(palette.tealRgb, palette.cyanRgb, specAmt * 0.65), lum * 0.54));
      g.addColorStop(0.86, rgbCss(palette.violetCrownRgb, lum * 0.32 * specAmt));
      g.addColorStop(1, rgbCss(palette.violetCrownRgb, 0));

      ctx.fillStyle = g;
      ctx.fillRect(sx - colW * 0.5, sy - rayH, colW, rayH * 1.10);
    }
  }
  ctx.restore();
}

function renderAuroraOverlay2D(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tSec: number,
  props: AuroraBorealisCanvasProps,
  palette: AuroraPalette,
  needsFallbackBackdrop: boolean
): void {
  ctx.clearRect(0, 0, w, h);

  const profile = getAuroraTierEvolutionProfile(props.tier);
  const inten = Math.max(0.15, Math.min(2.2, props.intensity));
  const ptr = props.pointerRef.current;
  const px = ptr.active ? ptr.x : 0;
  const py = ptr.active ? ptr.y : 0;

  if (needsFallbackBackdrop) {
    drawFallbackAuroraCurtains(ctx, w, h, tSec, props, palette);
  }

  // 1. Delicate Rising Vertical Geomagnetic Field-Line Hairlines on Bright Curtain Fold Crests
  const fineFactor = Math.max(0, props.rayFineStructure);
  if (fineFactor > 0.08 && !props.compact) {
    const ribbonLayers = Math.min(3, Math.max(1, Math.ceil(profile.curtainLayers * 0.6)));
    const segs = 32;
    const specAmt = Math.min(1.5, profile.spectralShift * props.spectralShift);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (let l = 0; l < ribbonLayers; l++) {
      const pts = sampleAuroraCurtainRibbon(
        l + (profile.curtainLayers - ribbonLayers),
        profile.curtainLayers,
        tSec,
        profile.foldComplexity,
        px,
        py,
        segs
      );
      if (pts.length < 3) continue;

      const baseA =
        0.16 *
        Math.min(1.35, fineFactor) *
        Math.min(1.25, inten) *
        (0.50 + 0.50 * profile.rayDetail);

      for (let i = 1; i < pts.length; i += 2) {
        const b = pts[i];
        const lum = b.luminance * b.taper;
        if (lum <= 0.28) continue;

        const sx = b.x * w;
        const sy = b.y * h;
        const rayLen = b.rayHeight * h * 0.44 * (0.55 + 0.65 * lum);
        const leanX = (b.x - 0.5) * -rayLen * 0.10;
        const rayGrad = ctx.createLinearGradient(sx, sy, sx + leanX, sy - rayLen);
        rayGrad.addColorStop(0, rgbCss(palette.mintEdgeRgb, baseA * lum * 0.72));
        rayGrad.addColorStop(
          0.35,
          rgbCss(mixRgb(palette.emeraldRgb, palette.tealRgb, b.spectralMix), baseA * lum * 0.46)
        );
        rayGrad.addColorStop(
          0.74,
          rgbCss(mixRgb(palette.cyanRgb, palette.violetCrownRgb, specAmt * 0.48), baseA * lum * 0.22)
        );
        rayGrad.addColorStop(1, rgbCss(palette.violetCrownRgb, 0));
        ctx.strokeStyle = rayGrad;
        ctx.lineWidth = Math.max(0.5, w * 0.0024);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + leanX, sy - rayLen);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 2. Restrained Gossamer Boreal Light Wisps (subtle sweeping silk momentum without spaghetti clutter)
  const flowStrength = Math.max(0, props.ribbonFlow);
  if (flowStrength > 0.08) {
    const streamCount = props.compact
      ? Math.min(2, Math.max(1, Math.ceil(profile.streamCount * 0.4)))
      : Math.min(3, Math.max(1, Math.ceil(profile.streamCount * 0.6)));
    const segs = props.compact ? 14 : 24;
    const specAmt = Math.min(1.5, profile.spectralShift * props.spectralShift);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let sIdx = 0; sIdx < streamCount; sIdx++) {
      const pts = sampleAuroraFlowStream(sIdx, streamCount, tSec, px, py, segs);
      if (pts.length < 3) continue;

      const baseAlpha =
        0.095 *
        Math.min(1.4, flowStrength) *
        Math.min(1.2, inten) *
        (0.50 + 0.50 * profile.curtainSpan);

      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        const wf = (p0.widthFactor + p1.widthFactor) * 0.5;
        if (wf <= 0.03) continue;

        const sp = (p0.spectralPhase + p1.spectralPhase) * 0.5;
        const ribbonCol =
          sp < 0.52
            ? mixRgb(palette.emeraldRgb, palette.tealRgb, sp / 0.52)
            : mixRgb(
                palette.tealRgb,
                mixRgb(palette.cyanRgb, palette.violetCrownRgb, specAmt * 0.42),
                (sp - 0.52) / 0.48
              );

        // Soft gossamer silk glow
        ctx.strokeStyle = rgbCss(ribbonCol, baseAlpha * wf * 0.48);
        ctx.lineWidth = Math.max(1.2, w * 0.022 * wf);
        ctx.beginPath();
        ctx.moveTo(p0.x * w, p0.y * h);
        ctx.lineTo(p1.x * w, p1.y * h);
        ctx.stroke();

        // Ultra-fine luminous filament heart
        ctx.strokeStyle = rgbCss(palette.mintEdgeRgb, baseAlpha * wf * 0.85);
        ctx.lineWidth = Math.max(0.45, w * 0.0032 * wf);
        ctx.beginPath();
        ctx.moveTo(p0.x * w, p0.y * h);
        ctx.lineTo(p1.x * w, p1.y * h);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

let cachedIsSoftwareGl: boolean | null = null;
function detectSoftwareWebgl(gl: WebGL2RenderingContext): boolean {
  if (cachedIsSoftwareGl !== null) return cachedIsSoftwareGl;
  const rendererStr = String(gl.getParameter(gl.RENDERER) ?? '').toLowerCase();
  cachedIsSoftwareGl =
    rendererStr.includes('swiftshader') ||
    rendererStr.includes('llvmpipe') ||
    rendererStr.includes('software');
  return cachedIsSoftwareGl;
}

export const AuroraBorealisCanvas: React.FC<AuroraBorealisCanvasProps> = (props) => {
  const { width, height, borderRadius, tier, compact = false, bypassPoolLimit = false } = props;
  const webglCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    const glCanvas = webglCanvasRef.current;
    const ovCanvas = overlayCanvasRef.current;
    if (!glCanvas || !ovCanvas) return;

    let disposed = false;
    let rafId = 0;
    let timerId: number | null = null;
    let gl: WebGL2RenderingContext | null = null;
    let program: WebGLProgram | null = null;
    let vao: WebGLVertexArrayObject | null = null;
    let releaseSlot: (() => void) | null = null;
    let glLive = false;
    let isSoftwareGl = cachedIsSoftwareGl === true;

    const cleanupWebgl = () => {
      glLive = false;
      if (gl) {
        if (vao) {
          gl.deleteVertexArray(vao);
          vao = null;
        }
        if (program) {
          gl.deleteProgram(program);
          program = null;
        }
        releaseWebgl2ContextImmediately(gl);
        gl = null;
      }
      if (releaseSlot) {
        const rel = releaseSlot;
        releaseSlot = null;
        rel();
      }
    };

    // On software WebGL (headless SwiftShader), compact strip thumbnails render via our crisp Canvas2D
    // Borealis renderer so the Hero card & stacked WebGL2 shaders never contend for CPU.
    const skipWebglForCompactSw = compact && cachedIsSoftwareGl === true;
    const slotPriority = bypassPoolLimit ? 'hero' : compact ? 'compact' : 'normal';
    const acquired = skipWebglForCompactSw
      ? null
      : acquireAuraWebglSlot('aurora', slotPriority, () => {
          cleanupWebgl();
        });

    const uniforms: Record<string, WebGLUniformLocation | null> = {};

    if (acquired) {
      releaseSlot = acquired;
      const ctx = glCanvas.getContext('webgl2', {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        powerPreference: compact ? 'low-power' : 'default',
        preserveDrawingBuffer: false,
      });

      if (ctx) {
        gl = ctx;
        isSoftwareGl = detectSoftwareWebgl(gl);
        if (compact && isSoftwareGl) {
          cleanupWebgl();
        } else {
          const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
          const fs = compileShader(gl, gl.FRAGMENT_SHADER, AURORA_FRAG_SRC);
          if (vs && fs) {
            const prog = gl.createProgram();
            if (prog) {
              gl.attachShader(prog, vs);
              gl.attachShader(prog, fs);
              gl.linkProgram(prog);
              gl.deleteShader(vs);
              gl.deleteShader(fs);
              if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
                program = prog;
                vao = gl.createVertexArray();
                const names = [
                  'uRes',
                  'uTime',
                  'uIntensity',
                  'uCurtainDepth',
                  'uRayFine',
                  'uRibbonFlow',
                  'uSpectralShift',
                  'uZenithBloom',
                  'uPolarStars',
                  'uCenterClear',
                  'uCurtainLayers',
                  'uCurtainSpan',
                  'uRayDetail',
                  'uFoldComplex',
                  'uTierSpectral',
                  'uHasZenithCorona',
                  'uParallaxDepth',
                  'uHasOtherColor',
                  'uPointer',
                  'uSkyVoid',
                  'uEmerald',
                  'uTeal',
                  'uCyan',
                  'uMintEdge',
                  'uVioletCrown',
                ];
                for (const n of names) {
                  uniforms[n] = gl.getUniformLocation(prog, n);
                }
                glLive = true;
              } else {
                gl.deleteProgram(prog);
              }
            }
          } else {
            if (vs) gl.deleteShader(vs);
            if (fs) gl.deleteShader(fs);
          }
        }
      }

      if (!glLive) {
        cleanupWebgl();
      }
    }

    // Both WebGL2 and Canvas2D fallback render the full Borealis curtains cleanly.
    propsRef.current.onAvailabilityChange?.(true);

    const ovCtx = ovCanvas.getContext('2d');
    let simTime = 2.8 + propsRef.current.tier * 1.1;
    let lastPerf = performance.now();

    const scheduleNext = () => {
      if (disposed) return;
      const cur = propsRef.current;
      const sw = isSoftwareGl || cachedIsSoftwareGl === true;
      if (sw || cur.compact) {
        const delayMs = cur.compact ? (sw ? 240 : 95) : 140;
        timerId = window.setTimeout(() => {
          timerId = null;
          if (!disposed) rafId = requestAnimationFrame(frame);
        }, delayMs);
      } else {
        rafId = requestAnimationFrame(frame);
      }
    };

    const frame = (now: number) => {
      if (disposed) return;
      const cur = propsRef.current;
      const dt = Math.min(0.08, Math.max(0.001, (now - lastPerf) / 1000));
      lastPerf = now;

      const profile = getAuroraTierEvolutionProfile(cur.tier);
      simTime += dt * Math.max(0, cur.speed) * profile.tempoScale;

      const palette = resolveAuroraPalette(cur.tintColor, cur.tintStrength);
      const sw = isSoftwareGl || cachedIsSoftwareGl === true;
      const dpr = sw
        ? (cur.compact ? 0.65 : 0.85)
        : Math.min(window.devicePixelRatio || 1, cur.compact ? 1 : 1.75);
      const pw = Math.max(2, Math.round(cur.width * dpr));
      const ph = Math.max(2, Math.round(cur.height * dpr));

      let renderedWebgl = false;
      if (glLive && gl && program && vao && !gl.isContextLost()) {
        if (glCanvas.width !== pw || glCanvas.height !== ph) {
          glCanvas.width = pw;
          glCanvas.height = ph;
        }
        gl.viewport(0, 0, pw, ph);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program);
        gl.bindVertexArray(vao);

        const ptr = cur.pointerRef.current;
        gl.uniform2f(uniforms.uRes, pw, ph);
        gl.uniform1f(uniforms.uTime, simTime);
        gl.uniform1f(uniforms.uIntensity, cur.intensity);
        gl.uniform1f(uniforms.uCurtainDepth, cur.curtainDepth);
        gl.uniform1f(uniforms.uRayFine, cur.rayFineStructure);
        gl.uniform1f(uniforms.uRibbonFlow, cur.ribbonFlow);
        gl.uniform1f(uniforms.uSpectralShift, cur.spectralShift);
        gl.uniform1f(uniforms.uZenithBloom, cur.zenithBloom);
        gl.uniform1f(uniforms.uPolarStars, cur.polarStars);
        gl.uniform1f(uniforms.uCenterClear, cur.centerClear);

        gl.uniform1f(uniforms.uCurtainLayers, profile.curtainLayers);
        gl.uniform1f(uniforms.uCurtainSpan, profile.curtainSpan);
        gl.uniform1f(uniforms.uRayDetail, profile.rayDetail);
        gl.uniform1f(uniforms.uFoldComplex, profile.foldComplexity);
        gl.uniform1f(uniforms.uTierSpectral, profile.spectralShift);
        gl.uniform1f(uniforms.uHasZenithCorona, profile.hasZenithCorona ? 1.0 : 0.0);
        gl.uniform1f(uniforms.uParallaxDepth, profile.parallaxDepth);
        gl.uniform1f(uniforms.uHasOtherColor, cur.hasOtherColorAura ? 1.0 : 0.0);
        gl.uniform2f(uniforms.uPointer, ptr.active ? ptr.x : 0, ptr.active ? ptr.y : 0);

        gl.uniform3f(
          uniforms.uSkyVoid,
          palette.skyVoidRgb[0],
          palette.skyVoidRgb[1],
          palette.skyVoidRgb[2]
        );
        gl.uniform3f(
          uniforms.uEmerald,
          palette.emeraldRgb[0],
          palette.emeraldRgb[1],
          palette.emeraldRgb[2]
        );
        gl.uniform3f(uniforms.uTeal, palette.tealRgb[0], palette.tealRgb[1], palette.tealRgb[2]);
        gl.uniform3f(uniforms.uCyan, palette.cyanRgb[0], palette.cyanRgb[1], palette.cyanRgb[2]);
        gl.uniform3f(
          uniforms.uMintEdge,
          palette.mintEdgeRgb[0],
          palette.mintEdgeRgb[1],
          palette.mintEdgeRgb[2]
        );
        gl.uniform3f(
          uniforms.uVioletCrown,
          palette.violetCrownRgb[0],
          palette.violetCrownRgb[1],
          palette.violetCrownRgb[2]
        );

        gl.drawArrays(gl.TRIANGLES, 0, 3);
        renderedWebgl = true;
      }

      if (ovCtx) {
        const ovDpr = Math.min(window.devicePixelRatio || 1, cur.compact ? 1.25 : 2);
        const ow = Math.max(2, Math.round(cur.width * ovDpr));
        const oh = Math.max(2, Math.round(cur.height * ovDpr));
        if (ovCanvas.width !== ow || ovCanvas.height !== oh) {
          ovCanvas.width = ow;
          ovCanvas.height = oh;
        }
        ovCtx.save();
        ovCtx.setTransform(ovDpr, 0, 0, ovDpr, 0, 0);
        renderAuroraOverlay2D(ovCtx, cur.width, cur.height, simTime, cur, palette, !renderedWebgl);
        ovCtx.restore();
      }

      scheduleNext();
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (timerId !== null) window.clearTimeout(timerId);
      cleanupWebgl();
      propsRef.current.onAvailabilityChange?.(false);
    };
  }, [compact, bypassPoolLimit]);

  return (
    <div
      data-testid="aurora-borealis-canvas"
      data-tier={tier}
      style={{
        position: 'absolute',
        inset: 0,
        width: `${width}px`,
        height: `${height}px`,
        borderRadius: `${borderRadius}px`,
        overflow: 'hidden',
        pointerEvents: 'none',
        zIndex: 1,
      }}
    >
      <canvas
        ref={webglCanvasRef}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          display: 'block',
          pointerEvents: 'none',
        }}
      />
      <canvas
        ref={overlayCanvasRef}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          display: 'block',
          pointerEvents: 'none',
        }}
      />
    </div>
  );
};
