import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AETHER_SEAL_LOOP_SECONDS,
  buildOilSlickRamp,
  buildThermalLut,
  computeGlyphSignedField,
  evalAetherSealShape,
  getAetherTierEvolutionProfile,
  sampleSuperellipseContourPoint,
} from './aetherAlchemyMath';
import type { AuraTierKey } from './globalAuraConfigStore';

test('T1–T5 Aether Alchemy evolution profiles progress strictly in geometry, heat ceiling, and chrome richness', () => {
  const tiers: AuraTierKey[] = [1, 2, 3, 4, 5];
  const profiles = tiers.map((t) => getAetherTierEvolutionProfile(t));

  for (let i = 1; i < profiles.length; i++) {
    const prev = profiles[i - 1];
    const curr = profiles[i];
    assert.ok(curr.sealRadius > prev.sealRadius, `T${curr.tier} sealRadius must exceed T${prev.tier}`);
    assert.ok(
      curr.thermalHeatCeiling > prev.thermalHeatCeiling,
      `T${curr.tier} thermalHeatCeiling must exceed T${prev.tier}`
    );
    assert.ok(
      curr.chromeSaturation > prev.chromeSaturation,
      `T${curr.tier} chromeSaturation must exceed T${prev.tier}`
    );
    assert.ok(
      curr.rimGlintStrength > prev.rimGlintStrength,
      `T${curr.tier} rimGlintStrength must exceed T${prev.tier}`
    );
    assert.ok(
      curr.morphStageCount >= prev.morphStageCount,
      `T${curr.tier} morphStageCount must be >= T${prev.tier}`
    );
  }

  // Meaningful architectural unlocks by tier
  assert.equal(profiles[0].morphStageCount, 1); // T1 static star
  assert.equal(profiles[1].morphStageCount, 2); // T2 star <-> diamond
  assert.equal(profiles[2].morphStageCount, 4); // T3 + circle & squircle
  assert.equal(profiles[3].hasAstralRing, true); // T4 unlocks astral hairline ring
  assert.equal(profiles[3].hasSovereignHalo, false);
  assert.equal(profiles[4].hasSovereignHalo, true); // T5 unlocks sovereign halo & sparks
});

test('evalAetherSealShape is finite, bounded, and wraps seamlessly across loop period', () => {
  for (const tier of [1, 2, 3, 4, 5] as AuraTierKey[]) {
    for (let s = 0; s <= 24; s++) {
      const st = evalAetherSealShape(s * 0.5, tier, 1.0);
      assert.ok(Number.isFinite(st.n) && st.n >= 0.4, `valid n at tier ${tier}`);
      assert.ok(Number.isFinite(st.scale) && st.scale >= 0.7, `valid scale at tier ${tier}`);
      assert.ok(st.clover >= 0 && st.ripple >= 0);
      assert.ok(st.heatFront >= 0 && st.heatFront <= 1);
      const [px, py] = sampleSuperellipseContourPoint(0.7, st, 50);
      assert.ok(Number.isFinite(px) && Number.isFinite(py));
    }
  }

  // T5 wraps smoothly at exact loop period
  const profile5 = getAetherTierEvolutionProfile(5);
  const loopT = AETHER_SEAL_LOOP_SECONDS / profile5.tempoScale;
  const start = evalAetherSealShape(0, 5, 1.0);
  const end = evalAetherSealShape(loopT, 5, 1.0);
  assert.ok(Math.abs(start.n - end.n) < 1e-4, 'T5 superellipse exponent wraps seamlessly');
  assert.ok(Math.abs(start.scale - end.scale) < 1e-4, 'T5 scale wraps seamlessly');
});

test('computeGlyphSignedField produces interior < 0.5, boundary ~ 0.5, and exterior > 0.5', () => {
  const size = 32;
  const alpha = new Uint8Array(size * size);
  // Paint a centered 12x12 solid square glyph (x,y in [10..21])
  for (let y = 10; y <= 21; y++) {
    for (let x = 10; x <= 21; x++) {
      alpha[y * size + x] = 255;
    }
  }

  const sdf = computeGlyphSignedField(alpha, size, size, 8);
  assert.equal(sdf.length, size * size);

  const centerVal = sdf[16 * size + 16]; // deep inside glyph
  const edgeVal = sdf[16 * size + 10];   // right on interior edge
  const cornerVal = sdf[1 * size + 1];   // far outside glyph

  assert.ok(centerVal < 0.25, `center should be well inside (<0.25), got ${centerVal}`);
  assert.ok(edgeVal > centerVal && edgeVal <= 0.52, `edge should be near boundary, got ${edgeVal}`);
  assert.ok(cornerVal > 0.85, `far corner should be outside (>0.85), got ${cornerVal}`);
});

test('buildThermalLut and buildOilSlickRamp generate valid RGBA buffers with expected tonal shifts', () => {
  const coolLut = buildThermalLut(0.24, [0.49, 0.83, 0.99], 0, 256);
  const hotLut = buildThermalLut(1.0, [0.49, 0.83, 0.99], 0, 256);
  assert.equal(coolLut.length, 256 * 4);
  assert.equal(hotLut.length, 256 * 4);

  // T1 cool LUT peak should remain blue-dominant (never incandescent orange/white)
  const coolPeakR = coolLut[(255 * 4) + 0];
  const coolPeakB = coolLut[(255 * 4) + 2];
  assert.ok(coolPeakB > coolPeakR, `T1 cool LUT stays blue-dominant (R=${coolPeakR}, B=${coolPeakB})`);

  // T5 hot LUT should reach bright incandescent peak somewhere along the upper half
  let maxHotLum = 0;
  for (let i = 128; i < 256; i++) {
    const lum = (hotLut[i * 4] + hotLut[i * 4 + 1] + hotLut[i * 4 + 2]) / 3;
    if (lum > maxHotLum) maxHotLum = lum;
  }
  assert.ok(maxHotLum > 235, `T5 thermal LUT reaches incandescent white core (${maxHotLum})`);

  // Oil-slick ramp wraps seamlessly from index 0 to index 255
  const ramp = buildOilSlickRamp(1.0, [0.49, 0.83, 0.99], 0, 256);
  assert.equal(ramp.length, 256 * 4);
  assert.ok(Math.abs(ramp[0] - ramp[255 * 4]) <= 2, 'oil-slick R wraps seamlessly');
  assert.ok(Math.abs(ramp[1] - ramp[255 * 4 + 1]) <= 2, 'oil-slick G wraps seamlessly');
  assert.ok(Math.abs(ramp[2] - ramp[255 * 4 + 2]) <= 2, 'oil-slick B wraps seamlessly');
});

test('computeGlyphSignedField stays Lipschitz-smooth (no Float32 staircasing) on a 192x192 diagonal kanji stroke', () => {
  const size = 192;
  const spread = 18;
  const alpha = new Uint8Array(size * size);
  for (let y = 30; y < 162; y++) {
    for (let x = 30; x < 162; x++) {
      // Diagonal stroke of width ~16px mimicking Kanji strokes like 父
      if (Math.abs(x - y) <= 8) {
        alpha[y * size + x] = 255;
      }
    }
  }
  const sdf = computeGlyphSignedField(alpha, size, size, spread);
  // 1px step in SDF must never jump by more than ~1.5px / (2*spread)
  const maxAllowedDelta = 1.6 / (2 * spread);
  for (let y = 40; y < 150; y++) {
    for (let x = 40; x < 150; x++) {
      const idx = y * size + x;
      const dx = Math.abs(sdf[idx + 1] - sdf[idx]);
      const dy = Math.abs(sdf[idx + size] - sdf[idx]);
      assert.ok(
        dx <= maxAllowedDelta && dy <= maxAllowedDelta,
        `SDF jump too large at (${x},${y}): dx=${dx}, dy=${dy}`
      );
    }
  }
});

