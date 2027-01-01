// =============================================================================
// AETHER LIQUID GLASS — GLYPH-OUTLINE CUT-CRYSTAL OPTICAL ENGINE
// Pure math for computing a faceted diamond-crystal outline collar strictly
// AROUND the Kanji glyph's Euclidean SDF contour (d > 0), with:
//   1. Zero overlap inside the Kanji strokes (d <= 0) — leaves Mercury Font &
//      Kanji typography 100% untouched.
//   2. Zero overlap with the card outer perimeter — leaves Mercury Bevel 100%
//      untouched.
//   3. Snell's-law LiquidGlass displacement map + exact PNG alpha mask so
//      Chromium's `backdrop-filter: url(#id)` physically bends & chromatically
//      splits overlapping Auras strictly through the crystal outline halo.
//   4. Precomputed 3D faceted crystal surface normals, seam ridges, and peak
//      corner glint points for blazing-fast pointer-reactive prismatic shading.
// =============================================================================

export interface Vec2 {
  x: number;
  y: number;
}

export interface CrystalGlintPoint {
  x: number; // logical card px
  y: number; // logical card px
  nx: number; // outward normal x
  ny: number; // outward normal y
  weight: number; // 0.5..1.5 prominence
}

export interface GlyphCrystalMapOptions {
  /** Signed distance field in logical card pixels (<0 inside kanji, 0 on edge, >0 outside). */
  sdfDistances: Float32Array;
  sdfWidth: number;
  sdfHeight: number;
  cardWidth: number;
  cardHeight: number;
  tier: number; // 1..5
  facetDepth: number; // 0.1..1.0
  refraction: number; // 0.0..1.0
  /** Render resolution multiplier for displacement & geometry maps. */
  mapScale?: number;
}

export interface GlyphCrystalGeometry {
  width: number;
  height: number;
  /** Packed RGBA displacement map for SVG feDisplacementMap (R=dx, G=dy, B=spec, A=mask). */
  displacementData: Uint8ClampedArray;
  /** Packed RGBA mask PNG for CSS mask-image so backdrop-filter touches ONLY the crystal outline. */
  maskData: Uint8ClampedArray;
  /** Per-pixel alpha (0..1) inside the crystal outline collar (0 inside kanji & outside collar). */
  alpha: Float32Array;
  /** Per-pixel 3D quantized crystal facet normals (nx, ny, nz). */
  nx: Float32Array;
  ny: Float32Array;
  nz: Float32Array;
  /** Per-pixel structural crystal ridge masks (0..1). */
  innerRidge: Float32Array;
  spineRidge: Float32Array;
  outerRidge: Float32Array;
  facetSeam: Float32Array;
  /** Normalized radial position across collar (0 at kanji edge -> 1 at outer crystal edge). */
  radialT: Float32Array;
  /** Discrete facet plane index for subtle per-facet brilliance variation. */
  facetId: Uint8Array;
  /** Active bounding box in map pixels for fast per-frame shading loops. */
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  /** High-curvature crystal corners for crisp prismatic star-caustics. */
  glintPoints: CrystalGlintPoint[];
  /** Computed nominal outline width in logical card pixels. */
  outlineWidthPx: number;
}

export interface LiquidGlassFilterOptions {
  id: string;
  mapUrl: string;
  width: number;
  height: number;
  scale: number;
  aberration: number;
  frost: number;
}

/** Squircle-dome slope -> Snell's-law bend (IOR 1.5). `x` = 0 at bevel rim, 1 at flat top. */
export function bendFromDepth(x: number): number {
  const u = 1 - Math.min(1, Math.max(0, x));
  const denom = (1 - u ** 4) ** 0.75;
  if (denom < 1e-6) return 0;
  const thetaI = Math.atan(Math.min(u ** 3 / denom, 8));
  const sinT = Math.sin(thetaI) / 1.5;
  if (sinT >= 1) return Math.sin(thetaI);
  return Math.sin(thetaI - Math.asin(sinT));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Bilinear sample of the glyph Euclidean SDF at normalized [0..1] card coordinates. */
export function sampleGlyphSdfBilinear(
  distances: Float32Array,
  sdfW: number,
  sdfH: number,
  u: number,
  v: number
): number {
  const gx = Math.max(0, Math.min(sdfW - 1.001, u * sdfW - 0.5));
  const gy = Math.max(0, Math.min(sdfH - 1.001, v * sdfH - 0.5));
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = Math.min(sdfW - 1, x0 + 1);
  const y1 = Math.min(sdfH - 1, y0 + 1);
  const fx = gx - x0;
  const fy = gy - y0;

  const row0 = y0 * sdfW;
  const row1 = y1 * sdfW;
  const d00 = distances[row0 + x0];
  const d10 = distances[row0 + x1];
  const d01 = distances[row1 + x0];
  const d11 = distances[row1 + x1];

  const top = d00 + (d10 - d00) * fx;
  const bot = d01 + (d11 - d01) * fx;
  return top + (bot - top) * fy;
}

/**
 * Computes the complete glyph-outline crystal displacement map, alpha mask,
 * 3D faceted normal buffers, ridge masks, and corner glint anchors strictly
 * outside the Kanji contour (d > 0) and strictly inside the card safe zone.
 */
export function computeGlyphCrystalMaps(
  opts: GlyphCrystalMapOptions
): GlyphCrystalGeometry {
  const {
    sdfDistances,
    sdfWidth,
    sdfHeight,
    cardWidth,
    cardHeight,
    tier,
    facetDepth,
    refraction,
  } = opts;

  const mapScale = opts.mapScale ?? 1;
  const W = Math.max(2, Math.round(cardWidth * mapScale));
  const H = Math.max(2, Math.round(cardHeight * mapScale));
  const total = W * H;

  const displacementData = new Uint8ClampedArray(total * 4);
  const maskData = new Uint8ClampedArray(total * 4);
  const alphaArr = new Float32Array(total);
  const nxArr = new Float32Array(total);
  const nyArr = new Float32Array(total);
  const nzArr = new Float32Array(total);
  const innerRidge = new Float32Array(total);
  const spineRidge = new Float32Array(total);
  const outerRidge = new Float32Array(total);
  const facetSeam = new Float32Array(total);
  const radialT = new Float32Array(total);
  const facetId = new Uint8Array(total);

  // Pre-fill neutral displacement (128, 128, 0, 0) everywhere outside crystal outline
  for (let i = 0; i < total; i++) {
    const idx = i << 2;
    displacementData[idx] = 128;
    displacementData[idx + 1] = 128;
    displacementData[idx + 2] = 0;
    displacementData[idx + 3] = 0;
  }

  const effTier = Math.max(1, Math.min(5, Math.round(tier)));
  const effFacetDepth = Math.max(0.1, Math.min(1.0, facetDepth));
  const effRefraction = Math.max(0, Math.min(1.0, refraction));

  // Scale collar width cleanly with card size, tier (T1->T5), and Facet Depth
  const cardRatio = cardWidth / 264;
  const outlineWidthPx =
    (5.2 + (effTier - 1) * 2.45) * (0.62 + effFacetDepth * 0.58) * cardRatio;

  // Keep crystal collar strictly away from card perimeter so Mercury's bevel border NEVER overlaps!
  const borderGuardPx = Math.max(11 * cardRatio, cardWidth * 0.068);
  const borderFadePx = Math.max(4 * cardRatio, 6 * cardRatio);

  // Number of crisp radial diamond bevel sectors around the glyph contour
  const sectorCount = Math.round(12 + effFacetDepth * 14); // 13..26 crisp facets
  const spinePos = 0.44; // raised beveled diamond crown ridge position inside outline collar
  const aaPx = Math.max(0.65, 1.05 / Math.max(0.75, mapScale));

  const du = 1 / Math.max(1, W);
  const dv = 1 / Math.max(1, H);
  const slabStrength = 0.28 + effRefraction * 0.52;
  const rimSnellStrength = 0.48 + effRefraction * 0.52;

  let minX = W;
  let maxX = 0;
  let minY = H;
  let maxY = 0;

  // Candidate glint peaks along the raised crystal spine
  const glintCandidates: Array<{ x: number; y: number; nx: number; ny: number; score: number }> = [];

  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / H;
    const cardY = v * cardHeight;
    const distFromEdgeY = Math.min(cardY, cardHeight - cardY);
    if (distFromEdgeY < borderGuardPx * 0.65) continue;

    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      const cardX = u * cardWidth;
      const distFromEdgeX = Math.min(cardX, cardWidth - cardX);
      const distFromCardEdge = Math.min(distFromEdgeX, distFromEdgeY);
      if (distFromCardEdge < borderGuardPx * 0.65) continue;

      // Exact Euclidean signed distance in logical card pixels
      const d = sampleGlyphSdfBilinear(sdfDistances, sdfWidth, sdfHeight, u, v);

      // STRICT ZERO-OVERLAP GUARANTEE:
      // Inside Kanji strokes (d <= 0.1) is 100% untouched (Mercury font / Kanji fill owns it!)
      if (d <= 0.1 || d > outlineWidthPx * 1.38 + aaPx) continue;

      // Smooth outward SDF gradient normal (nx, ny)
      const dxSdf =
        sampleGlyphSdfBilinear(sdfDistances, sdfWidth, sdfHeight, Math.min(1, u + du), v) -
        sampleGlyphSdfBilinear(sdfDistances, sdfWidth, sdfHeight, Math.max(0, u - du), v);
      const dySdf =
        sampleGlyphSdfBilinear(sdfDistances, sdfWidth, sdfHeight, u, Math.min(1, v + dv)) -
        sampleGlyphSdfBilinear(sdfDistances, sdfWidth, sdfHeight, u, Math.max(0, v - dv));
      const gLen = Math.hypot(dxSdf, dySdf) || 1;
      const nx = dxSdf / gLen;
      const ny = dySdf / gLen;

      // Faceted polygonal outer crystal contour modulation (sharp crystal points instead of puffy tube)
      const theta = Math.atan2(ny, nx); // -PI..PI
      const crystalMod =
        0.84 +
        0.15 * Math.abs(Math.cos(theta * 4 + 0.42)) +
        0.12 * Math.abs(Math.cos(theta * 6 - 0.68)) * effFacetDepth +
        0.06 * Math.abs(Math.cos(theta * 3 + 1.15));
      const localOuterPx = outlineWidthPx * crystalMod;

      if (d >= localOuterPx + aaPx) continue;

      // Anti-aliased inner contact (starts cleanly outside d=0) and outer diamond edge
      const innerA = smoothstep(0.1, 0.1 + aaPx * 0.95, d);
      const outerA = 1 - smoothstep(localOuterPx - aaPx, localOuterPx + aaPx * 0.6, d);
      const borderGuardA = smoothstep(borderGuardPx, borderGuardPx + borderFadePx, distFromCardEdge);
      const alpha = innerA * outerA * borderGuardA;
      if (alpha <= 0.004) continue;

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      const t = Math.max(0, Math.min(1, d / Math.max(1, localOuterPx)));
      const i = y * W + x;

      // Quantize contour azimuth into sharp flat-cut diamond facet planes + spatial crystal cleavage
      const normAngle = (theta + Math.PI) / (2 * Math.PI); // 0..1
      const spatialBreak =
        ((cardX * 0.013 - cardY * 0.011) * (0.4 + effFacetDepth * 0.8)) % 1;
      const sectorRaw = normAngle * sectorCount + Math.sin(spatialBreak * Math.PI * 2) * 0.32;
      const sectorIndex = Math.floor(sectorRaw);
      const sectorFrac = sectorRaw - sectorIndex; // 0..1 within facet plane
      const sectorCenterAngle =
        ((sectorIndex + 0.5) / sectorCount) * (2 * Math.PI) - Math.PI;

      // Quantized flat facet direction blended cleanly with smooth contour normal for optical cohesion
      const qx = Math.cos(sectorCenterAngle);
      const qy = Math.sin(sectorCenterAngle);
      const facBlend = 0.68;
      const fnxRaw = qx * facBlend + nx * (1 - facBlend);
      const fnyRaw = qy * facBlend + ny * (1 - facBlend);
      const fnLen = Math.hypot(fnxRaw, fnyRaw) || 1;
      const fnx = fnxRaw / fnLen;
      const fny = fnyRaw / fnLen;

      // Double-bevel diamond roof profile across the outline band:
      //   t < spinePos: inner rising bevel face tilting INWARD toward Kanji edge
      //   t >= spinePos: outer descending bevel face tilting OUTWARD with Snell rim curve
      const isOuterFace = t >= spinePos;
      let bevelSlope: number;
      let snellBend: number;
      if (!isOuterFace) {
        const localT = t / spinePos; // 0 at kanji edge -> 1 at spine
        bevelSlope = -(0.82 - localT * 0.24);
        snellBend = -bendFromDepth(localT) * 0.72;
      } else {
        const localT = (t - spinePos) / Math.max(0.05, 1 - spinePos); // 0 at spine -> 1 at outer rim
        bevelSlope = 0.58 + localT * 0.36;
        snellBend = bendFromDepth(1 - localT);
      }

      // 3D faceted crystal surface normal (unit vector)
      const n3xRaw = fnx * bevelSlope;
      const n3yRaw = fny * bevelSlope;
      const n3zRaw = Math.sqrt(Math.max(0.18, 1 - Math.min(0.82, n3xRaw * n3xRaw + n3yRaw * n3yRaw)));
      const n3Len = Math.hypot(n3xRaw, n3yRaw, n3zRaw) || 1;

      const n3x = n3xRaw / n3Len;
      const n3y = n3yRaw / n3Len;
      const n3z = n3zRaw / n3Len;

      // Sharp structural crystal ridges (inner kanji hug, raised diamond spine, outer cut edge, facet seams)
      const innerR = Math.exp(-Math.pow((d - 0.85 * cardRatio) / Math.max(0.7, 1.15 * cardRatio), 2));
      const spineDistPx = Math.abs(d - localOuterPx * spinePos);
      const spineR = Math.exp(-Math.pow(spineDistPx / Math.max(0.75, 1.35 * cardRatio), 2));
      const outerDistPx = Math.abs(localOuterPx - d);
      const outerR = Math.exp(-Math.pow(outerDistPx / Math.max(0.7, 1.3 * cardRatio), 2));

      // Crisp radial facet cut seams between adjacent angular diamond planes
      const distToSeam = Math.min(sectorFrac, 1 - sectorFrac);
      const seamWidth = Math.max(0.035, 0.085 - effFacetDepth * 0.025);
      const seamR = (1 - smoothstep(0, seamWidth, distToSeam)) * (0.45 + 0.55 * Math.sin(t * Math.PI));

      // Store geometry buffers
      alphaArr[i] = alpha;
      nxArr[i] = n3x;
      nyArr[i] = n3y;
      nzArr[i] = n3z;
      innerRidge[i] = innerR;
      spineRidge[i] = spineR;
      outerRidge[i] = outerR;
      facetSeam[i] = seamR;
      radialT[i] = t;
      facetId[i] = ((sectorIndex + (isOuterFace ? 17 : 0)) & 63) >>> 0;

      // Unified LiquidGlass Snell displacement vector for SVG <feDisplacementMap>
      const dispX = (fnx * bevelSlope * slabStrength + nx * snellBend * rimSnellStrength) * alpha;
      const dispY = (fny * bevelSlope * slabStrength + ny * snellBend * rimSnellStrength) * alpha;
      const clampedX = Math.max(-1, Math.min(1, dispX));
      const clampedY = Math.max(-1, Math.min(1, dispY));
      const specChannel = Math.max(innerR, spineR, outerR, seamR * 0.85) * alpha;

      const idx = i << 2;
      displacementData[idx] = Math.round(128 + clampedX * 127);
      displacementData[idx + 1] = Math.round(128 + clampedY * 127);
      displacementData[idx + 2] = Math.round(Math.max(0, Math.min(1, specChannel)) * 255);
      displacementData[idx + 3] = Math.round(alpha * 255);

      maskData[idx] = 255;
      maskData[idx + 1] = 255;
      maskData[idx + 2] = 255;
      maskData[idx + 3] = Math.round(alpha * 255);

      // Collect sharp diamond ridge intersections for prismatic star-caustics
      if (spineR > 0.72 && seamR > 0.52 && alpha > 0.75) {
        // Estimate local curvature via second-order SDF gradient variation
        const dRight = sampleGlyphSdfBilinear(sdfDistances, sdfWidth, sdfHeight, Math.min(1, u + du * 2), v);
        const dLeft = sampleGlyphSdfBilinear(sdfDistances, sdfWidth, sdfHeight, Math.max(0, u - du * 2), v);
        const dDown = sampleGlyphSdfBilinear(sdfDistances, sdfWidth, sdfHeight, u, Math.min(1, v + dv * 2));
        const dUp = sampleGlyphSdfBilinear(sdfDistances, sdfWidth, sdfHeight, u, Math.max(0, v - dv * 2));
        const curv = Math.abs(dRight + dLeft + dDown + dUp - 4 * d);
        const score = spineR * seamR * (0.65 + curv * 1.8) * crystalMod;
        glintCandidates.push({ x: cardX, y: cardY, nx: fnx, ny: fny, score });
      }
    }
  }

  // Non-maximum suppression: pick well-spaced peak crystal corners around the Kanji
  glintCandidates.sort((a, b) => b.score - a.score);
  const maxGlints = 3 + effTier; // 4 at T1 -> 8 at T5
  const minSpacingSq = Math.pow(Math.max(18, cardWidth * 0.145), 2);
  const glintPoints: CrystalGlintPoint[] = [];

  for (const cand of glintCandidates) {
    if (glintPoints.length >= maxGlints) break;
    let tooClose = false;
    for (const kept of glintPoints) {
      const dx = cand.x - kept.x;
      const dy = cand.y - kept.y;
      if (dx * dx + dy * dy < minSpacingSq) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) {
      glintPoints.push({
        x: cand.x,
        y: cand.y,
        nx: cand.nx,
        ny: cand.ny,
        weight: Math.min(1.45, Math.max(0.65, 0.75 + cand.score * 0.45)),
      });
    }
  }

  if (minX > maxX) {
    minX = 0;
    maxX = 0;
    minY = 0;
    maxY = 0;
  }

  return {
    width: W,
    height: H,
    displacementData,
    maskData,
    alpha: alphaArr,
    nx: nxArr,
    ny: nyArr,
    nz: nzArr,
    innerRidge,
    spineRidge,
    outerRidge,
    facetSeam,
    radialT,
    facetId,
    minX,
    maxX,
    minY,
    maxY,
    glintPoints,
    outlineWidthPx,
  };
}

/**
 * Builds the exact SVG filter string for Chromium `backdrop-filter: url(#id)`
 * with optional 3-channel RGB chromatic dispersion and post-refraction frost.
 */
export function buildLiquidGlassFilterSvg({
  id,
  mapUrl,
  width,
  height,
  scale,
  aberration,
  frost,
}: LiquidGlassFilterOptions): string {
  const safeScale = Math.max(0, scale);
  const safeAberration = Math.max(0, aberration);
  const safeFrost = Math.max(0, frost);

  const pad = Math.ceil(safeScale + safeAberration + 4);
  const px = (pad / Math.max(1, width)) * 100;
  const py = (pad / Math.max(1, height)) * 100;
  const region = `x="-${px.toFixed(3)}%" y="-${py.toFixed(3)}%" width="${(100 + 2 * px).toFixed(3)}%" height="${(100 + 2 * py).toFixed(3)}%"`;

  const map = `<feImage href="${mapUrl}" xlink:href="${mapUrl}" x="0" y="0" width="${width}" height="${height}" result="map" preserveAspectRatio="none"/>`;
  const displace = (s: number, result: string) =>
    `<feDisplacementMap in="SourceGraphic" in2="map" scale="${s.toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="${result}"/>`;

  const body =
    safeAberration <= 0.05
      ? `${displace(safeScale, 'rgb')}`
      : `${displace(safeScale + safeAberration, 'dispR')}
  <feColorMatrix in="dispR" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red"/>
  ${displace(safeScale, 'dispG')}
  <feColorMatrix in="dispG" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="green"/>
  ${displace(Math.max(0, safeScale - safeAberration), 'dispB')}
  <feColorMatrix in="dispB" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="blue"/>
  <feBlend in="red" in2="green" mode="screen" result="rg"/>
  <feBlend in="rg" in2="blue" mode="screen" result="rgb"/>`;

  const blurNode =
    safeFrost > 0.02
      ? `\n  <feGaussianBlur in="rgb" stdDeviation="${safeFrost.toFixed(2)}"/>`
      : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="0" height="0" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden"><filter id="${id}" color-interpolation-filters="sRGB" ${region}>
  ${map}
  ${body}${blurNode}
</filter></svg>`;
}
