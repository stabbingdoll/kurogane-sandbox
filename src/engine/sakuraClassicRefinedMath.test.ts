import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSakuraCenterSanctuary,
  computeSakuraMultiAuraBlendFactor,
  getSakuraClassicRefinedProfile,
  resolveSakuraClassicPalette,
  sampleRefinedSakuraBreeze,
  sampleRefinedSakuraMote,
  sampleRefinedSakuraPetal,
} from './sakuraClassicRefinedMath';

test('Sakura Classic Refined profile evolves monotonically across T1 to T5', () => {
  const tiers = [1, 2, 3, 4, 5].map((t) => getSakuraClassicRefinedProfile(t));

  for (let i = 1; i < tiers.length; i++) {
    assert.ok(tiers[i].tierNorm > tiers[i - 1].tierNorm, `T${i + 1} tierNorm increases`);
    assert.ok(tiers[i].petalCount > tiers[i - 1].petalCount, `T${i + 1} petalCount increases`);
    assert.ok(tiers[i].breezeCount >= tiers[i - 1].breezeCount, `T${i + 1} breezeCount non-decreasing`);
    assert.ok(tiers[i].baseAlpha > tiers[i - 1].baseAlpha, `T${i + 1} baseAlpha increases`);
  }

  assert.equal(tiers[0].moteCount, 0);
  assert.equal(tiers[0].crestAlpha, 0);
  assert.ok(tiers[1].moteCount >= 4);
  assert.ok(tiers[3].crestAlpha > 0);
  assert.ok(tiers[4].crestAlpha > tiers[3].crestAlpha);
});

test('Sampled Sakura breeze wisps have concentric feathered widths and valid bounds', () => {
  const width = 260;
  const height = 340;
  for (let i = 0; i < 4; i++) {
    const b = sampleRefinedSakuraBreeze({
      index: i,
      count: 4,
      phase: 2.1,
      tier: 5,
      width,
      height,
      spread: 1.0,
      centerClear: 0.62,
      hasOtherColorAura: false,
      pointerX: 0.2,
      pointerY: -0.15,
      compact: false,
    });
    assert.ok(b.x0 >= 0 && b.x0 < b.x1 && b.x1 <= width);
    assert.ok(b.y0 >= 0 && b.y0 <= height);
    assert.ok(b.y1 >= 0 && b.y1 <= height);
    assert.ok(b.outerWidth > b.midWidth);
    assert.ok(b.midWidth > b.coreWidth);
    assert.ok(b.alpha > 0 && b.alpha <= 1.15);
  }
});

test('Sampled Sakura petals and motes stay bounded and balance smoothly in multi-Aura stacks', () => {
  const soloMul = computeSakuraMultiAuraBlendFactor(false, 4);
  const stackMul = computeSakuraMultiAuraBlendFactor(true, 4);
  assert.equal(soloMul, 1.0);
  assert.ok(stackMul >= 0.75 && stackMul < 0.9);

  const centerAtten = computeSakuraCenterSanctuary(0.5, 0.5, 0.85);
  const edgeAtten = computeSakuraCenterSanctuary(0.1, 0.15, 0.85);
  assert.ok(edgeAtten > centerAtten, 'outer framing stays richer than center kanji sanctuary');

  for (let i = 0; i < 12; i++) {
    const p = sampleRefinedSakuraPetal({
      index: i,
      count: 12,
      phase: 1.4,
      tier: 4,
      width: 260,
      height: 340,
      centerClear: 0.62,
      hasOtherColorAura: true,
      pointerX: 0,
      pointerY: 0,
      compact: false,
    });
    assert.ok(p.x >= 0 && p.x <= 260);
    assert.ok(p.flutterX >= 0.45 && p.flutterX <= 1.0);
    assert.ok(p.flutterY >= 0.7 && p.flutterY <= 1.0);
    assert.ok(p.alpha >= 0 && p.alpha <= 0.88);
  }

  const mote = sampleRefinedSakuraMote({
    index: 3,
    count: 10,
    phase: 1.4,
    tier: 4,
    width: 260,
    height: 340,
    hasOtherColorAura: true,
    compact: false,
  });
  assert.ok(mote.x >= 0 && mote.x <= 260);
  assert.ok(mote.y >= 0 && mote.y <= 340);
  assert.ok(mote.radius > 0);
});

test('Sakura Classic palette preserves signature pink/magenta at 0% tint and shifts smoothly', () => {
  const natural = resolveSakuraClassicPalette('#38bdf8', 0);
  assert.equal(natural.roseMid.r, 244);
  assert.equal(natural.roseMid.g, 114);
  assert.equal(natural.roseMid.b, 182);

  const tinted = resolveSakuraClassicPalette('#38bdf8', 0.8);
  assert.ok(tinted.roseMid.b > natural.roseMid.b + 30);
  assert.ok(tinted.pearlBlush.r > 180);
});
