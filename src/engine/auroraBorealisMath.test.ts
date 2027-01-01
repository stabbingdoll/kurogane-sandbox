import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAuroraTierEvolutionProfile,
  resolveAuroraPalette,
  sampleAuroraCurtainRibbon,
  sampleAuroraFlowStream,
} from './auroraBorealisMath';
import type { AuraTierKey } from './globalAuraConfigStore';

test('Aurora T1–T5 evolution profiles progress strictly in curtain layers, ray detail, folding, and spectral richness', () => {
  const tiers: AuraTierKey[] = [1, 2, 3, 4, 5];
  const profiles = tiers.map((t) => getAuroraTierEvolutionProfile(t));

  for (let i = 1; i < profiles.length; i++) {
    const prev = profiles[i - 1];
    const cur = profiles[i];
    assert.ok(cur.curtainLayers > prev.curtainLayers, `T${cur.tier} should add curtain layers`);
    assert.ok(cur.curtainSpan > prev.curtainSpan, `T${cur.tier} should increase curtain span`);
    assert.ok(cur.rayDetail > prev.rayDetail, `T${cur.tier} should sharpen geomagnetic ray detail`);
    assert.ok(cur.foldComplexity > prev.foldComplexity, `T${cur.tier} should enrich wave folding`);
    assert.ok(cur.spectralShift > prev.spectralShift, `T${cur.tier} should deepen spectral shift`);
    assert.ok(cur.streamCount > prev.streamCount, `T${cur.tier} should add weightless light streams`);
    assert.ok(cur.polarStarlight > prev.polarStarlight, `T${cur.tier} should enrich polar starlight`);
  }

  assert.equal(profiles[0].hasZenithCorona, false);
  assert.equal(profiles[3].hasZenithCorona, false);
  assert.equal(profiles[4].hasZenithCorona, true);
});

test('resolveAuroraPalette preserves iconic northern emerald-teal identity at 0 tint and shifts smoothly when tinted', () => {
  const base = resolveAuroraPalette([0.95, 0.25, 0.5], 0);
  // Signature emerald & teal are strongly green/cyan dominant over red
  assert.ok(base.emeraldRgb[1] > base.emeraldRgb[0] * 4, 'emerald must be strongly green-dominant');
  assert.ok(base.tealRgb[1] > base.tealRgb[0] * 3 && base.tealRgb[2] > base.tealRgb[0] * 3, 'teal must be green-cyan');
  assert.ok(base.violetCrownRgb[2] > base.violetCrownRgb[1], 'violet crown retains upper-atmosphere indigo-violet');

  const warmTinted = resolveAuroraPalette([1.0, 0.6, 0.15], 0.9);
  assert.ok(warmTinted.emeraldRgb[0] > base.emeraldRgb[0] + 0.15, 'warm color wheel tint shifts red channel');
  for (const rgb of Object.values(warmTinted)) {
    for (const c of rgb) {
      assert.ok(Number.isFinite(c) && c >= 0 && c <= 1, 'all RGB components remain in [0, 1]');
    }
  }
});

test('sampleAuroraCurtainRibbon produces organic non-repetitive folded points with limb-brightened luminance', () => {
  const pts = sampleAuroraCurtainRibbon(2, 5, 4.2, 1.0, 0.3, -0.2, 32);
  assert.equal(pts.length, 33);

  let minLum = Infinity;
  let maxLum = -Infinity;
  for (const pt of pts) {
    assert.ok(Number.isFinite(pt.x) && Number.isFinite(pt.y));
    assert.ok(pt.rayHeight > 0.05 && pt.rayHeight < 0.7);
    assert.ok(pt.luminance >= 0 && pt.luminance <= 1);
    assert.ok(pt.spectralMix >= 0 && pt.spectralMix <= 1);
    assert.ok(pt.taper >= 0 && pt.taper <= 1);
    minLum = Math.min(minLum, pt.luminance);
    maxLum = Math.max(maxLum, pt.luminance);
  }
  assert.ok(maxLum - minLum > 0.12, 'curtain intensity should vary organically along its fold');
  assert.ok(pts[0].taper < 0.05 && pts[pts.length - 1].taper < 0.05, 'curtain ends taper smoothly');
  assert.ok(pts[16].taper > 0.9, 'curtain mid-span reaches full taper');
});

test('sampleAuroraFlowStream generates smooth tapered ribbons across the card', () => {
  const pts = sampleAuroraFlowStream(1, 4, 2.5, 0.2, -0.1, 20);
  assert.equal(pts.length, 21);
  assert.ok(pts[0].widthFactor < 0.05 && pts[pts.length - 1].widthFactor < 0.05);
  assert.ok(pts[10].widthFactor > 0.92);
  for (const p of pts) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    assert.ok(p.spectralPhase >= 0 && p.spectralPhase <= 1);
  }
});
