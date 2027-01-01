import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAuraSpectrumLightField,
  DEFAULT_SPECTRUM_MIXER_PARAMS,
  getSpectrumTierEvolutionProfile,
  SPECTRUM_KEY_GEO,
  SPECTRUM_KEY_SPILL,
  SPECTRUM_LIGHT_COUNT,
  SPECTRUM_LOOP_SEC,
  sampleSpectrumTrack,
  seamForSpectrumTrack,
  stepCriticallyDampedSpring,
} from './spectrumAuraMath';

test('sampleSpectrumTrack produces finite, smooth, cyclic-continuous 12-source choreography across the loop and seam', () => {
  const geo = SPECTRUM_KEY_GEO.map((g, k) => [...g, ...SPECTRUM_KEY_SPILL[k]]);
  const seam = seamForSpectrumTrack(geo, 0, 6, 4);
  const outA = new Float32Array(geo[0].length);
  const outB = new Float32Array(geo[0].length);

  for (let t = 0; t <= SPECTRUM_LOOP_SEC; t += 0.37) {
    sampleSpectrumTrack(geo, seam, t, outA, true);
    for (let j = 0; j < outA.length; j++) {
      assert.ok(Number.isFinite(outA[j]), `Non-finite choreography value at t=${t}, j=${j}`);
    }
  }

  // Verify smooth continuity right across the loop wrap t=0 vs t=17
  sampleSpectrumTrack(geo, seam, 0, outA, true);
  sampleSpectrumTrack(geo, seam, SPECTRUM_LOOP_SEC, outB, true);
  for (let j = 0; j < outA.length; j++) {
    assert.ok(Math.abs(outA[j] - outB[j]) < 1e-4, `Loop wrap mismatch at j=${j}`);
  }
});

test('buildAuraSpectrumLightField assigns distinct recognizable Sakura and Aurora territories without graying them out', () => {
  const field = buildAuraSpectrumLightField({
    tierLevels: { sakura: 5, aurora: 5 },
    clockSec: 4.2,
    params: DEFAULT_SPECTRUM_MIXER_PARAMS,
  });

  assert.equal(field.activeAuraCount, 2);
  assert.equal(field.maxTierLevel, 5);

  let sakuraCount = 0;
  let auroraCount = 0;
  let sakuraRedSum = 0;
  let sakuraGreenSum = 0;
  let auroraGreenSum = 0;
  let auroraRedSum = 0;

  for (let i = 0; i < SPECTRUM_LIGHT_COUNT; i++) {
    const owner = field.sourceOwners[i];
    const r = field.color[i * 3];
    const g = field.color[i * 3 + 1];
    const b = field.color[i * 3 + 2];
    assert.ok(r >= 0 && r <= 1 && g >= 0 && g <= 1 && b >= 0 && b <= 1);
    if (owner === 'sakura') {
      sakuraCount++;
      sakuraRedSum += r;
      sakuraGreenSum += g;
    } else if (owner === 'aurora') {
      auroraCount++;
      auroraGreenSum += g;
      auroraRedSum += r;
    }
  }

  assert.equal(sakuraCount, 6);
  assert.equal(auroraCount, 6);
  // Sakura lights must stay distinctly pink/magenta (red > green)
  assert.ok(sakuraRedSum > sakuraGreenSum * 1.4, 'Sakura sources should retain pink/magenta dominance');
  // Aurora lights must stay distinctly emerald/teal (green > red)
  assert.ok(auroraGreenSum > auroraRedSum * 2.0, 'Aurora sources should retain emerald/teal dominance');
});

test('Spectrum tier progression T1 -> T5 scales active source count, coverage, luminosity, and edge prism monotonically', () => {
  const profiles = [1, 2, 3, 4, 5].map((t) => getSpectrumTierEvolutionProfile(t));
  for (let i = 1; i < profiles.length; i++) {
    assert.ok(profiles[i].activeSourceBudget > profiles[i - 1].activeSourceBudget);
    assert.ok(profiles[i].coverage > profiles[i - 1].coverage);
    assert.ok(profiles[i].luminosityScale > profiles[i - 1].luminosityScale);
    assert.ok(profiles[i].prismScale > profiles[i - 1].prismScale);
  }

  // Also verify T0 / excluded special-FX-only cards return 0 active color Auras
  const solarisOnly = buildAuraSpectrumLightField({
    tierLevels: { solaris: 5, mercury: 4, kotodama: 5 },
    clockSec: 2.0,
    params: DEFAULT_SPECTRUM_MIXER_PARAMS,
  });
  assert.equal(solarisOnly.activeAuraCount, 0);
  assert.equal(solarisOnly.coverage, 0);
});

test('stepCriticallyDampedSpring converges smoothly toward target without divergence', () => {
  const s = { x: 0, v: 0 };
  for (let i = 0; i < 120; i++) {
    stepCriticallyDampedSpring(s, 1.0, 1 / 60, 6);
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.v));
    assert.ok(s.x <= 1.01, `Critically damped spring should not overshoot (got ${s.x})`);
  }
  assert.ok(Math.abs(s.x - 1.0) < 0.005, `Spring should converge near 1.0 (got ${s.x})`);
});
