import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLunarLightDir,
  getTsukiyomiTierEvolutionProfile,
  resolveTsukiyomiPalette,
  sampleLunarCirrusBand,
} from './tsukiyomiLunarMath';

test('Tsukiyomi T1–T5 evolution profiles progress strictly from crescent glimmer to sovereign full moon', () => {
  const tiers = [1, 2, 3, 4, 5].map((t) => getTsukiyomiTierEvolutionProfile(t));

  for (let i = 1; i < tiers.length; i++) {
    assert.ok(
      tiers[i].defaultPhase > tiers[i - 1].defaultPhase,
      `T${i + 1} phase should exceed T${i}`
    );
    assert.ok(
      tiers[i].moonRadius > tiers[i - 1].moonRadius,
      `T${i + 1} moonRadius should exceed T${i}`
    );
    assert.ok(
      tiers[i].surfaceRelief > tiers[i - 1].surfaceRelief,
      `T${i + 1} surfaceRelief should exceed T${i}`
    );
    assert.ok(
      tiers[i].aureoleStrength > tiers[i - 1].aureoleStrength,
      `T${i + 1} aureoleStrength should exceed T${i}`
    );
    assert.ok(
      tiers[i].cirrusDensity > tiers[i - 1].cirrusDensity,
      `T${i + 1} cirrusDensity should exceed T${i}`
    );
    assert.ok(
      tiers[i].iceHaloStrength >= tiers[i - 1].iceHaloStrength,
      `T${i + 1} iceHaloStrength should be monotonic`
    );
  }

  assert.equal(tiers[0].hasParaselenae, false);
  assert.equal(tiers[3].hasParaselenae, false);
  assert.equal(tiers[4].hasParaselenae, true);
  assert.ok(tiers[4].defaultPhase >= 0.92, 'T5 should culminate in full lunar illumination');
});

test('resolveTsukiyomiPalette preserves cool indigo, pale violet, and silver moonlight at 0 tint', () => {
  const base = resolveTsukiyomiPalette([1, 0.2, 0.1], 0);
  // Cool indigo sky: blue strictly dominates red
  assert.ok(base.midnightSkyRgb[2] > base.midnightSkyRgb[0]);
  assert.ok(base.indigoRgb[2] > base.indigoRgb[0] * 2);
  // Cool silver moonlight is bright and neutral-cool
  assert.ok(base.silverLightRgb[0] > 0.88 && base.silverLightRgb[2] > 0.95);
  // Pale violet glow has balanced blue/violet presence
  assert.ok(base.paleVioletRgb[2] > base.paleVioletRgb[1]);

  // Tinting shifts indigo smoothly toward custom hue without blowing out silver legibility
  const warmTinted = resolveTsukiyomiPalette([0.95, 0.72, 0.45], 0.85);
  assert.ok(warmTinted.indigoRgb[0] > base.indigoRgb[0]);
  assert.ok(warmTinted.silverLightRgb[0] > 0.8);
});

test('computeLunarLightDir returns unit vectors transitioning accurately from new to full moon', () => {
  const newDir = computeLunarLightDir(0.0);
  const crescentDir = computeLunarLightDir(0.22);
  const quarterDir = computeLunarLightDir(0.5);
  const fullDir = computeLunarLightDir(1.0);

  for (const dir of [newDir, crescentDir, quarterDir, fullDir]) {
    const mag = Math.hypot(dir[0], dir[1], dir[2]);
    assert.ok(Math.abs(mag - 1) < 1e-5, `expected unit light vector, got length ${mag}`);
  }

  assert.ok(newDir[2] < -0.9, 'new moon light should originate from behind orb');
  assert.ok(crescentDir[0] > 0.4 && crescentDir[2] < 0, 'waxing crescent grazes side-back limb');
  assert.ok(Math.abs(quarterDir[2]) < 0.22, 'quarter moon light is nearly perpendicular to view');
  assert.ok(fullDir[2] > 0.95, 'full moon light comes almost directly from camera side');
});

test('sampleLunarCirrusBand produces smooth, finite, forward-scattered silver mist curves', () => {
  const pts = sampleLunarCirrusBand(1, 3, 2.5, 0.5, 0.42, 0.1, -0.05, 20);
  assert.equal(pts.length, 21);

  for (const p of pts) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    assert.ok(p.widthFactor >= 0 && p.widthFactor <= 1);
    assert.ok(p.silverLit >= 0 && p.silverLit <= 1);
  }

  // Endpoints taper smoothly to zero
  assert.ok(pts[0].widthFactor < 0.02);
  assert.ok(pts[pts.length - 1].widthFactor < 0.02);
  // Center near the moon receives stronger silver scattering than far edges
  const midLit = pts[10].silverLit;
  const edgeLit = pts[0].silverLit;
  assert.ok(midLit > edgeLit, 'cirrus near lunar disc should catch brighter silver scattering');
});
