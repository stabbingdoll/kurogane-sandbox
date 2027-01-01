/**
 * Spectrum Tile · Louis Studios · https://louisstudios.dev/c/spectrum-tile
 * Licensed to s•••@proton.me · License LS-C1EK-Y5WA · 2026-12-30
 * License: Full access, use and distribution.
 * Every copy is traceable to its license. Terms: https://louisstudios.dev/license
 *
 * Kurogane Spectrum Aura Mixing Renderer:
 * Singleton shared offscreen WebGL1 engine (0 extra WebGL contexts per card!)
 * adapting Louis Studios Spectrum Tile's anisotropic directional light field,
 * frosted glass edge refraction, RGB prism dispersion, and pointer lens swell
 * to dynamically blend the player's earned Auras.
 */

import type { AuraMeshTintOverride, EssenceId } from './auraEssencePrototype';
import {
  buildAuraSpectrumLightField,
  SPECTRUM_EXP,
  SPECTRUM_LIGHT_COUNT,
  type SpectrumFieldEvaluation,
  type SpectrumMixerParams,
} from './spectrumAuraMath';

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision highp float;
varying vec2 vUv;

uniform vec2 uSize;
uniform vec2 uPointer;
uniform float uHover;
uniform float uPointerStrength;
uniform float uTime;
uniform float uHaze;
uniform float uKernelExp;
uniform float uSoftness;
uniform float uVibrancy;
uniform float uLuminosity;
uniform float uEdgePrism;
uniform float uCoverage;
uniform vec3 uBgCol;

uniform vec4 uSrc[${SPECTRUM_LIGHT_COUNT}];
uniform vec4 uAxis[${SPECTRUM_LIGHT_COUNT}];
uniform vec3 uCol[${SPECTRUM_LIGHT_COUNT}];

const float EXP = ${SPECTRUM_EXP.toFixed(1)};
const float BEND = 0.25;
const float LENS = 0.06;

vec3 field(vec2 p, float swell) {
  float kExp = uKernelExp;
  // Obsidian base anchor scales down as tier coverage increases
  float baseW = mix(0.42, 0.045, clamp(uCoverage, 0.0, 1.0));
  vec3 sum = uBgCol * baseW;
  float wsum = baseW;
  float totalEnergy = 0.0;

  for (int i = 0; i < ${SPECTRUM_LIGHT_COUNT}; i++) {
    vec4 s = uSrc[i];
    if (s.z <= 0.0001) continue;
    vec4 a = uAxis[i];
    vec2 d = p - s.xy;
    // Rotate into the source's anisotropic elliptical frame
    vec2 k = vec2(d.x * a.x + d.y * a.y, -d.x * a.y + d.y * a.x) / (a.zw * swell);
    float dist2 = dot(k, k);
    float w = s.z / pow(1.0 + dist2, kExp);
    sum += uCol[i] * w;
    wsum += w;
    totalEnergy += w;
  }

  vec3 col = sum / max(wsum, 0.0001);

  // Subtle depth modulation: pockets far from light cores sink gracefully toward uBgCol
  // instead of washing flat, preserving luxury dark-card drama.
  float lightPresence = 1.0 - exp(-totalEnergy * mix(1.35, 3.2, clamp(uCoverage, 0.0, 1.0)));
  col = mix(uBgCol * 1.15, col, mix(0.32, 1.0, lightPresence));
  return col;
}

float outline(vec2 q, vec2 halfSize) {
  vec2 s = abs(q) / halfSize;
  return pow(pow(s.x, EXP) + pow(s.y, EXP), 1.0 / EXP);
}

vec2 toField(vec2 p, vec2 halfSize) {
  // Normalize into card coordinates matching Louis Studios' field space
  vec2 n = p / halfSize;
  // Slightly elongate Y mapping for portrait kanji cards so elliptical sweeps feel balanced
  return vec2(n.x, n.y * 1.04);
}

void main() {
  // Flip Y so y-down matches Spectrum Tile's choreography coordinates
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 halfSize = vec2(uSize.x / uSize.y, 1.0);
  vec2 p = (uv * 2.0 - 1.0) * halfSize;

  float t = outline(p, halfSize);
  float inside = clamp(1.0 - t, 0.0, 1.0);

  // Outward superellipse normal
  vec2 s = abs(p) / halfSize;
  vec2 n = normalize(sign(p) * pow(max(s, vec2(1e-5)), vec2(EXP - 1.0)) / halfSize);

  float prism = clamp(uEdgePrism, 0.0, 1.8);
  float rimFactor = clamp(prism, 0.0, 1.25);

  // Frosted edge refraction bending (adapted from Spectrum Tile BEND & LENS)
  vec2 bendDir = n * BEND * rimFactor;
  float edge = pow(clamp(1.0 - inside / 0.13, 0.0, 1.0), 1.75) * rimFactor;
  vec2 refr = p - bendDir * edge * 0.55;

  // Pointer-responsive optical lens swell & subtle directional pull
  vec2 ptrPos = uPointer * halfSize;
  vec2 fromPtr = refr - ptrPos;
  float ptrDist2 = dot(fromPtr, fromPtr);
  float pStrength = clamp(uPointerStrength, 0.0, 1.5);
  float hover = clamp(uHover, 0.0, 1.0) * pStrength;
  float ptrLens = exp(-ptrDist2 * 2.2) * hover;
  refr -= fromPtr * (0.14 * ptrLens);

  // Soft glass diffusion swell (blendSoftness + seamHaze + pointer swell)
  float swell = 1.0 + uSoftness * 0.52 + uHaze * 0.85 + 0.18 * ptrLens;

  // Edge chromatic dispersion (subtle prism RGB split along the beveled perimeter)
  float chromaSpread = (0.008 + 0.032 * edge) * prism;
  vec2 shiftR = refr + n * chromaSpread;
  vec2 shiftB = refr - n * chromaSpread;

  vec3 cMid = field(toField(refr, halfSize), swell);
  vec3 cRed = field(toField(shiftR, halfSize), swell);
  vec3 cBlu = field(toField(shiftB, halfSize), swell);

  vec3 col = vec3(
    mix(cMid.r, cRed.r, clamp(edge * 0.75 + 0.15 * prism, 0.0, 0.85)),
    cMid.g,
    mix(cMid.b, cBlu.b, clamp(edge * 0.75 + 0.15 * prism, 0.0, 0.85))
  );

  // Interactive pointer highlight bloom (warm-neutral optical catchlight under cursor)
  float spot = exp(-ptrDist2 * 3.8) * hover * 0.20;
  col += (col * 0.55 + vec3(0.18, 0.20, 0.25)) * spot;

  // Vibrancy (chroma preservation & saturation control without muddying)
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, uVibrancy);
  col = max(col, vec3(0.0));

  // Luminosity exposure with luxury filmic highlight rolloff
  col *= uLuminosity;
  // Soft highlight compression so intense light intersections gleam like glass instead of flat clipping
  col = col / (vec3(1.0) + max(col - vec3(0.76), vec3(0.0)) * 0.62);

  // Subtle Spectrum Tile perimeter refraction glass sheen & prism-split hairline
  float bevelGlow = pow(clamp(1.0 - inside / 0.16, 0.0, 1.0), 2.3) * 0.16 * prism;
  float hairline = smoothstep(0.955, 0.992, t) * (1.0 - smoothstep(0.992, 1.01, t));
  float diagHighlight = 0.55 + 0.45 * clamp(dot(n, normalize(vec2(-0.55, -0.83))), -1.0, 1.0);
  vec3 prismTint = mix(col * 1.45 + vec3(0.16), vec3(0.95, 0.97, 1.0), 0.35);
  col += prismTint * (bevelGlow * diagHighlight + hairline * 0.22 * prism);

  // Subtle internal vignette toward corners so Kanji typography commands the focal center
  float rNorm = length(p / halfSize);
  float vig = smoothstep(0.28, 1.42, rNorm);
  col *= (1.0 - vig * 0.16);

  // Ultra-fine optical film grain to eliminate 8-bit gradient banding completely
  vec2 gSeed = gl_FragCoord.xy + fract(uTime * 0.37) * 97.0;
  float grain = fract(sin(dot(gSeed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  col += grain * (1.6 / 255.0);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

interface SpectrumGlSingleton {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  isSoftware: boolean;
  uSize: WebGLUniformLocation | null;
  uPointer: WebGLUniformLocation | null;
  uHover: WebGLUniformLocation | null;
  uPointerStrength: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  uHaze: WebGLUniformLocation | null;
  uKernelExp: WebGLUniformLocation | null;
  uSoftness: WebGLUniformLocation | null;
  uVibrancy: WebGLUniformLocation | null;
  uLuminosity: WebGLUniformLocation | null;
  uEdgePrism: WebGLUniformLocation | null;
  uCoverage: WebGLUniformLocation | null;
  uBgCol: WebGLUniformLocation | null;
  uSrc: WebGLUniformLocation | null;
  uAxis: WebGLUniformLocation | null;
  uCol: WebGLUniformLocation | null;
}

let singletonGl: SpectrumGlSingleton | null | undefined;

// Reusable scratch typed arrays so 60fps rendering produces zero GC churn
const scratchGeo = new Float32Array(78);
const scratchSrc = new Float32Array(SPECTRUM_LIGHT_COUNT * 4);
const scratchAxis = new Float32Array(SPECTRUM_LIGHT_COUNT * 4);
const scratchCol = new Float32Array(SPECTRUM_LIGHT_COUNT * 3);

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  src: string
): WebGLShader | null {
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

function getSpectrumGlSingleton(): SpectrumGlSingleton | null {
  if (singletonGl !== undefined) {
    if (singletonGl && singletonGl.gl.isContextLost()) {
      singletonGl = undefined;
    } else {
      return singletonGl;
    }
  }
  if (typeof document === 'undefined') {
    singletonGl = null;
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 176;
    canvas.height = 232;
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) {
      singletonGl = null;
      return null;
    }
    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      singletonGl = null;
      return null;
    }
    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      singletonGl = null;
      return null;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      singletonGl = null;
      return null;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );
    const aPos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    // Detect software WebGL (SwiftShader / llvmpipe) to choose ideal offscreen resolution
    let isSoftware = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = dbg
        ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '')
        : String(gl.getParameter(gl.RENDERER) ?? '');
      isSoftware = /swiftshader|llvmpipe|software|mesa offscreen|angle.*basic/i.test(renderer);
    } catch {
      isSoftware = false;
    }

    singletonGl = {
      canvas,
      gl,
      program,
      isSoftware,
      uSize: gl.getUniformLocation(program, 'uSize'),
      uPointer: gl.getUniformLocation(program, 'uPointer'),
      uHover: gl.getUniformLocation(program, 'uHover'),
      uPointerStrength: gl.getUniformLocation(program, 'uPointerStrength'),
      uTime: gl.getUniformLocation(program, 'uTime'),
      uHaze: gl.getUniformLocation(program, 'uHaze'),
      uKernelExp: gl.getUniformLocation(program, 'uKernelExp'),
      uSoftness: gl.getUniformLocation(program, 'uSoftness'),
      uVibrancy: gl.getUniformLocation(program, 'uVibrancy'),
      uLuminosity: gl.getUniformLocation(program, 'uLuminosity'),
      uEdgePrism: gl.getUniformLocation(program, 'uEdgePrism'),
      uCoverage: gl.getUniformLocation(program, 'uCoverage'),
      uBgCol: gl.getUniformLocation(program, 'uBgCol'),
      uSrc: gl.getUniformLocation(program, 'uSrc[0]'),
      uAxis: gl.getUniformLocation(program, 'uAxis[0]'),
      uCol: gl.getUniformLocation(program, 'uCol[0]'),
    };
    return singletonGl;
  } catch {
    singletonGl = null;
    return null;
  }
}

/** Graceful analytical Canvas2D fallback when WebGL1 is unavailable. */
function renderSpectrumFallback2D(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  ev: SpectrumFieldEvaluation,
  vibrancy: number
): void {
  const [br, bg, bb] = ev.bgRgb;
  ctx.fillStyle = `rgb(${Math.round(br * 255)}, ${Math.round(bg * 255)}, ${Math.round(bb * 255)})`;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < SPECTRUM_LIGHT_COUNT; i++) {
    const wt = ev.src[i * 4 + 2];
    if (wt <= 0.01) continue;
    const cx = (ev.src[i * 4] * 0.5 + 0.5) * w;
    const cy = (ev.src[i * 4 + 1] * 0.5 + 0.5) * h;
    const rx = Math.max(w * 0.14, ev.axis[i * 4 + 2] * w * 0.36);
    const ry = Math.max(h * 0.14, ev.axis[i * 4 + 3] * h * 0.36);
    const r = Math.min(255, Math.round(ev.color[i * 3] * 255 * Math.min(1.25, vibrancy)));
    const g = Math.min(255, Math.round(ev.color[i * 3 + 1] * 255 * Math.min(1.25, vibrancy)));
    const b = Math.min(255, Math.round(ev.color[i * 3 + 2] * 255 * Math.min(1.25, vibrancy)));
    const alpha = Math.min(0.68, (0.18 + Math.log1p(wt) * 0.14) * ev.effectiveLuminosity);
    const rad = Math.max(rx, ry);
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${(alpha * 0.36).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

export interface RenderSpectrumAuraFieldInput {
  tierLevels: Partial<Record<EssenceId, number>>;
  clockSec: number;
  params: SpectrumMixerParams;
  colorTintOverrides?: Partial<Record<EssenceId, AuraMeshTintOverride>>;
  disabledIds?: Partial<Record<EssenceId, boolean>>;
  pointerX: number; // -1..1
  pointerY: number; // -1..1
  hoverAmount: number; // 0..1
  globalVibrancy: number; // global prototype tuning vibrancy multiplier (0.2..1.6)
  compact?: boolean;
}

/**
 * Renders the living Spectrum Aura Mixing light field directly into Layer 1 (`targetCtx`)
 * and mirrors a clean texture copy into `meshCtx` so Mercury Anodized Plate & Kanji Font
 * reflect the moving directional light field seamlessly with zero extra WebGL contexts.
 */
export function renderSpectrumAuraFieldToCtx(
  targetCtx: CanvasRenderingContext2D,
  targetW: number,
  targetH: number,
  meshCtx: CanvasRenderingContext2D | null,
  meshW: number,
  meshH: number,
  input: RenderSpectrumAuraFieldInput
): boolean {
  const ev = buildAuraSpectrumLightField({
    tierLevels: input.tierLevels,
    clockSec: input.clockSec,
    params: input.params,
    colorTintOverrides: input.colorTintOverrides,
    disabledIds: input.disabledIds,
    scratchGeo,
    outSrc: scratchSrc,
    outAxis: scratchAxis,
    outColor: scratchCol,
  });

  if (ev.activeAuraCount === 0) return false;

  const effectiveVibrancy = Math.max(
    0.25,
    Math.min(2.0, input.params.vibrancy * (0.35 + input.globalVibrancy * 0.65))
  );

  const engine = getSpectrumGlSingleton();
  if (!engine) {
    renderSpectrumFallback2D(targetCtx, targetW, targetH, ev, effectiveVibrancy);
    if (meshCtx && meshW > 0 && meshH > 0) {
      renderSpectrumFallback2D(meshCtx, meshW, meshH, ev, effectiveVibrancy);
    }
    return true;
  }

  const { canvas, gl, program, isSoftware } = engine;
  const maxW = input.compact ? 88 : isSoftware ? 168 : 264;
  const aspect = Math.max(0.45, Math.min(2.0, targetH / Math.max(1, targetW)));
  const rw = Math.max(40, Math.min(maxW, Math.round(targetW)));
  const rh = Math.max(48, Math.round(rw * aspect));

  if (canvas.width !== rw || canvas.height !== rh) {
    canvas.width = rw;
    canvas.height = rh;
  }

  gl.viewport(0, 0, rw, rh);
  gl.useProgram(program);

  gl.uniform2f(engine.uSize, rw, rh);
  gl.uniform2f(engine.uPointer, input.pointerX, input.pointerY);
  gl.uniform1f(engine.uHover, input.hoverAmount);
  gl.uniform1f(engine.uPointerStrength, input.params.pointerInteraction);
  gl.uniform1f(engine.uTime, input.clockSec);
  gl.uniform1f(engine.uHaze, ev.seamHaze);
  gl.uniform1f(engine.uKernelExp, ev.kernelExponent);
  gl.uniform1f(engine.uSoftness, input.params.blendSoftness);
  gl.uniform1f(engine.uVibrancy, effectiveVibrancy);
  gl.uniform1f(engine.uLuminosity, ev.effectiveLuminosity);
  gl.uniform1f(engine.uEdgePrism, ev.effectiveEdgePrism);
  gl.uniform1f(engine.uCoverage, ev.coverage);
  gl.uniform3f(engine.uBgCol, ev.bgRgb[0], ev.bgRgb[1], ev.bgRgb[2]);

  gl.uniform4fv(engine.uSrc, ev.src);
  gl.uniform4fv(engine.uAxis, ev.axis);
  gl.uniform3fv(engine.uCol, ev.color);

  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  // Blit smooth optical field onto Layer 1 canvas
  targetCtx.imageSmoothingEnabled = true;
  targetCtx.imageSmoothingQuality = 'high';
  targetCtx.drawImage(canvas, 0, 0, targetW, targetH);

  // Mirror onto meshCanvasRef so Mercury Anodized Plate & Kanji Font sample live Spectrum hues
  if (meshCtx && meshW > 0 && meshH > 0) {
    meshCtx.imageSmoothingEnabled = true;
    meshCtx.imageSmoothingQuality = 'high';
    meshCtx.drawImage(canvas, 0, 0, meshW, meshH);
  }

  return true;
}
