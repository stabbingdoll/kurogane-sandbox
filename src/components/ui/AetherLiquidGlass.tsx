import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  buildLiquidGlassFilterSvg,
  computeGlyphCrystalMaps,
  type GlyphCrystalGeometry,
} from '../../engine/aetherLiquidGlassMath';
import { getGlyphSdf } from '../../utils/glyphSdf';

// =============================================================================
// AETHER LIQUID GLASS — GLYPH-OUTLINE CUT-CRYSTAL OPTICAL ENGINE
//
// Sculpted faceted LiquidGlass crystal outline wrapped STRICTLY around the
// Kanji contour (d > 0) like a diamond outline font:
//   - Zero overlap inside Kanji strokes (d <= 0) — Mercury's metallic Kanji
//     font & standard Kanji typography sit 100% cleanly inside the bezel.
//   - Zero overlap with the card outer perimeter — Mercury's machined card
//     bevel border remains 100% untouched.
//   - Real Chromium `backdrop-filter: url(#svg-filter)` masked strictly to the
//     crystal outline collar bends & chromatically splits overlapping Auras
//     (Quasar, Sakura, Starlight, Aurora, etc.) right through the crystal.
//   - 60fps pointer-reactive 3D faceted crystal shader + corner diamond glints.
// =============================================================================

export interface AetherLiquidGlassProps {
  char: string;
  width: number;
  height: number;
  borderRadius: number;
  tier: 1 | 2 | 3 | 4 | 5;
  hasUnderlyingAura: boolean;
  intensity: number; // 0..3.0
  speed: number; // 0..3.0
  tintColor: readonly [number, number, number]; // normalized RGB [0..1]
  tintStrength: number; // 0..1.0
  facetDepth: number; // 0.1..1.0
  refraction: number; // 0.0..1.0
  dispersion: number; // 0.0..1.5
  crystalClarity: number; // 0.1..1.0
  edgeGleam: number; // 0.0..2.0
  parallax: number; // 0.0..2.0
  tiltStrengthDeg: number;
  pointerRef?: React.RefObject<{ x: number; y: number; active: boolean }>;
  compact?: boolean;
  onAvailabilityChange?: (live: boolean) => void;
}

// Precomputed deterministic per-facet brilliance & chromatic bias LUT (64 discrete cut planes)
const FACET_TONE_LUT = new Float32Array(64);
const FACET_DISP_LUT = new Float32Array(64);
for (let i = 0; i < 64; i++) {
  const s = Math.sin(i * 12.9898 + 1.37) * 43758.5453;
  const f = s - Math.floor(s);
  FACET_TONE_LUT[i] = 0.68 + f * 0.64; // 0.68..1.32 distinct cut-facet reflectance
  FACET_DISP_LUT[i] = (f - 0.5) * 0.65; // subtle alternating cyan/gold facet prism bias
}

function supportsUrlBackdropFilter(): boolean {
  if (typeof CSS === 'undefined' || !CSS.supports) return false;
  return (
    CSS.supports('backdrop-filter', 'url(#x)') ||
    CSS.supports('-webkit-backdrop-filter', 'url(#x)')
  );
}

function prefersReducedTransparency(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-transparency: reduce)').matches;
}

function isSafariLike(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR/.test(ua);
}

async function encodeRgbaToPngBlobUrl(
  data: Uint8ClampedArray,
  width: number,
  height: number
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');
  const clamped = new Uint8ClampedArray(data.length);
  clamped.set(data);
  ctx.putImageData(new ImageData(clamped, width, height), 0, 0);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (!blob) throw new Error('Failed to encode PNG map');
  return URL.createObjectURL(blob);
}

async function decodeImageUrl(url: string): Promise<void> {
  await new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = img.onerror = () => resolve();
    img.src = url;
  });
}

function mixChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

function rgbaStr(r: number, g: number, b: number, a: number): string {
  return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${Math.max(0, Math.min(1, a)).toFixed(4)})`;
}

/**
 * Draws a tight, jeweler-grade 4-point prismatic diamond star-caustic anchored
 * on a high-curvature corner of the crystal outline spine.
 */
function drawCrystalCornerGlint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  strength: number,
  dispersionAmt: number,
  angleRad: number,
  compact: boolean
): void {
  if (strength <= 0.03 || radius < 1.5) return;
  const r = compact ? radius * 0.52 : radius;

  // Offset cyan & warm gold dispersion kisses flanking the diamond corner
  if (dispersionAmt > 0.05) {
    const off = (compact ? 1.1 : 2.1) * Math.min(1.4, dispersionAmt);
    const ox = Math.cos(angleRad) * off;
    const oy = Math.sin(angleRad) * off;
    const dStr = strength * Math.min(1.25, dispersionAmt);

    const cg = ctx.createRadialGradient(x - ox, y - oy, 0, x - ox, y - oy, r * 0.95);
    cg.addColorStop(0, rgbaStr(76, 232, 255, dStr * 0.55));
    cg.addColorStop(0.45, rgbaStr(34, 211, 238, dStr * 0.18));
    cg.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(x - ox, y - oy, r * 0.95, 0, Math.PI * 2);
    ctx.fill();

    const gg = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r * 0.95);
    gg.addColorStop(0, rgbaStr(255, 206, 110, dStr * 0.5));
    gg.addColorStop(0.45, rgbaStr(255, 145, 76, dStr * 0.16));
    gg.addColorStop(1, 'rgba(255, 145, 76, 0)');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.arc(x + ox, y + oy, r * 0.95, 0, Math.PI * 2);
    ctx.fill();
  }

  // Incandescent white pinpoint core
  const wg = ctx.createRadialGradient(x, y, 0, x, y, r * 0.52);
  wg.addColorStop(0, rgbaStr(255, 255, 255, Math.min(0.98, strength * 0.95)));
  wg.addColorStop(0.38, rgbaStr(224, 245, 255, strength * 0.35));
  wg.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = wg;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.52, 0, Math.PI * 2);
  ctx.fill();

  // Razor-thin 4-point optical diffraction star rays
  if (!compact && strength > 0.18) {
    const rayLen = r * (0.95 + strength * 0.45);
    const crossLen = rayLen * 0.62;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angleRad * 0.35 + Math.PI * 0.25);

    const drawRay = (len: number, w: number, alpha: number) => {
      const grad = ctx.createLinearGradient(-len, 0, len, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.36, rgbaStr(190, 238, 255, alpha * 0.45));
      grad.addColorStop(0.5, rgbaStr(255, 255, 255, alpha));
      grad.addColorStop(0.64, rgbaStr(255, 236, 198, alpha * 0.45));
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.lineTo(len, 0);
      ctx.stroke();
    };

    drawRay(rayLen, 0.9, Math.min(0.9, strength * 0.82));
    ctx.rotate(Math.PI * 0.5);
    drawRay(crossLen, 0.75, Math.min(0.78, strength * 0.68));
    ctx.restore();
  }
}

export const AetherLiquidGlass: React.FC<AetherLiquidGlassProps> = ({
  char,
  width,
  height,
  borderRadius,
  tier,
  hasUnderlyingAura,
  intensity,
  speed,
  tintColor,
  tintStrength,
  facetDepth,
  refraction,
  dispersion,
  crystalClarity,
  edgeGleam,
  parallax,
  pointerRef,
  compact = false,
  onAvailabilityChange,
}) => {
  const reactId = useId().replace(/:/g, '');
  const rootRef = useRef<HTMLDivElement>(null);
  const specCanvasRef = useRef<HTMLCanvasElement>(null);
  const shadeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const shadeImgDataRef = useRef<ImageData | null>(null);
  const geomRef = useRef<GlyphCrystalGeometry | null>(null);

  const dispBlobRef = useRef<string | null>(null);
  const maskBlobRef = useRef<string | null>(null);

  const [fontEpoch, setFontEpoch] = useState(0);
  const [measuredSize, setMeasuredSize] = useState({
    w: Math.max(1, Math.round(width)),
    h: Math.max(1, Math.round(height)),
  });
  const [filter, setFilter] = useState<{ id: string; svg: string } | null>(null);
  const [maskUrl, setMaskUrl] = useState<string | null>(null);
  const [mode, setMode] = useState<'pending' | 'simple' | 'opaque'>('pending');

  // Notify AuraEvolutionCard that Aether is live so crisp Kanji renders on fgCanvasRef (zIndex: 3)
  useEffect(() => {
    onAvailabilityChange?.(true);
    return () => onAvailabilityChange?.(false);
  }, [onAvailabilityChange]);

  // Re-lock crystal SDF to exact Shippori Mincho metrics as soon as web fonts finish loading
  useEffect(() => {
    if (typeof document === 'undefined' || !('fonts' in document)) return;
    let alive = true;
    const bump = () => {
      if (alive) setFontEpoch((e) => e + 1);
    };
    document.fonts.ready.then(bump).catch(() => {});
    document.fonts.addEventListener?.('loadingdone', bump);
    return () => {
      alive = false;
      document.fonts.removeEventListener?.('loadingdone', bump);
    };
  }, []);

  // Capability detection matching LiquidGlass reference
  useEffect(() => {
    if (prefersReducedTransparency()) setMode('opaque');
    else if (isSafariLike() || !supportsUrlBackdropFilter()) setMode('simple');
  }, []);

  // Keep border-box dimensions locked to the rendered backdrop layer
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const box = entry.borderBoxSize?.[0];
      const w = box?.inlineSize ?? entry.contentRect.width;
      const h = box?.blockSize ?? entry.contentRect.height;
      setMeasuredSize({
        w: Math.max(1, Math.round(w)),
        h: Math.max(1, Math.round(h)),
      });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Derive LiquidGlass physical optics from Aether studio parameters
  const optics = useMemo(() => {
    const clampedIntensity = Math.max(0, Math.min(3, intensity));
    const effIntensity = Math.max(0.25, Math.min(2.2, clampedIntensity));
    const effClarity = Math.max(0.1, Math.min(1, crystalClarity));
    const effRefraction = Math.max(0, Math.min(1, refraction));
    const effDispersion = Math.max(0, Math.min(1.5, dispersion));
    const effFacetDepth = Math.max(0.1, Math.min(1, facetDepth));
    const tierFactor = 0.65 + (tier / 5) * 0.45;

    const scale = Number(
      (
        (compact ? 12 : 42) *
        (0.25 + effRefraction * 1.15) *
        effIntensity *
        tierFactor
      ).toFixed(1)
    );
    const aberration = Number(
      (
        (compact ? 0 : 5.4) *
        effDispersion *
        Math.min(1.6, effIntensity) *
        tierFactor
      ).toFixed(2)
    );
    // High clarity -> optical diamond (near-zero frost); low clarity -> frosted quartz crystal
    const frost = Number(
      Math.max(0, (1 - effClarity) * (compact ? 0.9 : 2.2)).toFixed(2)
    );
    // Subtle translucent glass tint STRICTLY inside the masked Kanji crystal collar
    const bodyTintAlpha = Number(
      (
        (hasUnderlyingAura ? 0.04 : 0.03) +
        (1 - effClarity) * 0.1
      ).toFixed(4)
    );

    return {
      scale,
      aberration,
      frost,
      bodyTintAlpha,
      effFacetDepth,
      effRefraction,
      effDispersion,
      effClarity,
    };
  }, [
    compact,
    crystalClarity,
    dispersion,
    facetDepth,
    hasUnderlyingAura,
    intensity,
    refraction,
    tier,
  ]);

  // Rebuild Glyph-Outline Crystal Geometry + Snell Displacement PNG + Alpha Mask PNG
  useEffect(() => {
    const w = measuredSize.w || Math.max(1, Math.round(width));
    const h = measuredSize.h || Math.max(1, Math.round(height));
    if (w <= 2 || h <= 2) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      (async () => {
        try {
          const sdf = getGlyphSdf(char || '極', w, h, fontEpoch);
          const mapScale = compact ? 1.25 : 1.5;
          const geom = computeGlyphCrystalMaps({
            sdfDistances: sdf.distances,
            sdfWidth: sdf.width,
            sdfHeight: sdf.height,
            cardWidth: w,
            cardHeight: h,
            tier,
            facetDepth: optics.effFacetDepth,
            refraction: optics.effRefraction,
            mapScale,
          });

          if (cancelled) return;
          geomRef.current = geom;

          // Compact T1..T5 strip cards skip heavy SVG backdrop-filter compositing for speed
          if (compact || mode === 'opaque') {
            setFilter(null);
            setMaskUrl(null);
            return;
          }

          // Encode mask PNG (needed for both Chromium Snell mode and Safari/Firefox frosted mode)
          const nextMaskUrl = await encodeRgbaToPngBlobUrl(
            geom.maskData,
            geom.width,
            geom.height
          );
          await decodeImageUrl(nextMaskUrl);
          if (cancelled) {
            URL.revokeObjectURL(nextMaskUrl);
            return;
          }

          if (mode === 'simple') {
            if (maskBlobRef.current) URL.revokeObjectURL(maskBlobRef.current);
            maskBlobRef.current = nextMaskUrl;
            setMaskUrl(nextMaskUrl);
            setFilter(null);
            return;
          }

          // Encode Snell's-law displacement map PNG for Chromium SVG backdrop-filter
          const nextDispUrl = await encodeRgbaToPngBlobUrl(
            geom.displacementData,
            geom.width,
            geom.height
          );
          await decodeImageUrl(nextDispUrl);
          if (cancelled) {
            URL.revokeObjectURL(nextMaskUrl);
            URL.revokeObjectURL(nextDispUrl);
            return;
          }

          if (maskBlobRef.current) URL.revokeObjectURL(maskBlobRef.current);
          if (dispBlobRef.current) URL.revokeObjectURL(dispBlobRef.current);
          maskBlobRef.current = nextMaskUrl;
          dispBlobRef.current = nextDispUrl;

          const id = `lg-aether-glyph-${reactId}-${w}x${h}-${Date.now().toString(36)}`;
          setMaskUrl(nextMaskUrl);
          setFilter({
            id,
            svg: buildLiquidGlassFilterSvg({
              id,
              mapUrl: nextDispUrl,
              width: w,
              height: h,
              scale: optics.scale,
              aberration: optics.aberration,
              frost: optics.frost,
            }),
          });
        } catch {
          if (!cancelled) setMode('simple');
        }
      })();
    }, compact ? 24 : 10);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    char,
    fontEpoch,
    mode,
    measuredSize.w,
    measuredSize.h,
    width,
    height,
    tier,
    compact,
    reactId,
    optics.effFacetDepth,
    optics.effRefraction,
    optics.scale,
    optics.aberration,
    optics.frost,
  ]);

  // Cleanup Blob URLs on unmount
  useEffect(
    () => () => {
      if (dispBlobRef.current) {
        URL.revokeObjectURL(dispBlobRef.current);
        dispBlobRef.current = null;
      }
      if (maskBlobRef.current) {
        URL.revokeObjectURL(maskBlobRef.current);
        maskBlobRef.current = null;
      }
    },
    []
  );

  // Store live render props in ref so 60fps faceted crystal shader loop never restarts
  const liveRef = useRef({
    width,
    height,
    borderRadius,
    tier,
    hasUnderlyingAura,
    intensity,
    speed,
    tintColor,
    tintStrength,
    facetDepth,
    refraction,
    dispersion,
    crystalClarity,
    edgeGleam,
    parallax,
    compact,
  });
  liveRef.current = {
    width,
    height,
    borderRadius,
    tier,
    hasUnderlyingAura,
    intensity,
    speed,
    tintColor,
    tintStrength,
    facetDepth,
    refraction,
    dispersion,
    crystalClarity,
    edgeGleam,
    parallax,
    compact,
  };

  // 60fps 3D Faceted Crystal Outline Specular, Prismatic Dispersion & Glint Renderer
  useEffect(() => {
    const cv = specCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;
    let lastTs = performance.now();
    let lastDrawTs = 0;
    let smoothPx = 0;
    let smoothPy = -0.15;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const renderFrame = (now: number) => {
      const p = liveRef.current;
      const ptr = pointerRef?.current;
      const minIntervalMs = p.compact ? 95 : ptr?.active ? 16 : 33;
      if (lastDrawTs > 0 && now - lastDrawTs < minIntervalMs) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }
      lastDrawTs = now;
      const dt = Math.min(0.08, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const dpr = Math.min(window.devicePixelRatio || 1, p.compact ? 1.25 : 2);
      const cw = Math.max(2, Math.round(p.width * dpr));
      const ch = Math.max(2, Math.round(p.height * dpr));
      if (cv.width !== cw || cv.height !== ch) {
        cv.width = cw;
        cv.height = ch;
      }

      // Smooth pointer tracking
      const targetX = ptr?.active ? ptr.x : Math.sin(phase * 0.55) * 0.28;
      const targetY = ptr?.active ? ptr.y : -0.18 + Math.cos(phase * 0.42) * 0.16;
      const lerp = 1 - Math.exp(-dt * 9);
      smoothPx += (targetX - smoothPx) * lerp;
      smoothPy += (targetY - smoothPy) * lerp;

      if (!reducedMotion && p.speed > 0.001) {
        phase += dt * p.speed * 0.85;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, p.width, p.height);

      const geom = geomRef.current;
      const effIntensity = Math.max(0, Math.min(3, p.intensity));
      if (!geom || effIntensity <= 0.01 || geom.maxX <= geom.minX || geom.maxY <= geom.minY) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      // Ensure offscreen shading canvas matches geometry map resolution
      if (!shadeCanvasRef.current) {
        shadeCanvasRef.current = document.createElement('canvas');
      }
      const shadeCv = shadeCanvasRef.current;
      if (shadeCv.width !== geom.width || shadeCv.height !== geom.height) {
        shadeCv.width = geom.width;
        shadeCv.height = geom.height;
        shadeImgDataRef.current = null;
      }
      const sCtx = shadeCv.getContext('2d');
      if (!sCtx) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }
      if (
        !shadeImgDataRef.current ||
        shadeImgDataRef.current.width !== geom.width ||
        shadeImgDataRef.current.height !== geom.height
      ) {
        shadeImgDataRef.current = sCtx.createImageData(geom.width, geom.height);
      }

      const imgData = shadeImgDataRef.current;
      const out = imgData.data;
      // Clear only previous active area cleanly
      out.fill(0);

      const tierRatio = (p.tier - 1) / 4; // 0..1
      const gleam = Math.max(0, p.edgeGleam) * Math.min(1.85, effIntensity) * (0.68 + tierRatio * 0.42);
      const disp = Math.max(0, p.dispersion);
      const clarity = Math.max(0.1, Math.min(1, p.crystalClarity));
      const tintS = Math.max(0, Math.min(1, p.tintStrength));
      const par = Math.max(0, p.parallax);

      const tR = p.tintColor[0] * 255;
      const tG = p.tintColor[1] * 255;
      const tB = p.tintColor[2] * 255;

      // Key studio light L1 + counter rim light L2 + dynamic view vector V
      const rawL1x = -0.46 + smoothPx * 0.78 + Math.sin(phase * 0.68) * 0.16;
      const rawL1y = -0.76 + smoothPy * 0.62 + Math.cos(phase * 0.52) * 0.12;
      const rawL1z = 0.72;
      const l1Len = Math.hypot(rawL1x, rawL1y, rawL1z) || 1;
      const l1x = rawL1x / l1Len;
      const l1y = rawL1y / l1Len;
      const l1z = rawL1z / l1Len;

      const rawL2x = 0.62 - smoothPx * 0.55 - Math.sin(phase * 0.5) * 0.14;
      const rawL2y = 0.54 - smoothPy * 0.45 + Math.cos(phase * 0.62) * 0.12;
      const rawL2z = 0.56;
      const l2Len = Math.hypot(rawL2x, rawL2y, rawL2z) || 1;
      const l2x = rawL2x / l2Len;
      const l2y = rawL2y / l2Len;
      const l2z = rawL2z / l2Len;

      const rawVx = smoothPx * 0.24 * par;
      const rawVy = smoothPy * 0.24 * par;
      const rawVz = 1.0;
      const vLen = Math.hypot(rawVx, rawVy, rawVz) || 1;
      const vx = rawVx / vLen;
      const vy = rawVy / vLen;
      const vz = rawVz / vLen;

      // Blinn-Phong half-vectors H1 & H2
      const h1xRaw = l1x + vx;
      const h1yRaw = l1y + vy;
      const h1zRaw = l1z + vz;
      const h1Len = Math.hypot(h1xRaw, h1yRaw, h1zRaw) || 1;
      const h1x = h1xRaw / h1Len;
      const h1y = h1yRaw / h1Len;
      const h1z = h1zRaw / h1Len;

      const h2xRaw = l2x + vx;
      const h2yRaw = l2y + vy;
      const h2zRaw = l2z + vz;
      const h2Len = Math.hypot(h2xRaw, h2yRaw, h2zRaw) || 1;
      const h2x = h2xRaw / h2Len;
      const h2y = h2yRaw / h2Len;
      const h2z = h2zRaw / h2Len;

      // Base crystalline tint (cool diamond-ice when untinted, respects Studio hex tint)
      const baseR = 165 + (tR - 165) * tintS * 0.85;
      const baseG = 212 + (tG - 212) * tintS * 0.85;
      const baseB = 255 + (tB - 255) * tintS * 0.85;

      // Keep crystal body optically transparent when stacked over colorful Auras
      const glassOpacityFloor = p.hasUnderlyingAura
        ? 0.06 + (1 - clarity) * 0.16
        : 0.13 + (1 - clarity) * 0.2;

      const G = geom;
      const W = G.width;
      const alphaBuf = G.alpha;
      const nxBuf = G.nx;
      const nyBuf = G.ny;
      const nzBuf = G.nz;
      const inBuf = G.innerRidge;
      const spBuf = G.spineRidge;
      const outBuf = G.outerRidge;
      const seamBuf = G.facetSeam;
      const radBuf = G.radialT;
      const fidBuf = G.facetId;

      const sinPhase = Math.sin(phase * 0.9);
      const cosPhase = Math.cos(phase * 0.9);
      const dispScale = Math.min(1.5, disp);

      // -----------------------------------------------------------------------
      // PASS 1: Per-pixel 3D Faceted Diamond-Crystal Outline Shader
      // Runs strictly inside [minY..maxY] x [minX..maxX] around the Kanji!
      // -----------------------------------------------------------------------
      for (let y = G.minY; y <= G.maxY; y++) {
        const rowOff = y * W;
        for (let x = G.minX; x <= G.maxX; x++) {
          const i = rowOff + x;
          const a = alphaBuf[i];
          if (a <= 0.004) continue;

          const nx = nxBuf[i];
          const ny = nyBuf[i];
          const nz = nzBuf[i];
          const fid = fidBuf[i] & 63;
          const fTone = FACET_TONE_LUT[fid];
          const fDisp = FACET_DISP_LUT[fid];

          // Diffuse & sharp diamond Blinn-Phong facet highlights
          const ndotl1 = Math.max(0, nx * l1x + ny * l1y + nz * l1z);
          const ndotl2 = Math.max(0, nx * l2x + ny * l2y + nz * l2z);

          const ndoth1 = Math.max(0, nx * h1x + ny * h1y + nz * h1z);
          const ndoth2 = Math.max(0, nx * h2x + ny * h2y + nz * h2z);

          // Fast high-exponent diamond specular flashes
          const s1a = ndoth1 * ndoth1;
          const s1b = s1a * s1a;
          const s1c = s1b * s1b;
          const spec1 = s1c * s1c * s1a * fTone; // ~ndoth1^18

          const s2a = ndoth2 * ndoth2;
          const s2b = s2a * s2a;
          const spec2 = s2b * s2b * s2a * (1.28 - fTone * 0.35); // ~ndoth2^10

          // Fresnel grazing glow (1 - N.V)^2
          const ndotv = Math.max(0, Math.min(1, nx * vx + ny * vy + nz * vz));
          const oneMinusNv = 1 - ndotv;
          const fresnel = oneMinusNv * oneMinusNv;

          // Structural crystal ridges
          const inR = inBuf[i];
          const spR = spBuf[i];
          const outR = outBuf[i];
          const smR = seamBuf[i];
          const rt = radBuf[i];

          // Traveling animated caustic shimmer around the contour normal
          const sweep = 0.55 + 0.45 * (nx * cosPhase - ny * sinPhase);

          // Light-catching intensity on each architectural crystal ridge
          const edgeCatch = 0.32 + 0.68 * Math.max(ndotl1, ndotl2 * 0.8);
          const ridgeCore =
            (inR * 0.56 +
              spR * (0.72 + sweep * 0.42) +
              outR * (0.64 + ndotl1 * 0.45) +
              smR * (0.48 + spec1 * 0.5)) *
            edgeCatch *
            gleam;

          // Prismatic chromatic dispersion split along ridges & grazing diamond facets
          // Electric Cyan on +prism side, Warm Amber-Gold on -prism side
          const prismAxis =
            (nx * -l1y + ny * l1x) * 1.25 + fDisp + (rt - 0.5) * 0.45;
          const prismWeight =
            (spR * 0.92 + outR * 0.85 + smR * 0.72 + inR * 0.35 + fresnel * 0.42 + spec1 * 0.65) *
            dispScale *
            Math.min(1.4, gleam * 0.95);
          const cyanFire = Math.max(0, prismAxis + 0.14) * prismWeight;
          const goldFire = Math.max(0, -prismAxis + 0.14) * prismWeight;

          // Facet plane body luminance (dark crystalline facets vs catching specular planes)
          const facetFill =
            (0.14 + ndotl1 * 0.36 * fTone + ndotl2 * 0.22 + fresnel * 0.42) *
            Math.min(1.35, 0.55 + gleam * 0.45);
          const whiteFlash = (spec1 * 1.15 + spec2 * 0.48 + ridgeCore * 0.72);

          // Compose RGB with crisp cyan-white-gold crystal fire
          let rCol =
            baseR * facetFill * 0.85 +
            255 * whiteFlash +
            36 * cyanFire +
            255 * goldFire * 0.96;
          let gCol =
            baseG * facetFill * 0.92 +
            255 * whiteFlash +
            228 * cyanFire +
            192 * goldFire * 0.92;
          let bCol =
            baseB * facetFill +
            255 * whiteFlash +
            255 * cyanFire +
            92 * goldFire * 0.82;

          // Subtle violet-ice inner absorption trough for high-contrast faceted depth
          const trough = (1 - spR) * (1 - outR) * (1 - inR) * (1 - spec1);
          const darkCrystalTint = p.hasUnderlyingAura ? 0.04 : 0.12;
          rCol = rCol * (1 - trough * darkCrystalTint) + 18 * trough * darkCrystalTint;
          gCol = gCol * (1 - trough * darkCrystalTint) + 34 * trough * darkCrystalTint;
          bCol = bCol * (1 - trough * darkCrystalTint) + 64 * trough * darkCrystalTint;

          // Crystal optical opacity: translucent glass body, opaque crisp specular & ridges
          const outAlpha = Math.min(
            0.97,
            glassOpacityFloor +
              facetFill * 0.26 +
              fresnel * 0.24 +
              spec1 * 0.72 +
              spec2 * 0.35 +
              ridgeCore * 0.62 +
              (cyanFire + goldFire) * 0.38
          ) * a;

          // Normalize color by alpha for straight RGBA canvas ImageData (avoids dark fringes)
          const invA = outAlpha > 0.01 ? 1 / Math.max(0.32, outAlpha) : 1;
          const idx = i << 2;
          out[idx] = Math.min(255, Math.max(0, Math.round(rCol * Math.min(1.6, invA * 0.72))));
          out[idx + 1] = Math.min(255, Math.max(0, Math.round(gCol * Math.min(1.6, invA * 0.72))));
          out[idx + 2] = Math.min(255, Math.max(0, Math.round(bCol * Math.min(1.6, invA * 0.72))));
          out[idx + 3] = Math.min(255, Math.max(0, Math.round(outAlpha * 255)));
        }
      }

      sCtx.putImageData(imgData, 0, 0);

      // Blit shaded 3D crystal outline cleanly inside rounded card bounds
      const w = p.width;
      const h = p.height;
      const r = Math.min(p.borderRadius, w / 2, h / 2);

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, r);
      ctx.clip();

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(shadeCv, 0, 0, w, h);

      // -----------------------------------------------------------------------
      // PASS 2: Prismatic Diamond Star-Caustics on Peak Crystal Spine Corners
      // Positioned strictly on the outer crystal spine so Kanji interior stays pure
      // -----------------------------------------------------------------------
      if (gleam > 0.12 && G.glintPoints.length > 0) {
        ctx.globalCompositeOperation = 'screen';
        for (let gi = 0; gi < G.glintPoints.length; gi++) {
          const gp = G.glintPoints[gi];
          const align = Math.max(0, gp.nx * l1x + gp.ny * l1y);
          const pulse =
            0.52 +
            0.48 *
              Math.sin(
                phase * 1.15 + gi * 1.85 + smoothPx * 2.4 + smoothPy * 1.7
              );
          const glintStrength = Math.min(
            0.96,
            (0.28 + align * 0.58) * pulse * gleam * gp.weight * 0.65
          );
          if (glintStrength <= 0.06) continue;

          // Nudge 1.5px outward along spine normal so starburst stays cleanly outside Kanji strokes
          const gx = gp.x + gp.nx * (p.compact ? 0.6 : 1.5);
          const gy = gp.y + gp.ny * (p.compact ? 0.6 : 1.5);
          const glintRadius = (9 + tierRatio * 5) * gp.weight;
          const angle = Math.atan2(gp.ny, gp.nx);

          drawCrystalCornerGlint(
            ctx,
            gx,
            gy,
            glintRadius,
            glintStrength,
            dispScale,
            angle,
            p.compact
          );
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [pointerRef]);

  // Compute CSS backdrop-filter string applied STRICTLY to the masked Kanji crystal collar.
  const frostPass = optics.frost >= 0.12 ? ` blur(${(optics.frost * 0.35).toFixed(2)}px)` : '';
  const backdrop =
    compact || mode === 'opaque'
      ? 'none'
      : mode === 'simple'
        ? `blur(${Math.max(4, Math.round((1 - optics.effClarity) * 14 + 4))}px) saturate(1.5)`
        : filter
          ? `url(#${filter.id})${frostPass} saturate(${(
              1.25 +
              optics.effDispersion * 0.5
            ).toFixed(2)}) brightness(${(1.04 + Math.min(0.1, edgeGleam * 0.035)).toFixed(3)})`
          : 'none';

  const bodyR = mixChannel(235, tintColor[0] * 255, tintStrength * 0.85);
  const bodyG = mixChannel(246, tintColor[1] * 255, tintStrength * 0.85);
  const bodyB = mixChannel(255, tintColor[2] * 255, tintStrength * 0.85);

  return (
    <div
      ref={rootRef}
      data-testid="aether-liquid-glass"
      data-refract={mode === 'pending' && filter && maskUrl ? 'true' : 'false'}
      data-outline-mode="kanji-crystal"
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        width,
        height,
        borderRadius,
        overflow: 'hidden',
        pointerEvents: 'none',
        zIndex: 2,
      }}
    >
      {/* SVG Snell Displacement Filter Definition (kept unmasked so url(#id) always resolves) */}
      {filter ? (
        <span
          key={filter.id}
          aria-hidden="true"
          style={{
            position: 'absolute',
            width: 0,
            height: 0,
            overflow: 'hidden',
            pointerEvents: 'none',
          }}
          dangerouslySetInnerHTML={{ __html: filter.svg }}
        />
      ) : null}

      {/* Masked LiquidGlass Refraction Collar — bends & RGB-splits overlapping Auras
          STRICTLY inside the sculpted crystal outline around the Kanji (zero Mercury overlap!) */}
      {!compact && maskUrl && backdrop !== 'none' ? (
        <div
          data-testid="aether-refract-collar"
          style={{
            position: 'absolute',
            inset: 0,
            width,
            height,
            backgroundColor:
              mode === 'pending'
                ? `rgb(${bodyR} ${bodyG} ${bodyB} / ${optics.bodyTintAlpha})`
                : `rgb(${bodyR} ${bodyG} ${bodyB} / ${(optics.bodyTintAlpha * 1.45).toFixed(4)})`,
            backdropFilter: backdrop,
            WebkitBackdropFilter: backdrop,
            maskImage: `url("${maskUrl}")`,
            WebkitMaskImage: `url("${maskUrl}")`,
            maskSize: '100% 100%',
            WebkitMaskSize: '100% 100%',
            maskRepeat: 'no-repeat',
            WebkitMaskRepeat: 'no-repeat',
            pointerEvents: 'none',
          }}
        />
      ) : null}

      {/* 60fps 3D Faceted Crystal Outline Shader & Corner Diamond Star-Caustics */}
      <canvas
        ref={specCanvasRef}
        style={{
          position: 'absolute',
          inset: 0,
          width,
          height,
          borderRadius,
          pointerEvents: 'none',
          display: 'block',
        }}
      />
    </div>
  );
};

export default AetherLiquidGlass;
