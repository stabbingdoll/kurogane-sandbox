import React, { useEffect, useRef } from 'react';
import type { AuraTierKey } from '../../engine/globalAuraConfigStore';
import {
  evalSakuraPetalState,
  evalSakuraPetalTrail,
  getSakuraTierEvolutionProfile,
  resolveSakuraPalette,
  sampleSakuraRibbonCurve,
  type RgbNorm,
  type SakuraPalette,
} from '../../engine/sakuraNebulaMath';
import {
  acquireAuraWebglSlot,
  releaseWebgl2ContextImmediately,
} from '../../utils/webglContextPool';

// =============================================================================
// SAKURA COSMIC NEBULA — HYBRID WEBGL2 VOLUMETRIC NEBULA + CANVAS2D SILK PETALS
// Layer A (WebGL2, zIndex: 1):
//   Domain-warped multi-octave FBM rose-magenta cosmic nebula, velvety dark
//   plum dust lanes, ionized blush-pearl emission rims, organic 5-fold cosmic
//   blossom nebula heart (T2–T5), twinkling star-nursery micro-stars & 3D tilt
//   parallax. Smoothly becomes translucent celestial mist when stacked with
//   other Color Auras so palettes weave harmoniously.
// Layer B (Canvas2D, zIndex: 1):
//   Flowing tapered gossamer silk stardust currents, 3D-tumbling multi-depth
//   luminous Sakura petals with curved stardust comet wakes, rare 4-point
//   diamond star glints, and T5 sovereign celestial filigree arcs.
// =============================================================================

export interface SakuraNebulaCanvasProps {
  width: number;
  height: number;
  borderRadius: number;
  tier: AuraTierKey;
  /** True when another base color Aura (Starlight, Aurora, Quasar, etc.) is active underneath. */
  hasOtherColorAura: boolean;
  intensity: number;
  speed: number;
  centerClear: number;
  tintColor: readonly [number, number, number];
  tintStrength: number;
  nebulaDepth: number;
  mistDensity: number;
  petalDensity: number;
  trailLength: number;
  blossomBloom: number;
  starlightDust: number;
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

const NEBULA_FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform float uIntensity;
uniform float uNebulaDepth;
uniform float uMistDensity;
uniform float uBlossomBloom;
uniform float uStarlightDust;
uniform float uCenterClear;
uniform float uCoverage;
uniform float uMistComplexity;
uniform float uIonRimGlow;
uniform float uBlossomHeart;
uniform float uParallaxDepth;
uniform float uHasOtherColor;
uniform vec2 uPointer;

uniform vec3 uVoidCol;
uniform vec3 uMagentaCol;
uniform vec3 uRoseCol;
uniform vec3 uBlushCol;
uniform vec3 uPearlCol;

// Fast smooth 2D hash & value noise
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

const mat2 OCT_ROT = mat2(0.80, -0.60, 0.60, 0.80);

float fbm2(vec2 p) {
  float v = 0.56 * vnoise(p);
  p = OCT_ROT * p * 2.05 + vec2(13.1, 7.7);
  v += 0.44 * vnoise(p);
  return v;
}

float fbm3(vec2 p) {
  float v = 0.0;
  float a = 0.54;
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = OCT_ROT * p * 2.07 + vec2(11.1, 23.7);
    a *= 0.48;
  }
  return v;
}

// Ridged multifractal for glowing ionized nebula filaments & subtle dark dust veins
float ridgedFbm2(vec2 p) {
  float n1 = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
  p = OCT_ROT * p * 2.15 + vec2(5.4, 14.8);
  float n2 = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
  return n1 * n1 * 0.62 + n2 * n2 * 0.38;
}

// Twinkling astronomical micro-starfield layer
float starLayer(vec2 uv, float scale, float density, float t) {
  vec2 gv = uv * scale;
  vec2 id = floor(gv);
  vec2 f = fract(gv) - 0.5;
  float h = hash21(id);
  if (h < 1.0 - density) return 0.0;
  vec2 off = vec2(hash21(id + 13.7), hash21(id + 47.3)) - 0.5;
  vec2 d = f - off * 0.62;
  float dist = length(d);
  float twinkle = 0.52 + 0.48 * sin(t * (1.8 + fract(h * 19.3) * 2.8) + h * 62.83);
  float core = smoothstep(0.088, 0.0, dist);
  float halo = exp(-dist * 19.0) * 0.42;
  float crossSpike = 0.0;
  if (h > 1.0 - density * 0.24) {
    float sx = exp(-abs(d.y) * 62.0) * exp(-abs(d.x) * 10.5);
    float sy = exp(-abs(d.x) * 62.0) * exp(-abs(d.y) * 10.5);
    crossSpike = (sx + sy) * 0.80;
  }
  return (core + halo + crossSpike) * twinkle;
}

void main() {
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 uv = vUv;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float r = length(p);
  float angle = atan(p.y, p.x);

  float t = uTime * 0.14;
  vec2 ptr = clamp(uPointer, vec2(-1.0), vec2(1.0)) * uParallaxDepth;

  // Parallax-shifted coordinate layers (far velvet cosmos -> mid nebula -> near ionized wisps)
  vec2 pFar = p + ptr * 0.028;
  vec2 pMid = p + ptr * 0.062;
  vec2 pNear = p + ptr * 0.098;

  // Sweeping diagonal galactic nebula plane
  float cFlow = cos(0.56), sFlow = sin(0.56);
  mat2 flowRot = mat2(cFlow, -sFlow, sFlow, cFlow);
  vec2 fp = flowRot * pMid;

  // Organic dual-stage domain warping (fast 2+3 octave cascade, rich Hubble/JWST billows)
  float warpAmp = (0.72 + 0.55 * uMistComplexity) * clamp(uNebulaDepth, 0.25, 1.6);
  vec2 q = vec2(
    fbm2(fp * 2.15 + vec2(t * 0.34, -t * 0.21)),
    fbm2(fp * 2.15 + vec2(-t * 0.27 + 4.2, t * 0.31 + 1.7))
  );
  vec2 w = vec2(
    fbm3(fp * 2.55 + warpAmp * (q - 0.5) + vec2(t * 0.18 + 2.1, t * 0.24)),
    fbm3(fp * 2.55 + warpAmp * (q - 0.5) + vec2(-t * 0.22 + 7.4, -t * 0.16 + 3.9))
  );

  float cloudBase = fbm3(fp * 1.95 + warpAmp * 1.18 * (w - 0.5) + vec2(0.0, t * 0.12));
  float cloudFine = fbm2(pNear * 4.10 + warpAmp * 0.78 * (q - 0.5) - vec2(t * 0.22, -t * 0.15));

  // Diagonal galactic nebula river + dark deep-space corners so light breathes in rich contrast
  float diagRiver = exp(-pow((fp.y + 0.15 * sin(fp.x * 3.0 + t * 0.55)) * 1.85, 2.0));
  float cornerVignette = smoothstep(0.98, 0.16, r);
  float coverageEnv = mix(
    diagRiver * 0.76 + 0.10,
    0.34 + 0.62 * diagRiver + 0.16 * smoothstep(0.18, 0.62, r) * cornerVignette,
    uCoverage
  );

  // Ethereal 5-fold astronomical Blossom Nebula Halo (T2–T5: soft glowing rose-orchid arms around center)
  float blossomAmt = uBlossomHeart * clamp(uBlossomBloom, 0.0, 1.6);
  float blossomNebula = 0.0;
  float blossomRim = 0.0;
  if (blossomAmt > 0.005) {
    float swirlAngle = angle + t * 0.12 + (w.x - 0.5) * 0.62 + r * 0.52;
    float petalLobes = 0.5 + 0.5 * cos(5.0 * swirlAngle);
    float petalRadius = 0.27 + 0.18 * pow(petalLobes, 1.35);
    // Luminous rose gas petals orbiting around the central velvet kanji sanctuary
    float ringBand = exp(-pow((r - petalRadius) / (0.12 + 0.045 * w.y), 2.0));
    float outerPlume = exp(-pow((r - petalRadius * 1.38) / 0.17, 2.0)) * 0.44;
    blossomNebula = (ringBand + outerPlume) * (0.48 + 0.72 * cloudFine) * blossomAmt;
    // Gossamer blush-pearl ionized crest along the outer curved edges of each nebula lobe
    blossomRim = exp(-pow((r - petalRadius * 1.03) / 0.034, 2.0))
      * smoothstep(0.35, 0.85, cloudFine)
      * (0.42 + 0.58 * petalLobes)
      * blossomAmt;
  }

  // Sculpted volumetric gas density with preserved deep cosmic voids
  float rawNebula = smoothstep(
    0.34 - 0.08 * uCoverage,
    0.88,
    cloudBase * coverageEnv + blossomNebula * 0.28
  );
  float mistLayer = smoothstep(0.36, 0.90, cloudFine * (0.55 + 0.55 * diagRiver)) * clamp(uMistDensity, 0.1, 1.5);

  // Subtle organic dark cosmic dust veins (off-center so they carve nebula billows without blotting the kanji)
  float dustNoise = ridgedFbm2(fp * 2.65 + (w - 0.5) * 1.1 - vec2(t * 0.10, t * 0.08));
  float centerDustMask = smoothstep(0.10, 0.34, r);
  float dustCarve = smoothstep(0.56, 0.94, dustNoise)
    * centerDustMask
    * (0.22 + 0.32 * uMistComplexity)
    * clamp(uNebulaDepth, 0.2, 1.5);

  // Crisp glowing ionized emission filaments tracing gas-to-dust boundaries
  float ridgeFilaments = ridgedFbm2(pNear * 3.65 + (q - 0.5) * 1.35 + vec2(t * 0.15, -t * 0.11));
  float ionFilaments = pow(smoothstep(0.52, 0.95, ridgeFilaments), 2.0)
    * (0.35 + 0.65 * rawNebula)
    * uIonRimGlow
    * clamp(uMistDensity, 0.1, 1.5);

  // Deep velvet midnight-plum cosmos so bright rose-pearl mist, ribbons & petals pop dramatically
  vec3 deepCosmos = uVoidCol * 0.62;
  vec3 col = deepCosmos;

  // 1. Rich cosmic orchid-magenta gas body (never washes out into flat pink)
  float magentaGas = clamp(rawNebula * (0.72 + 0.34 * clamp(uNebulaDepth, 0.2, 1.6)), 0.0, 1.0);
  col = mix(col, uMagentaCol * 0.88, magentaGas * 0.84);

  // 2. Sculpted luminous sakura-rose nebula plumes & blossom clouds
  float rosePlume = clamp(
    (pow(rawNebula, 1.35) * 0.56 + mistLayer * 0.34 + blossomNebula * 0.34) * (1.0 - dustCarve * 0.55),
    0.0,
    1.05
  );
  col += uRoseCol * rosePlume * (0.44 + 0.16 * clamp(uMistDensity, 0.1, 1.5));

  // 3. Translucent blush ionization rims & 5-fold blossom nebula crests
  float blushCrest = clamp(
    ionFilaments * 0.56 + blossomRim * 0.58 + pow(clamp(mistLayer * rawNebula, 0.0, 1.0), 2.2) * 0.28,
    0.0,
    1.0
  );
  col += uBlushCol * blushCrest * 0.52;

  // 4. Razor-delicate pearl-rose stardust highlights ONLY on the sharpest ionized filament peaks
  float pearlKnots = pow(clamp(ionFilaments * 0.92 + blossomRim * 0.85, 0.0, 1.0), 2.8);
  col += uPearlCol * pearlKnots * 0.42;

  // Carve sculpted cosmic dust lanes for genuine 3D depth
  col = mix(col, deepCosmos * 0.72, dustCarve * 0.48);

  // Smooth radial velvet sanctuary behind the central Kanji (soft, never harsh dark blotch)
  float centerSanctuary = exp(-r * r * 11.5) * clamp(uCenterClear, 0.0, 1.0) * 0.38;
  col = mix(col, deepCosmos + uMagentaCol * 0.16, centerSanctuary);

  // Multi-depth star-nursery micro-stars (vivid rose-ivory & blush glints in deep space & mist)
  float starScaleAmt = clamp(uStarlightDust, 0.0, 1.6);
  float sFar = starLayer(pFar + vec2(0.17, 0.31), 24.0, 0.105 * (0.45 + 0.55 * uCoverage), uTime * 0.85);
  float sNear = starLayer(pMid + vec2(0.61, 0.14), 14.0, 0.072 * (0.42 + 0.58 * uCoverage), uTime * 1.15);
  float dustOcc = 1.0 - dustCarve * 0.45;
  col += mix(uBlushCol, uPearlCol, 0.72) * (sFar * 0.78 + sNear * 1.25) * starScaleAmt * dustOcc;

  // Refined peripheral cosmic framing vignette (keeps card edges rich velvet plum-obsidian)
  float edgeVig = smoothstep(1.12, 0.24, r);
  col *= mix(0.56, 1.04, edgeVig);

  // Subtle luminous top-left/bottom-right chromatic rim kiss at T4–T5
  float rimKiss = smoothstep(0.42, 0.82, r) * uIonRimGlow * (0.12 + 0.12 * diagRiver);
  col += uMagentaCol * rimKiss * 0.32;

  // Master intensity scaling + gentle ACES-inspired filmic shoulder to preserve rich pink/magenta hue
  float inten = clamp(uIntensity, 0.0, 2.4);
  col *= (0.38 + 0.62 * inten);
  col = (col * (2.25 * col + 0.16)) / (col * (2.10 * col + 0.95) + 0.06);

  // Multi-Aura composition:
  // - Solo / with optical/material/rim Auras (Mercury/Solaris/Singularity/Aether): rich velvety cosmos
  // - Stacked with another Color Aura (Starlight/Aurora/Quasar/etc.): translucent premultiplied mist
  float nebulaAlpha = 1.0;
  if (uHasOtherColor > 0.5) {
    float gasPresence = clamp(
      rawNebula * 0.34 + mistLayer * 0.22 + blossomNebula * 0.34 + blushCrest * 0.44 + (sFar + sNear) * 0.46,
      0.0,
      0.46
    );
    nebulaAlpha = clamp(gasPresence * (0.58 + 0.22 * uCoverage), 0.0, 0.44) * clamp(inten, 0.25, 1.0);
    col = col * 1.15;
  }

  fragColor = vec4(col * nebulaAlpha, nebulaAlpha);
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

/**
 * Draws an organic, delicately notched Sakura blossom petal path centered at (0,0),
 * aligned along the X axis with a luminous tapered base and classic cleft tip.
 */
function traceCosmicSakuraPetal(ctx: CanvasRenderingContext2D, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.moveTo(-rx * 0.92, 0);
  // Upper sweeping lobe to tip
  ctx.bezierCurveTo(-rx * 0.35, -ry * 1.08, rx * 0.52, -ry * 0.96, rx * 0.96, -ry * 0.26);
  // Signature delicate sakura cleft notch
  ctx.quadraticCurveTo(rx * 0.72, 0, rx * 0.96, ry * 0.26);
  // Lower sweeping lobe back to stem point
  ctx.bezierCurveTo(rx * 0.52, ry * 0.96, -rx * 0.35, ry * 1.08, -rx * 0.92, 0);
  ctx.closePath();
}

function drawDiamondStarGlint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
  palette: SakuraPalette
): void {
  if (alpha <= 0.02 || radius <= 0.6) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = 'lighter';

  // Soft rose-pearl bloom halo
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 2.2);
  halo.addColorStop(0, rgbCss(palette.pearlRgb, alpha * 0.85));
  halo.addColorStop(0.35, rgbCss(palette.blushRgb, alpha * 0.42));
  halo.addColorStop(0.7, rgbCss(palette.roseRgb, alpha * 0.14));
  halo.addColorStop(1, rgbCss(palette.magentaRgb, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Crisp 4-point diamond diffraction star
  const inner = radius * 0.14;
  ctx.fillStyle = rgbCss(palette.pearlRgb, alpha * 0.95);
  ctx.beginPath();
  ctx.moveTo(0, -radius * 1.45);
  ctx.quadraticCurveTo(inner, -inner, radius * 1.45, 0);
  ctx.quadraticCurveTo(inner, inner, 0, radius * 1.45);
  ctx.quadraticCurveTo(-inner, inner, -radius * 1.45, 0);
  ctx.quadraticCurveTo(-inner, -inner, 0, -radius * 1.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Rich Canvas2D cosmic nebula renderer used when WebGL2 is unavailable,
 * evicted from the pool, or on compact strip cards under CPU software WebGL.
 */
function drawFallbackNebulaBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tSec: number,
  tier: AuraTierKey,
  palette: SakuraPalette,
  hasOtherColorAura: boolean,
  intensity: number
): void {
  const profile = getSakuraTierEvolutionProfile(tier);
  const inten = Math.max(0.25, Math.min(2.0, intensity));

  if (!hasOtherColorAura) {
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.06, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    bg.addColorStop(0, rgbCss(palette.magentaRgb, 0.16 + profile.nebulaCoverage * 0.24));
    bg.addColorStop(0.55, rgbCss(palette.voidRgb, 0.94));
    bg.addColorStop(1, 'rgba(8, 2, 12, 1)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }

  // Sculpted diagonal rose-magenta nebula clouds
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const cloudCount = 3 + Math.round(profile.nebulaCoverage * 3);
  for (let i = 0; i < cloudCount; i++) {
    const phase = tSec * 0.14 + i * 1.41;
    const u = (i + 0.5) / cloudCount;
    const cx = w * (0.16 + u * 0.68 + 0.10 * Math.sin(phase));
    const cy = h * (0.78 - u * 0.56 + 0.10 * Math.cos(phase * 0.85));
    const rad = Math.max(w, h) * (0.28 + (i % 3) * 0.09);
    const col = i % 2 === 0 ? palette.magentaRgb : palette.roseRgb;
    const alpha = (hasOtherColorAura ? 0.18 : 0.30) * (0.45 + 0.55 * profile.nebulaCoverage) * Math.min(1.2, inten);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, rgbCss(palette.blushRgb, alpha * 0.68));
    g.addColorStop(0.38, rgbCss(col, alpha));
    g.addColorStop(1, rgbCss(palette.voidRgb, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle 5-fold cosmic blossom glow ring on T3–T5 compact tiles
  if (profile.blossomHeartStrength > 0.2) {
    const bAlpha = profile.blossomHeartStrength * (hasOtherColorAura ? 0.14 : 0.24) * Math.min(1.15, inten);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + tSec * 0.08;
      const bx = w * 0.5 + Math.cos(a) * w * 0.25;
      const by = h * 0.5 + Math.sin(a) * h * 0.22;
      const br = w * 0.24;
      const bg = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      bg.addColorStop(0, rgbCss(palette.blushRgb, bAlpha * 0.72));
      bg.addColorStop(0.48, rgbCss(palette.roseRgb, bAlpha * 0.45));
      bg.addColorStop(1, rgbCss(palette.magentaRgb, 0));
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function renderSakuraOverlay2D(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tSec: number,
  props: SakuraNebulaCanvasProps,
  palette: SakuraPalette,
  needsFallbackBackdrop: boolean
): void {
  ctx.clearRect(0, 0, w, h);

  const profile = getSakuraTierEvolutionProfile(props.tier);
  const inten = Math.max(0.15, Math.min(2.2, props.intensity));
  const ptr = props.pointerRef.current;
  const px = ptr.active ? ptr.x : 0;
  const py = ptr.active ? ptr.y : 0;

  if (needsFallbackBackdrop) {
    drawFallbackNebulaBackdrop(
      ctx,
      w,
      h,
      tSec,
      props.tier,
      palette,
      props.hasOtherColorAura,
      inten
    );
  }

  // 1. Delicate T5 Sovereign Blossom Celestial Filigree Arcs (fine stardust framing around edges)
  if (profile.hasSovereignFiligree && props.blossomBloom > 0.05) {
    const cx = w * 0.5 + px * w * 0.018;
    const cy = h * 0.5 + py * h * 0.018;
    const baseR = Math.min(w, h) * 0.43;
    const filigreeAlpha = Math.min(0.56, 0.30 * props.blossomBloom * inten);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 5; k++) {
      const aStart = (k / 5) * Math.PI * 2 + tSec * 0.075;
      const aSpan = 0.66;
      const rad = baseR * (0.94 + 0.06 * Math.sin(tSec * 0.45 + k * 1.3));
      // Outer gossamer rose whisper
      ctx.strokeStyle = rgbCss(palette.roseRgb, filigreeAlpha * 0.58);
      ctx.lineWidth = Math.max(1.4, w * 0.0085);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, rad, aStart, aStart + aSpan);
      ctx.stroke();

      // Inner razor-fine rose-pearl harmonic thread
      ctx.strokeStyle = rgbCss(palette.pearlRgb, filigreeAlpha * 0.95);
      ctx.lineWidth = Math.max(0.75, w * 0.003);
      ctx.beginPath();
      ctx.arc(cx, cy, rad, aStart + 0.05, aStart + aSpan - 0.05);
      ctx.stroke();

      // Sparkling diamond star node at arc midpoint
      const midA = aStart + aSpan * 0.5;
      const nx = cx + Math.cos(midA) * rad;
      const ny = cy + Math.sin(midA) * rad;
      drawDiamondStarGlint(ctx, nx, ny, Math.max(2.4, w * 0.016), filigreeAlpha * 1.35, palette);
    }
    ctx.restore();
  }

  // 2. Flowing Silk Stardust Current Ribbons (sweeping calligraphy-like cosmic streams)
  const ribbonStrength = Math.max(0, props.trailLength);
  if (ribbonStrength > 0.04) {
    const ribbonCount = props.compact
      ? Math.max(1, Math.min(3, profile.ribbonCount))
      : profile.ribbonCount;
    const segs = props.compact ? 12 : 22;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let rIdx = 0; rIdx < ribbonCount; rIdx++) {
      const pts = sampleSakuraRibbonCurve(rIdx, ribbonCount, tSec, px, py, segs);
      if (pts.length < 3) continue;

      const isAccent = rIdx % 2 === 1;
      const baseAlpha =
        (isAccent ? 0.24 : 0.19) *
        Math.min(1.45, ribbonStrength) *
        Math.min(1.3, inten) *
        (0.55 + 0.45 * profile.nebulaCoverage);

      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        const wf = (p0.widthFactor + p1.widthFactor) * 0.5;
        if (wf <= 0.02) continue;

        ctx.strokeStyle = rgbCss(
          isAccent ? palette.roseRgb : palette.magentaRgb,
          baseAlpha * wf * 0.62
        );
        ctx.lineWidth = Math.max(1.5, w * 0.030 * wf);
        ctx.beginPath();
        ctx.moveTo(p0.x * w, p0.y * h);
        ctx.lineTo(p1.x * w, p1.y * h);
        ctx.stroke();

        // Gossamer luminous blush-pearl inner silk filament
        ctx.strokeStyle = rgbCss(palette.pearlRgb, baseAlpha * wf * 0.96);
        ctx.lineWidth = Math.max(0.65, w * 0.0058 * wf);
        ctx.beginPath();
        ctx.moveTo(p0.x * w, p0.y * h);
        ctx.lineTo(p1.x * w, p1.y * h);
        ctx.stroke();
      }

      // Delicate stardust motes clinging along each silk current
      if (!props.compact && props.starlightDust > 0.15) {
        for (let m = 2; m < pts.length - 1; m += 4) {
          const mp = pts[m];
          const twinkle = 0.42 + 0.58 * Math.sin(tSec * 2.4 + rIdx * 3.1 + m * 1.7);
          const mAlpha = baseAlpha * 2.1 * mp.widthFactor * twinkle * Math.min(1.3, props.starlightDust);
          if (mAlpha > 0.04) {
            ctx.fillStyle = rgbCss(palette.pearlRgb, Math.min(0.92, mAlpha));
            ctx.beginPath();
            ctx.arc(mp.x * w, mp.y * h, Math.max(0.9, w * 0.0046 * mp.widthFactor), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
    ctx.restore();
  }

  // 3. Multi-Depth Luminous 3D-Tumbling Sakura Petals + Curved Comet Stardust Wakes
  const petalFactor = Math.max(0, props.petalDensity);
  if (petalFactor > 0.03) {
    const rawCount = Math.round(profile.petalCount * Math.min(1.5, petalFactor));
    const count = props.compact ? Math.min(9, Math.max(3, Math.round(rawCount * 0.5))) : Math.min(34, rawCount);

    const states = [];
    for (let i = 0; i < count; i++) {
      states.push(evalSakuraPetalState(i, tSec, props.tier, px, py));
    }
    states.sort((a, b) => a.depth - b.depth);

    for (const st of states) {
      if (st.alpha <= 0.02) continue;
      const sx = st.x * w;
      const sy = st.y * h;
      const rx = Math.max(2.6, st.sizeNorm * w * 1.22 * (0.85 + 0.28 * Math.min(1.3, inten)));
      const ry = rx * 0.62;
      const pAlpha = Math.min(0.98, st.alpha * Math.min(1.35, inten) * (0.76 + 0.28 * petalFactor));

      // Curved gossamer stardust comet trail behind mid & near petals
      if (st.depth >= 0.30 && ribbonStrength > 0.08) {
        const trailPts = evalSakuraPetalTrail(
          st.index,
          tSec,
          props.tier,
          ribbonStrength,
          px,
          py,
          props.compact ? 4 : 7
        );
        if (trailPts.length >= 2) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.lineCap = 'round';
          for (let j = 1; j < trailPts.length; j++) {
            const a = trailPts[j - 1];
            const b = trailPts[j];
            const fade = Math.pow(1 - b.t, 1.45);
            const tAlpha = pAlpha * 0.52 * fade * (0.48 + 0.52 * st.depth);
            if (tAlpha <= 0.01) continue;
            ctx.strokeStyle = rgbCss(
              st.warmth > 0.45 ? palette.pearlRgb : palette.blushRgb,
              tAlpha
            );
            ctx.lineWidth = Math.max(0.65, rx * 0.22 * fade);
            ctx.beginPath();
            ctx.moveTo(a.x * w, a.y * h);
            ctx.lineTo(b.x * w, b.y * h);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(st.rot);

      if (st.depth < 0.34) {
        // Far depth layer: dreamy misty rose-magenta cosmic bokeh petal
        ctx.globalCompositeOperation = 'screen';
        const bokehR = rx * 1.65;
        const bg = ctx.createRadialGradient(0, 0, 0, 0, 0, bokehR);
        bg.addColorStop(0, rgbCss(palette.blushRgb, pAlpha * 0.46));
        bg.addColorStop(0.5, rgbCss(palette.roseRgb, pAlpha * 0.26));
        bg.addColorStop(1, rgbCss(palette.magentaRgb, 0));
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(0, 0, bokehR, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Mid & near layers: crisp translucent luminous silk petal with 3D tumble foreshortening
        ctx.globalCompositeOperation = 'lighter';
        const auraR = rx * 1.55;
        const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, auraR);
        glow.addColorStop(0, rgbCss(palette.pearlRgb, pAlpha * 0.32));
        glow.addColorStop(0.5, rgbCss(palette.roseRgb, pAlpha * 0.16));
        glow.addColorStop(1, rgbCss(palette.magentaRgb, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, auraR, 0, Math.PI * 2);
        ctx.fill();

        // Apply 3D tumbling foreshortening
        ctx.scale(1, st.tumbleScale);
        ctx.globalCompositeOperation = 'source-over';
        traceCosmicSakuraPetal(ctx, rx, ry);

        const bodyGrad = ctx.createLinearGradient(-rx, -ry * 0.3, rx, ry * 0.3);
        const edgeCol = st.warmth > 0.5 ? palette.roseRgb : palette.magentaRgb;
        bodyGrad.addColorStop(0, rgbCss(palette.pearlRgb, pAlpha * 0.96));
        bodyGrad.addColorStop(0.45, rgbCss(palette.blushRgb, pAlpha * 0.92));
        bodyGrad.addColorStop(1, rgbCss(edgeCol, pAlpha * 0.84));
        ctx.fillStyle = bodyGrad;
        ctx.fill();

        // Luminous sunlit rim & delicate pearl center vein on foreground petals
        if (st.depth >= 0.58) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = rgbCss(palette.pearlRgb, pAlpha * 0.72);
          ctx.lineWidth = Math.max(0.6, rx * 0.09);
          ctx.stroke();

          ctx.strokeStyle = rgbCss(palette.pearlRgb, pAlpha * 0.48);
          ctx.lineWidth = Math.max(0.45, rx * 0.06);
          ctx.beginPath();
          ctx.moveTo(-rx * 0.68, 0);
          ctx.lineTo(rx * 0.38, 0);
          ctx.stroke();
        }
      }

      ctx.restore();
    }
  }

  // 4. Rare 4-Point Astronomical Diamond Star Glints (T3–T5 prestige sparkle)
  if (!props.compact && props.tier >= 3 && props.starlightDust > 0.15) {
    const glintCount = props.tier === 3 ? 3 : props.tier === 4 ? 5 : 8;
    const starScale = Math.min(1.4, props.starlightDust) * Math.min(1.25, inten);
    for (let g = 0; g < glintCount; g++) {
      const angle = (g / glintCount) * Math.PI * 2 + 0.42 + Math.sin(g * 2.1) * 0.25;
      const radFrac = 0.32 + (g % 3) * 0.085;
      const gx = w * (0.5 + Math.cos(angle) * radFrac * 1.12 + px * 0.045);
      const gy = h * (0.5 + Math.sin(angle) * radFrac * 1.18 + py * 0.045);
      const pulse = Math.pow(0.5 + 0.5 * Math.sin(tSec * (1.25 + (g % 3) * 0.45) + g * 2.3), 2.0);
      const gRad = Math.max(2.8, w * (0.016 + (g % 2) * 0.008) * (0.68 + 0.52 * pulse));
      drawDiamondStarGlint(ctx, gx, gy, gRad, pulse * 0.82 * starScale, palette);
    }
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

export const SakuraNebulaCanvas: React.FC<SakuraNebulaCanvasProps> = (props) => {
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

    // On software WebGL (headless SwiftShader), compact strip thumbnails use the fast Canvas2D nebula
    // so the Hero card & stacked WebGL2 shaders (Mercury/Solaris/Singularity) never contend for CPU.
    const skipWebglForCompactSw = compact && cachedIsSoftwareGl === true;
    const slotPriority = bypassPoolLimit ? 'hero' : compact ? 'compact' : 'normal';
    const acquired = skipWebglForCompactSw
      ? null
      : acquireAuraWebglSlot('sakura', slotPriority, () => {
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
        // If this compact card just discovered software WebGL, immediately release its WebGL2 context
        // and use the crisp Canvas2D nebula renderer instead!
        if (compact && isSoftwareGl) {
          cleanupWebgl();
        } else {
          const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
          const fs = compileShader(gl, gl.FRAGMENT_SHADER, NEBULA_FRAG_SRC);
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
                  'uNebulaDepth',
                  'uMistDensity',
                  'uBlossomBloom',
                  'uStarlightDust',
                  'uCenterClear',
                  'uCoverage',
                  'uMistComplexity',
                  'uIonRimGlow',
                  'uBlossomHeart',
                  'uParallaxDepth',
                  'uHasOtherColor',
                  'uPointer',
                  'uVoidCol',
                  'uMagentaCol',
                  'uRoseCol',
                  'uBlushCol',
                  'uPearlCol',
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

    // Always report live=true because both WebGL2 and Canvas2D fallback render the full Cosmic Nebula!
    propsRef.current.onAvailabilityChange?.(true);

    const ovCtx = ovCanvas.getContext('2d');
    let simTime = 3.6 + propsRef.current.tier * 1.15;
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

      const profile = getSakuraTierEvolutionProfile(cur.tier);
      simTime += dt * Math.max(0, cur.speed) * profile.tempoScale;

      const palette = resolveSakuraPalette(cur.tintColor, cur.tintStrength);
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
        gl.uniform1f(uniforms.uNebulaDepth, cur.nebulaDepth);
        gl.uniform1f(uniforms.uMistDensity, cur.mistDensity);
        gl.uniform1f(uniforms.uBlossomBloom, cur.blossomBloom);
        gl.uniform1f(uniforms.uStarlightDust, cur.starlightDust);
        gl.uniform1f(uniforms.uCenterClear, cur.centerClear);
        gl.uniform1f(uniforms.uCoverage, profile.nebulaCoverage);
        gl.uniform1f(uniforms.uMistComplexity, profile.mistComplexity);
        gl.uniform1f(uniforms.uIonRimGlow, profile.ionRimGlow);
        gl.uniform1f(uniforms.uBlossomHeart, profile.blossomHeartStrength);
        gl.uniform1f(uniforms.uParallaxDepth, profile.parallaxDepth);
        gl.uniform1f(uniforms.uHasOtherColor, cur.hasOtherColorAura ? 1.0 : 0.0);
        gl.uniform2f(uniforms.uPointer, ptr.active ? ptr.x : 0, ptr.active ? ptr.y : 0);

        gl.uniform3f(uniforms.uVoidCol, palette.voidRgb[0], palette.voidRgb[1], palette.voidRgb[2]);
        gl.uniform3f(
          uniforms.uMagentaCol,
          palette.magentaRgb[0],
          palette.magentaRgb[1],
          palette.magentaRgb[2]
        );
        gl.uniform3f(uniforms.uRoseCol, palette.roseRgb[0], palette.roseRgb[1], palette.roseRgb[2]);
        gl.uniform3f(
          uniforms.uBlushCol,
          palette.blushRgb[0],
          palette.blushRgb[1],
          palette.blushRgb[2]
        );
        gl.uniform3f(
          uniforms.uPearlCol,
          palette.pearlRgb[0],
          palette.pearlRgb[1],
          palette.pearlRgb[2]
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
        renderSakuraOverlay2D(ovCtx, cur.width, cur.height, simTime, cur, palette, !renderedWebgl);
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
      data-testid="sakura-nebula-canvas"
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
