import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCenterSanctuaryFactor,
  computeMultiAuraBlendFactor,
  getAuroraClassicRefinedProfile,
  resolveAuroraClassicPalette,
  sampleAuroraCurtainHemY,
  sampleRefinedAuroraFilament,
  sampleRefinedAuroraVeil,
} from './auroraClassicRefinedMath';

test('Aurora Classic Refined profile evolves monotonically across T1 to T5', () => {
  const tiers = [1, 2, 3, 4, 5].map((t) => getAuroraClassicRefinedProfile(t));

  for (let i = 1; i < tiers.length; i++) {
    assert.ok(tiers[i].tierNorm > tiers[i - 1].tierNorm, `T${i + 1} tierNorm increases`);
    assert.ok(tiers[i].veilCount >= tiers[i - 1].veilCount, `T${i + 1} veilCount non-decreasing`);
    assert.ok(tiers[i].baseAlpha > tiers[i - 1].baseAlpha, `T${i + 1} baseAlpha increases`);
    assert.ok(tiers[i].hemGlowAlpha > tiers[i - 1].hemGlowAlpha, `T${i + 1} hemGlowAlpha increases`);
    assert.ok(tiers[i].swayAmplitude > tiers[i - 1].swayAmplitude, `T${i + 1} swayAmplitude increases`);
  }

  // T1 starts minimal (no filaments, no precision dial); T3+ activates dial
  assert.equal(tiers[0].filamentCount, 0);
  assert.equal(tiers[0].dialAlpha, 0);
  assert.equal(tiers[1].dialAlpha, 0);
  assert.ok(tiers[1].filamentCount >= 2);
  assert.ok(tiers[2].dialAlpha > 0);
  assert.ok(tiers[4].dialAlpha >= 0.99);
});

test('Sampled aurora veils have valid feathered concentric widths and stay inside card bounds', () => {
  const width = 260;
  const height = 340;
  const count = 6;

  for (let i = 0; i < count; i++) {
    const veil = sampleRefinedAuroraVeil({
      index: i,
      count,
      phase: 1.75,
      tier: 5,
      width,
      height,
      spread: 1.0,
      centerClear: 0.65,
      hasOtherColorAura: false,
      pointerX: 0.25,
      pointerY: -0.2,
      compact: false,
    });

    assert.ok(veil.xBot >= 0 && veil.xBot <= width);
    assert.ok(veil.xTop >= 0 && veil.xTop <= width);
    assert.ok(veil.yTop >= 0 && veil.yTop < veil.yBot);
    assert.ok(veil.yBot <= height);
    // Concentric feathered strokes strictly narrow from outer halo -> mid -> core
    assert.ok(veil.outerWidth > veil.midWidth);
    assert.ok(veil.midWidth > veil.coreWidth);
    assert.ok(veil.coreWidth >= 2);
    assert.ok(veil.alpha > 0 && veil.alpha <= 1.25);
  }

  // Hem arc remains smooth and well-bounded across the card
  let prevY = sampleAuroraCurtainHemY(0, 1.2, 0);
  for (let step = 1; step <= 10; step++) {
    const y = sampleAuroraCurtainHemY(step / 10, 1.2, 0);
    assert.ok(y >= 0.45 && y <= 0.85);
    assert.ok(Math.abs(y - prevY) < 0.08, 'curtain hem varies smoothly without jumps');
    prevY = y;
  }
});

test('Multi-Aura blending and center kanji sanctuary gracefully balance stacked cards', () => {
  const soloMul = computeMultiAuraBlendFactor(false, 4);
  const stackedMul = computeMultiAuraBlendFactor(true, 4);
  assert.equal(soloMul, 1.0);
  assert.ok(stackedMul >= 0.7 && stackedMul < 0.9, 'stacked Aurora softens gently for harmony');

  // Center sanctuary attenuates veils directly over the kanji more than outer flanks
  const centerAtten = computeCenterSanctuaryFactor(0.5, 0.85);
  const flankAtten = computeCenterSanctuaryFactor(0.12, 0.85);
  assert.ok(flankAtten > centerAtten, 'flanks stay brighter than center kanji sanctuary');
  assert.ok(centerAtten >= 0.42, 'center never disappears abruptly');

  // Tapered filaments stay smoothly bounded
  const fil = sampleRefinedAuroraFilament({
    index: 1,
    count: 4,
    phase: 2.3,
    tier: 4,
    width: 260,
    height: 340,
    centerClear: 0.65,
    hasOtherColorAura: true,
    pointerX: 0,
    pointerY: 0,
    compact: false,
  });
  assert.ok(fil.yTop < fil.yBot);
  assert.ok(fil.alpha > 0 && fil.alpha <= 0.55);
});

test('Custom color-wheel tinting preserves signature emerald/teal at 0% and shifts smoothly', () => {
  const natural = resolveAuroraClassicPalette('#ec4899', 0);
  assert.equal(natural.emeraldMid.g, 211);
  assert.equal(natural.tealBody.b, 191);

  const tinted = resolveAuroraClassicPalette('#ec4899', 0.8);
  assert.ok(tinted.emeraldMid.r > natural.emeraldMid.r + 80, 'red channel shifts toward rose tint');
  assert.ok(tinted.mintCore.r > 180, 'core remains luminous and screen-friendly');
});
