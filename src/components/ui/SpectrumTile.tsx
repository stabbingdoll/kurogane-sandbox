"use client"

/**
 * Spectrum Tile · Louis Studios · https://louisstudios.dev/c/spectrum-tile
 * Licensed to s•••@proton.me · License LS-C1EK-Y5WA · 2026-12-30
 * License: Full access, use and distribution.
 * Every copy is traceable to its license. Terms: https://louisstudios.dev/license
 */

import * as React from "react"
import {
  SPECTRUM_EXP,
  SPECTRUM_KEY_GEO,
  SPECTRUM_KEY_SPILL,
  SPECTRUM_KEY_TIMES,
  SPECTRUM_KEYS,
  SPECTRUM_LIGHT_COUNT,
  SPECTRUM_LOOP_SEC,
  SPECTRUM_REF_ASPECT,
  SPECTRUM_SEAM,
  sampleSpectrumTrack,
  seamForSpectrumTrack,
  stepCriticallyDampedSpring,
  type SpectrumSpring,
} from "../../engine/spectrumAuraMath"

/** One colour phase of the journey: the backdrop and the colours of the light sources. */
export interface SpectrumPhase {
  /** Flat backdrop colour behind the tile. Any CSS colour. */
  background: string
  /** Colours of the light sources, in source order. Any CSS colour. A shorter list repeats. */
  lights: string[]
  /** Where the phase sits in the loop, 0..1. Phases without one are spread evenly. */
  at?: number
}

export interface SpectrumTileProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Content on top of the tile, centred. */
  children?: React.ReactNode
  /** Tile width in px. */
  width?: number
  /** Tile height in px. Any aspect works; the light layout stretches with it. */
  height?: number
  /** Playback speed. 1 = the whole colour journey every 17 s. 0 holds the teal still frame. */
  speed?: number
  /**
   * The keyframed colour phases. Each phase is a backdrop plus the colours of the light
   * sources; the light keeps its choreography and takes on these colours along the loop.
   */
  palette?: SpectrumPhase[]
  /** The pointer draws the light toward itself while it is over the tile. */
  interactive?: boolean
  /**
   * `"bleed"` fills the element with the cycling backdrop and centres the tile in it (size the
   * element with className or style). `"transparent"` draws only the tile and its glow.
   */
  background?: "bleed" | "transparent"
  /** Accessible name. Without children the tile is announced as an image with this label. */
  label?: string
}

const LOOP = SPECTRUM_LOOP_SEC
const KEY_TIMES = SPECTRUM_KEY_TIMES
const KEY_GEO = SPECTRUM_KEY_GEO
const KEY_SPILL = SPECTRUM_KEY_SPILL
const N = SPECTRUM_LIGHT_COUNT
const KEYS = SPECTRUM_KEYS
const TAU = Math.PI * 2
const EXP = SPECTRUM_EXP
const REF_ASPECT = SPECTRUM_REF_ASPECT
const BEND = 0.25
const LENS = 0.06
const SPREAD = 0.6
const PAD = 0.32
const STILL_AT = 5.5

/**
 * The reference journey, one phase per keyframe: indigo, plum, crimson, hot pink, pale pink,
 * cream, olive and khaki, pale mint and grey-blue backdrops, with 12 light colours each.
 */
// prettier-ignore
export const SPECTRUM_PALETTE: SpectrumPhase[] = [
  { at: 0, background: "#1c0cff", lights: ["#e6e3f9", "#e23836", "#ffdcfb", "#404834", "#ff95a2", "#424040", "#5f1b00", "#c8353f", "#582300", "#7ed7ff", "#c0dae6", "#00a4ff"] },
  { at: .055, background: "#3f13a5", lights: ["#dbebff", "#d13836", "#ece5ff", "#545548", "#ffbaff", "#2f2925", "#4a1515", "#c33331", "#461c14", "#4be1ff", "#dee1e0", "#0099ff"] },
  { at: .147, background: "#c62550", lights: ["#60fbff", "#e33a1d", "#ecebff", "#985546", "#a9c9ff", "#443930", "#a12800", "#cb493d", "#00000a", "#33eaf3", "#c0d2e9", "#009dff"] },
  { at: .221, background: "#ff9fce", lights: ["#4bfaff", "#e01300", "#ffdaff", "#a84229", "#008fdc", "#503b31", "#de2c38", "#d43d50", "#6400af", "#00ffff", "#dbdceb", "#2e5e50"] },
  { at: .332, background: "#6a6039", lights: ["#f4fcff", "#b90000", "#ffdbe9", "#9f000c", "#00d9fb", "#49404c", "#5d6b7c", "#a50000", "#84876a", "#0ae8ff", "#d2d8eb", "#2bffbc"] },
  { at: .479, background: "#d8e2c3", lights: ["#000000", "#4a476f", "#1f3a35", "#d7edd9", "#35d1d3", "#464686", "#d1aae0", "#b7d5eb", "#e5e0ba", "#004072", "#8acfee", "#33ffdc"] },
  { at: .608, background: "#aab7b1", lights: ["#3fd9cc", "#0e0000", "#382d00", "#00ffac", "#32d4c2", "#405689", "#ce54c8", "#003cc4", "#92af7c", "#272b00", "#002fda", "#29f2ff"] },
  { at: .755, background: "#473226", lights: ["#38a6ac", "#4d1a4f", "#361f49", "#3a1a1f", "#36ffe4", "#3b3119", "#ab4262", "#3a846f", "#18240d", "#33291a", "#160000", "#329ad5"] },
  { at: .903, background: "#3e3a36", lights: ["#3178ff", "#f7bbeb", "#de0028", "#b10000", "#31d2ff", "#582407", "#391d22", "#b20000", "#8b150e", "#1c4e27", "#a90020", "#2da6ff"] },
]

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform vec4 uBox;
uniform vec4 uSrc[${N}];
uniform vec4 uAxis[${N}];
uniform vec3 uColor[${N}];
uniform vec3 uBg;
uniform vec4 uSpill;
uniform vec3 uShadow;
uniform vec3 uPointer;
uniform float uSeed;
uniform float uHaze;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

vec3 field(vec2 q, float blur) {
  vec2 dp = q - uPointer.xy;
  q -= uPointer.xy * uPointer.z * 0.18 + dp * uPointer.z * 0.4 * exp(-dot(dp, dp) / 0.4);
  vec3 acc = vec3(0.0);
  float sum = 0.0;
  float b2 = blur * blur + uHaze * uHaze;
  for (int i = 0; i < ${N}; i++) {
    vec2 d = q - uSrc[i].xy;
    vec4 ax = uAxis[i];
    vec2 r = sqrt(ax.zw * ax.zw + b2);
    vec2 k = vec2(d.x * ax.x + d.y * ax.y, d.y * ax.x - d.x * ax.y) / r;
    float s = 1.0 + dot(k, k);
    float w = uSrc[i].z * (ax.z * ax.w) / (r.x * r.y) / (s * s * s);
    acc += w * uColor[i];
    sum += w;
  }
  return acc / max(sum, 1e-6);
}

float outline(vec2 d, out vec2 nrm) {
  vec2 u = max(abs(d) / uBox.zw, vec2(1e-4));
  float f = pow(pow(u.x, ${EXP.toFixed(2)}) + pow(u.y, ${EXP.toFixed(2)}), ${(1 / EXP).toFixed(6)});
  vec2 g = pow(u / f, vec2(${(EXP - 1).toFixed(2)})) / uBox.zw * sign(d);
  float gl = max(length(g), 1e-9);
  nrm = g / gl;
  return (f - 1.0) / gl;
}

float bloom(vec3 c, float od, float mu) {
  return min(1.0, uSpill.x * exp(-od / mu) * pow(max(max(c.r, c.g), max(c.b, 1e-4)), uSpill.z));
}

vec2 toField(vec2 d) { return d / uBox.z * vec2(1.0, ${REF_ASPECT.toFixed(3)} * uBox.z / uBox.w); }

vec4 shade(vec2 d) {
  vec2 nrm;
  float dist = outline(d, nrm);
  float cover = clamp(0.5 - dist, 0.0, 1.0);
  vec3 inner = vec3(0.0);
  vec4 outer = vec4(0.0);
  if (cover > 0.0) {
    float e = max(-dist, 0.0) / uBox.z;
    inner = field(toField(d) + nrm * ${BEND.toFixed(3)} * exp(-e / ${LENS.toFixed(3)}), 0.0);
  }
  if (cover < 1.0) {
    float od = max(dist, 0.0) / uBox.z;
    vec3 lit = vec3(0.0);
    float w = 0.0, sh = 0.0;
    if (od < 7.0 * max(uSpill.y, uShadow.y)) {
      float side = nrm.x * nrm.x;
      float reach = uShadow.z * (1.0 - side);
      lit = field(toField(d - nrm * dist * (1.0 - reach)) + nrm * ${BEND.toFixed(3)}, ${SPREAD.toFixed(2)} * od);
      w = bloom(lit, od, uSpill.y * (1.0 - 0.75 * side));
      sh = uShadow.x * exp(-od / uShadow.y) * (1.0 - bloom(lit, 0.0, 1.0));
    }
    outer = uSpill.w > 0.5
      ? vec4(mix(uBg, lit, w) * (1.0 - sh), 1.0)
      : vec4(lit * w / max(w + sh - w * sh, 1e-4), w + sh - w * sh);
  }
  return mix(outer, vec4(inner, 1.0), cover);
}

void main() {
  vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 d = fc - uBox.xy;
  vec2 nrm;
  float dist = outline(d, nrm);
  float W = uBox.z;
  vec4 base = shade(d);
  vec3 col = base.rgb;
  float fr = 0.008 * W;
  if (abs(dist) < fr * 2.5 + 2.0) {
    col = vec3(shade(d - nrm * fr).r, col.g, shade(d + nrm * fr * 0.6).b);
    float keep = 1.0 - 0.8 * bloom(field(toField(d - nrm * dist) + nrm * ${BEND.toFixed(3)}, 0.0), 0.0, 1.0);
    float warm = smoothstep(0.08, 0.4, dot(uBg, vec3(0.3, 0.59, 0.11)));
    float lw = max(0.0035 * W, 0.7) * (1.0 + 0.6 * warm);
    float core = exp(-pow((dist + 0.4 * lw) / (0.8 * lw), 2.0));
    float blue = exp(-pow((dist + 2.0 * lw) / (1.2 * lw), 2.0));
    float red = exp(-pow((dist - 1.3 * lw) / (1.1 * lw), 2.0));
    float shadow = exp(-pow((dist - 1.4 * lw) / lw, 2.0));
    vec3 hair = mix(vec3(0.30, 0.66, 0.74), vec3(0.18, 0.38, 0.26), warm) * core
      + vec3(0.06, 0.14, 0.46) * blue * (0.4 + 0.6 * warm) + vec3(0.72, 0.22, 0.26) * red * warm;
    col = (col + hair * keep) * (1.0 - 0.35 * shadow * (1.0 - warm) * keep);
  }
  col += (hash(fc + uSeed) - 0.5) * (3.0 / 255.0);
  col = clamp(col, 0.0, 1.0);
  float edge = min(min(fc.x, uRes.x - fc.x), min(fc.y, uRes.y - fc.y)) / (0.12 * W);
  gl_FragColor = vec4(col, uSpill.w > 0.5 ? 1.0 : base.a * clamp(edge, 0.0, 1.0));
}
`

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!
  gl.shaderSource(s, src)
  gl.compileShader(s)
  return s
}

function readColor(css: string, ctx: CanvasRenderingContext2D | null): [number, number, number] {
  const hex = css.trim().match(/^#([\da-f]{3}|[\da-f]{6})$/i)
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].replace(/./g, "$&$&") : hex[1]
    return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]
  }
  if (!ctx) return [0.5, 0.5, 0.5]
  ctx.clearRect(0, 0, 1, 1)
  ctx.fillStyle = "#000"
  ctx.fillStyle = css
  ctx.fillRect(0, 0, 1, 1)
  const p = ctx.getImageData(0, 0, 1, 1).data
  return [p[0] / 255, p[1] / 255, p[2] / 255]
}

function colourTrack(palette: SpectrumPhase[], ctx: CanvasRenderingContext2D | null) {
  const n = palette.length
  const at = palette.map((p, i) => (p.at ?? i / n) * LOOP)
  const rgb = palette.map((p) => [p.background, ...Array.from({ length: N }, (_, i) => p.lights[i % p.lights.length] || "#888")].map((c) => readColor(c, ctx)))
  const out: number[][] = []
  for (let k = 0; k < KEYS; k++) {
    const t = KEY_TIMES[k]
    let j = n - 1
    for (let i = 0; i < n; i++) if (at[i] <= t) j = i
    const j2 = (j + 1) % n
    const t1 = at[j] > t ? at[j] - LOOP : at[j]
    const t2 = j2 === 0 || at[j2] <= t1 ? at[j2] + LOOP : at[j2]
    const f = n === 1 ? 0 : Math.min(1, Math.max(0, (t - t1) / Math.max(t2 - t1, 1e-6)))
    const row: number[] = []
    for (let c = 0; c <= N; c++) for (let ch = 0; ch < 3; ch++) row.push(rgb[j][c][ch] * (1 - f) + rgb[j2][c][ch] * f)
    out.push(row)
  }
  return out
}

function outlinePath(w: number, h: number) {
  const a = w / 2
  const b = h / 2
  const pts: string[] = []
  for (let i = 0; i < 96; i++) {
    const th = (i / 96) * TAU
    const c = Math.cos(th)
    const s = Math.sin(th)
    const x = a + a * Math.sign(c) * Math.pow(Math.abs(c), 2 / EXP)
    const y = b + b * Math.sign(s) * Math.pow(Math.abs(s), 2 / EXP)
    pts.push(`${x.toFixed(2)} ${y.toFixed(2)}`)
  }
  return `path("M${pts.join("L")}Z")`
}

/** A frosted squircle of blurred, refracted light that drifts through a full colour spectrum. */
export function SpectrumTile({
  children,
  width = 300,
  height = 379,
  speed = 1,
  palette = SPECTRUM_PALETTE,
  interactive = true,
  background = "bleed",
  label = "Spectrum tile",
  className,
  style,
  onPointerMove,
  onPointerLeave,
  ...props
}: SpectrumTileProps) {
  const rootRef = React.useRef<HTMLDivElement>(null)
  const canvasRef = React.useRef<HTMLCanvasElement>(null)
  const [fallback, setFallback] = React.useState(false)
  const pointer = React.useRef({ x: 0, y: 0, on: 0 })
  const kick = React.useRef<() => void>(() => {})
  const bleed = background === "bleed"
  const paletteKey = palette.map((p) => `${p.at ?? ""}:${p.background}:${p.lights.join(",")}`).join("|")

  React.useEffect(() => {
    const canvas = canvasRef.current
    const root = rootRef.current
    if (!canvas || !root) return
    const gl = canvas.getContext("webgl", { premultipliedAlpha: false, alpha: true, antialias: false })
    if (!gl) {
      setFallback(true)
      return
    }

    const prog = gl.createProgram()!
    const vs = compile(gl, gl.VERTEX_SHADER, VERT)
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      setFallback(true)
      return
    }
    gl.useProgram(prog)

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, "aPos")
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

    const u = (n: string) => gl.getUniformLocation(prog, n)
    const uRes = u("uRes"), uBox = u("uBox"), uSrc = u("uSrc"), uAxis = u("uAxis"), uColor = u("uColor")
    const uHaze = u("uHaze"), uBg = u("uBg"), uSpill = u("uSpill"), uShadow = u("uShadow"), uPointer = u("uPointer"), uSeed = u("uSeed")

    const probe = document.createElement("canvas")
    probe.width = probe.height = 1
    const colours = colourTrack(palette, probe.getContext("2d", { willReadFrequently: true }))
    const geo = KEY_GEO.map((g, k) => [...g, ...KEY_SPILL[k]])
    const geoSeam = seamForSpectrumTrack(geo, 0, 6, 4, SPECTRUM_SEAM)
    const colourSeam = seamForSpectrumTrack(colours, 3, 3, -1, SPECTRUM_SEAM)

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const moving = !reduce && speed > 0
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let cw = 0, ch = 0, ox = 0, oy = 0
    const resize = () => {
      const r = canvas.getBoundingClientRect()
      cw = Math.max(1, Math.round(r.width * dpr))
      ch = Math.max(1, Math.round(r.height * dpr))
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw
        canvas.height = ch
      }
      const tr = root.getBoundingClientRect()
      ox = (tr.left + tr.width / 2 - r.left) * dpr
      oy = (tr.top + tr.height / 2 - r.top) * dpr
      gl.viewport(0, 0, cw, ch)
      kick.current()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    resize()

    const g = new Float32Array(geo[0].length)
    const c = new Float32Array(colours[0].length)
    const src = new Float32Array(N * 4)
    const axis = new Float32Array(N * 4)
    const col = new Float32Array(N * 3)
    const hover: SpectrumSpring = { x: 0, v: 0 }
    const px: SpectrumSpring = { x: 0, v: 0 }
    const py: SpectrumSpring = { x: 0, v: 0 }

    let raf = 0
    let visible = true
    let last = -1
    let clock = moving ? 0 : STILL_AT
    const start = performance.now()
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      if (visible && !raf) raf = requestAnimationFrame(frame)
    })
    io.observe(canvas)

    function frame(now: number) {
      raf = 0
      const dt = last < 0 ? 0 : Math.min(Math.max(now - last, 0) / 1000, 1 / 20)
      last = now
      if (moving) clock = ((now - start) / 1000) * speed
      sampleSpectrumTrack(geo, geoSeam, clock, g, true)
      sampleSpectrumTrack(colours, colourSeam, clock, c, false)

      for (let i = 0; i < N; i++) {
        const o = i * 6
        const cs = Math.cos(g[o + 4]), sn = Math.sin(g[o + 4])
        src[i * 4] = g[o]
        src[i * 4 + 1] = g[o + 1]
        src[i * 4 + 2] = Math.exp(g[o + 5])
        axis.set([cs, sn, Math.exp(g[o + 2]), Math.exp(g[o + 3])], i * 4)
        for (let k = 0; k < 3; k++) col[i * 3 + k] = Math.min(1, Math.max(0, c[3 + i * 3 + k]))
      }

      const p = pointer.current
      const on = interactive ? p.on : 0
      stepCriticallyDampedSpring(hover, on, dt, 5)
      stepCriticallyDampedSpring(px, p.x, dt, 6)
      stepCriticallyDampedSpring(py, p.y, dt, 6)

      gl!.clearColor(0, 0, 0, 0)
      gl!.clear(gl!.COLOR_BUFFER_BIT)
      gl!.uniform2f(uRes, cw, ch)
      gl!.uniform4f(uBox, ox, oy, (width / 2) * dpr, (height / 2) * dpr)
      gl!.uniform4fv(uSrc, src)
      gl!.uniform4fv(uAxis, axis)
      gl!.uniform3fv(uColor, col)
      gl!.uniform3f(uBg, Math.min(1, Math.max(0, c[0])), Math.min(1, Math.max(0, c[1])), Math.min(1, Math.max(0, c[2])))
      gl!.uniform4f(uSpill, Math.max(0, g[N * 6]), Math.exp(g[N * 6 + 1]), Math.max(0.2, g[N * 6 + 2]), bleed ? 1 : 0)
      gl!.uniform3f(uShadow, Math.min(1, Math.max(0, g[N * 6 + 3])), Math.exp(g[N * 6 + 4]), Math.min(1, Math.max(0, g[N * 6 + 5])))
      gl!.uniform3f(uPointer, px.x, py.x * REF_ASPECT, Math.max(hover.x, 0))
      const tt = ((clock % LOOP) + LOOP) % LOOP
      const tail = KEY_TIMES[KEYS - 1]
      gl!.uniform1f(uHaze, tt > tail ? 0.22 * Math.sin((Math.PI * (tt - tail)) / (LOOP - tail)) ** 2 : 0)
      gl!.uniform1f(uSeed, moving ? Math.floor(clock * 30) % 97 : 0)
      gl!.drawArrays(gl!.TRIANGLES, 0, 3)

      const settled = Math.abs(hover.x - on) + Math.abs(hover.v) + Math.abs(px.v) + Math.abs(py.v) < 1e-4
      if (visible && (moving || !settled)) raf = requestAnimationFrame(frame)
    }
    kick.current = () => {
      if (visible && !raf) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    const lost = (e: Event) => {
      e.preventDefault()
      setFallback(true)
    }
    canvas.addEventListener("webglcontextlost", lost)

    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      ro.disconnect()
      kick.current = () => {}
      canvas.removeEventListener("webglcontextlost", lost)
      gl.deleteProgram(prog)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
      gl.deleteBuffer(buf)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height, speed, interactive, paletteKey, bleed, fallback])

  const track = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = rootRef.current?.getBoundingClientRect()
    if (!r) return
    const x = ((e.clientX - r.left - r.width / 2) / width) * 2
    const y = ((e.clientY - r.top - r.height / 2) / height) * 2
    const inside = Math.abs(x) <= 1.1 && Math.abs(y) <= 1.1
    pointer.current.x = Math.max(-1.2, Math.min(1.2, x))
    pointer.current.y = Math.max(-1.2, Math.min(1.2, y))
    pointer.current.on = inside ? 1 : 0
    kick.current()
  }

  const pad = Math.round(width * PAD)
  const first = palette[0]
  return (
    <div
      ref={rootRef}
      role={children ? undefined : "img"}
      aria-label={children ? undefined : label}
      className={className}
      style={{
        position: "relative",
        ...(bleed
          ? { display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", minWidth: width, minHeight: height }
          : { width, height }),
        ...style,
      }}
      onPointerMove={(e) => {
        if (interactive) track(e)
        onPointerMove?.(e)
      }}
      onPointerLeave={(e) => {
        pointer.current.on = 0
        kick.current()
        onPointerLeave?.(e)
      }}
      {...props}
    >
      {fallback ? (
        <>
          {bleed ? <div className="spectrum-tile-fallback-bg" style={{ position: "absolute", inset: 0, background: palette === SPECTRUM_PALETTE ? "#3422ad" : first?.background }} /> : null}
          <div
            className="spectrum-tile-fallback"
            style={{ position: bleed ? "relative" : "absolute", inset: bleed ? undefined : 0, width, height, flex: "none", clipPath: outlinePath(width, height), ...FALLBACK }}
          />
          <style>{FALLBACK_CSS}</style>
        </>
      ) : (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          style={
            bleed
              ? { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", pointerEvents: "none" }
              : { position: "absolute", left: -pad, top: -pad, width: width + pad * 2, height: height + pad * 2, display: "block", pointerEvents: "none" }
          }
        />
      )}
      {children ? (
        <div
          style={{
            position: bleed ? "relative" : "absolute",
            inset: bleed ? undefined : 0,
            width,
            height,
            flex: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {children}
        </div>
      ) : bleed && !fallback ? (
        <div style={{ width, height, flex: "none" }} />
      ) : null}
    </div>
  )
}

const FALLBACK: React.CSSProperties = {
  backgroundImage: [
    "radial-gradient(22% 70% at 0% 50%, rgba(244,252,255,0.95), rgba(244,252,255,0) 100%)",
    "radial-gradient(30% 75% at 14% 50%, rgba(10,232,255,0.8), rgba(10,232,255,0) 100%)",
    "radial-gradient(36% 70% at 36% 52%, rgba(93,107,124,0.85), rgba(93,107,124,0) 100%)",
    "radial-gradient(50% 50% at 50% 104%, rgba(43,255,188,0.35), rgba(43,255,188,0) 100%)",
    "linear-gradient(90deg, #4c4a5a 0%, #49404c 45%, #59606e 100%)",
  ].join(","),
  backgroundSize: "110% 110%",
  backgroundPosition: "50% 50%",
  backgroundRepeat: "no-repeat",
  animation: "spectrum-tile-drift 8.5s ease-in-out infinite alternate",
}
const FALLBACK_CSS =
  "@keyframes spectrum-tile-drift{to{background-position:30% 45%}}" +
  "@media (prefers-reduced-motion:reduce){.spectrum-tile-fallback,.spectrum-tile-fallback-bg{animation:none!important}}"

export default SpectrumTile
