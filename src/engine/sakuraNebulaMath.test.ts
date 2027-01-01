import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evalSakuraPetalState,
  evalSakuraPetalTrail,
  getSakuraTierEvolutionProfile,
  resolveSakuraPalette,
  sampleSakuraRibbonCurve,
} from './sakuraNebulaMath';
import type { AuraTierKey } from './globalAuraConfigStore';

test('Sakura T1–T5 evolution profiles progress strictly in nebula depth, blossom heart, ribbons, and petals', () => {
  const tiers: AuraTierKey[] = [1, 2, 3, 4, 5];
  const profiles = tiers.map((t) => getSakuraTierEvolutionProfile(t));

  for (let i = 1; i < profiles.length; i++) {
    const prev = profiles[i - 1];
    const curr = profiles[i];
    assert.ok(curr.nebulaCoverage > prev.nebulaCoverage, `T${curr.tier} nebulaCoverage must exceed T${prev.tier}`);
    assert.ok(curr.mistComplexity > prev.mistComplexity, `T${curr.tier} mistComplexity must exceed T${prev.tier}`);
    assert.ok(curr.ionRimGlow > prev.ionRimGlow, `T${curr.tier} ionRimGlow must exceed T${prev.tier}`);
    assert.ok(curr.blossomHeartStrength > prev.blossomHeartStrength, `T${curr.tier} blossomHeartStrength must exceed T${prev.tier}`);
    assert.ok(curr.ribbonCount > prev.ribbonCount, `T${curr.tier} ribbonCount must exceed T${prev.tier}`);
    assert.ok(curr.petalCount > prev.petalCount, `T${curr.tier} petalCount must exceed T${prev.tier}`);
    assert.ok(curr.trailScale > prev.trailScale, `T${curr.tier} trailScale must exceed T${prev.tier}`);
  }

  assert.equal(profiles[0].blossomHeartStrength, 0);
  assert.equal(profiles[3].hasSovereignFiligree, false);
  assert.equal(profiles[4].hasSovereignFiligree, true);
});

test('resolveSakuraPalette preserves signature pink/magenta foundation at 0 tint and shifts cleanly when tinted', () => {
  const base = resolveSakuraPalette([0.2, 0.9, 0.8], 0);
  // Signature pink/magenta: R clearly dominates G on rose & magenta
  assert.ok(base.roseRgb[0] > base.roseRgb[1] + 0.35, 'base rose keeps signature pink hue');
  assert.ok(base.magentaRgb[0] > base.magentaRgb[1] + 0.45, 'base magenta keeps rich orchid hue');
  assert.ok(base.magentaRgb[2] > base.magentaRgb[1] + 0.2, 'base magenta has orchid-violet blue channel');

  const tinted = resolveSakuraPalette([0.1, 0.85, 0.95], 0.9);
  assert.ok(tinted.roseRgb[2] > base.roseRgb[2], 'custom tint shifts palette toward target hue');
});

test('evalSakuraPetalState & evalSakuraPetalTrail stay finite, bounded, and never streak across wrap seams', () => {
  for (const tier of [1, 3, 5] as AuraTierKey[]) {
    for (let i = 0; i < 16; i++) {
      for (const t of [0.5, 4.2, 11.7]) {
        const st = evalSakuraPetalState(i, t, tier, 0.3, -0.2);
        assert.ok(Number.isFinite(st.x) && Number.isFinite(st.y));
        assert.ok(st.depth >= 0 && st.depth <= 1);
        assert.ok(st.tumbleScale >= 0.25 && st.tumbleScale <= 1.01);
        assert.ok(st.alpha >= 0 && st.alpha <= 1);

        const trail = evalSakuraPetalTrail(i, t, tier, 1.0, 0.3, -0.2, 7);
        assert.ok(trail.length >= 1 && trail.length <= 7);
        for (let k = 1; k < trail.length; k++) {
          const jump = Math.hypot(trail[k].x - trail[k - 1].x, trail[k].y - trail[k - 1].y);
          assert.ok(jump < 0.38, `trail segment jump must stay continuous (got ${jump})`);
        }
      }
    }
  }
});

test('sampleSakuraRibbonCurve generates tapered continuous organic curves', () => {
  const pts = sampleSakuraRibbonCurve(0, 5, 2.5, 0.2, -0.1, 20);
  assert.equal(pts.length, 21);
  assert.ok(pts[0].widthFactor < 0.05, 'ribbon tapers softly at start');
  assert.ok(pts[20].widthFactor < 0.05, 'ribbon tapers softly at end');
  assert.ok(pts[10].widthFactor > 0.9, 'ribbon peaks gracefully near center');
});
