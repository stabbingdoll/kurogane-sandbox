import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bendFromDepth,
  buildLiquidGlassFilterSvg,
  computeGlyphCrystalMaps,
} from './aetherLiquidGlassMath';

/** Builds a synthetic circular glyph SDF centered in the card (radius in logical card px). */
function makeCircleGlyphSdf(
  sdfW: number,
  sdfH: number,
  cardW: number,
  cardH: number,
  glyphRadiusPx: number
): Float32Array {
  const out = new Float32Array(sdfW * sdfH);
  const cx = cardW * 0.5;
  const cy = cardH * 0.5;
  for (let y = 0; y < sdfH; y++) {
    const py = ((y + 0.5) / sdfH) * cardH;
    for (let x = 0; x < sdfW; x++) {
      const px = ((x + 0.5) / sdfW) * cardW;
      out[y * sdfW + x] = Math.hypot(px - cx, py - cy) - glyphRadiusPx;
    }
  }
  return out;
}

test('glyph crystal outline has ZERO overlap inside kanji interior (d <= 0) and ZERO overlap at card border', () => {
  const cardW = 264;
  const cardH = 348;
  const sdfW = 132;
  const sdfH = 174;
  const glyphRadius = 46;
  const sdf = makeCircleGlyphSdf(sdfW, sdfH, cardW, cardH, glyphRadius);

  const geom = computeGlyphCrystalMaps({
    sdfDistances: sdf,
    sdfWidth: sdfW,
    sdfHeight: sdfH,
    cardWidth: cardW,
    cardHeight: cardH,
    tier: 5,
    facetDepth: 1.0,
    refraction: 0.88,
    mapScale: 0.5,
  });

  const pxAt = (x: number, y: number) => {
    const i = y * geom.width + x;
    const idx = i << 2;
    return {
      alpha: geom.alpha[i],
      maskAlpha: geom.maskData[idx + 3],
      dispR: geom.displacementData[idx],
      dispG: geom.displacementData[idx + 1],
      dispA: geom.displacementData[idx + 3],
    };
  };

  // 1. Center of the Kanji glyph (Mercury font interior) MUST be 100% transparent & neutral
  const center = pxAt(Math.floor(geom.width * 0.5), Math.floor(geom.height * 0.5));
  assert.equal(center.alpha, 0);
  assert.equal(center.maskAlpha, 0);
  assert.equal(center.dispR, 128);
  assert.equal(center.dispG, 128);
  assert.equal(center.dispA, 0);

  // 2. Outer card perimeter (Mercury machined bevel border) MUST be 100% transparent & neutral
  const topBorder = pxAt(Math.floor(geom.width * 0.5), 2);
  const leftBorder = pxAt(2, Math.floor(geom.height * 0.5));
  assert.equal(topBorder.alpha, 0);
  assert.equal(topBorder.maskAlpha, 0);
  assert.equal(leftBorder.alpha, 0);
  assert.equal(leftBorder.maskAlpha, 0);

  // 3. Pixel directly outside the Kanji edge (d ~ +8px) MUST be active crystal with refraction bend
  const outlineX = Math.round(((cardW * 0.5 + glyphRadius + 8) / cardW) * geom.width);
  const outlineY = Math.round(geom.height * 0.5);
  const collar = pxAt(outlineX, outlineY);
  assert.ok(collar.alpha > 0.8, `expected strong crystal outline alpha, got ${collar.alpha}`);
  assert.ok(collar.maskAlpha > 200, `expected opaque mask in crystal collar, got ${collar.maskAlpha}`);
  assert.ok(
    Math.abs(collar.dispR - 128) > 10 || Math.abs(collar.dispG - 128) > 10,
    `expected Snell displacement in crystal collar, got R=${collar.dispR}, G=${collar.dispG}`
  );

  // 4. Peak glint corners should be extracted along the crystal outline
  assert.ok(geom.glintPoints.length >= 3, 'expected at least 3 crystal glint vertices');
});

test('crystal outline collar width scales monotonically across T1 -> T5 and Facet Depth', () => {
  const sdf = makeCircleGlyphSdf(66, 87, 264, 348, 42);
  const t1 = computeGlyphCrystalMaps({
    sdfDistances: sdf,
    sdfWidth: 66,
    sdfHeight: 87,
    cardWidth: 264,
    cardHeight: 348,
    tier: 1,
    facetDepth: 0.3,
    refraction: 0.5,
    mapScale: 0.5,
  });
  const t5 = computeGlyphCrystalMaps({
    sdfDistances: sdf,
    sdfWidth: 66,
    sdfHeight: 87,
    cardWidth: 264,
    cardHeight: 348,
    tier: 5,
    facetDepth: 1.0,
    refraction: 0.9,
    mapScale: 0.5,
  });

  assert.ok(t5.outlineWidthPx > t1.outlineWidthPx * 2);
});

test('Snell bend and SVG filter builder behave as expected', () => {
  assert.ok(bendFromDepth(0.05) > bendFromDepth(0.5));
  assert.equal(bendFromDepth(1.0), 0);

  const chromaticSvg = buildLiquidGlassFilterSvg({
    id: 'lg-glyph-1',
    mapUrl: 'blob:test-glyph',
    width: 264,
    height: 348,
    scale: 36,
    aberration: 4.5,
    frost: 0.2,
  });
  assert.ok(chromaticSvg.includes('id="lg-glyph-1"'));
  assert.ok(chromaticSvg.includes('result="dispR"'));
  assert.ok(chromaticSvg.includes('feGaussianBlur'));
});
