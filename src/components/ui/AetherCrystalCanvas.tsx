import React, { useEffect, useRef, useState } from 'react';
import type { EvolutionTier } from '../../engine/auraEssencePrototype';
import {
  acquireAuraWebglSlot,
  releaseWebgl2ContextImmediately,
} from '../../utils/webglContextPool';

// =============================================================================
// AETHER — CRYSTALLINE DEPTH (WEBGL2 OPTICAL REFRACTION & DISPERSION SHADER)
// Technical foundation: Maxime Heckel's 6-band spectral refraction & chromatic
// dispersion shader (saved in src/vendor/maxime-heckel/RefractionDispersion.reference.ts).
//
// Spatial Identity:
//   - Solaris emits light; Mercury reflects light; Singularity gravitationally
//     distorts light; Aether TRANSMITS & DISPERSES light through suspended
//     precision-cut crystal planes floating at distinct internal Z-depths.
//   - Zero cloudy full-card glass wash: outside the crystal facets alpha = 0,
//     preserving 100% of underlying Aura saturation, patterns, particles & kanji.
//   - Samples the actual live underlying card canvas (uTexture) so Starlight
//     constellations, Sakura petals, Aurora curtains, Eclipse gold seams, etc.
//     physically refract and split into 6-band spectral rainbows along every
//     beveled crystal ridge under 3D tilt parallax.
// =============================================================================

const VIEW_DISTANCE = 900;
const CANVAS_PAD = 4; // matches Mercury supersampled AA bleed pad

const VERT_SRC = `#version 300 es
in vec2 aPosition;
out vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

function buildAetherFrag(loopSamples: number): string {
  return `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTexture;     // Live underlying Aura canvas (Layer 1 + Layer 2)
uniform float uHasUnderlying;   // 0 = Aether solo (obsidian optical chamber), 1 = stacked Aura(s)
uniform float uTier;            // 1.0 .. 5.0

uniform vec2 uSize;             // Logical card size
uniform vec2 uCanvasSize;       // Logical canvas size (width + 2*PAD, height + 2*PAD)
uniform float uRadius;          // Card rounded corner radius
uniform float uScale;           // Backing pixels per logical px (3x-4x hero)
uniform mat3 uRotate;           // 3D card tilt rotation matrix

uniform float uFacetDepth;      // 0.1 .. 1.0 (active depth strata & bevel cut depth)
uniform float uRefraction;      // 0.0 .. 1.0 (Maxime Heckel uRefractPower)
uniform float uDispersion;      // 0.0 .. 1.5 (Maxime Heckel uChromaticAberration)
uniform float uClarity;         // 0.1 .. 1.0 (optical transmittance & crystal purity)
uniform float uEdgeGleam;       // 0.0 .. 2.0 (Fresnel + precision-cut bevel highlight)
uniform float uParallax;        // 0.0 .. 2.0 (Z-plane parallax shift under 3D tilt)
uniform float uIntensity;       // 0.0 .. 3.0 (global Aether energy scale)
uniform vec3 uTint;             // Linear crystal tint (1,1,1 = pure optical diamond)
uniform float uTintStrength;    // 0.0 .. 1.0
uniform vec2 uPointerNorm;      // Smoothed pointer [-1..1]
uniform float uTiltFactor;      // Normalized global tilt angle (tiltDeg / 12.0)
uniform float uTime;            // Gentle optical drift

const float VIEW = ${VIEW_DISTANCE.toFixed(1)};
const int LOOP = ${loopSamples};

// Maxime Heckel exact saturation preservation helper
vec3 sat(vec3 rgb, float adjustment) {
  const vec3 W = vec3(0.2125, 0.7154, 0.0721);
  vec3 intensity = vec3(dot(rgb, W));
  return mix(intensity, rgb, adjustment);
}

// Maxime Heckel exact Fresnel calculation
float mhFresnel(vec3 eyeVector, vec3 worldNormal, float power) {
  float fresnelFactor = abs(dot(eyeVector, worldNormal));
  float inverseFresnelFactor = 1.0 - fresnelFactor;
  return pow(clamp(inverseFresnelFactor, 0.0, 1.0), power);
}

// Maxime Heckel exact specular calculation
float mhSpecular(vec3 worldNormal, vec3 eyeVector, vec3 light, float shininess, float diffuseness) {
  vec3 lightVector = normalize(-light);
  vec3 halfVector = normalize(eyeVector + lightVector);
  float NdotL = dot(worldNormal, lightVector);
  float NdotH = dot(worldNormal, halfVector);
  float kDiffuse = max(0.0, NdotL);
  float NdotH2 = NdotH * NdotH;
  float kSpecular = pow(max(0.0, NdotH2), shininess);
  return kSpecular + kDiffuse * diffuseness;
}

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Precision-cut 6-edge asymmetric crystal plane SDF + exact outward edge normal (vec3: d, nx, ny)
// Computes exact signed distance to a sharp-cut diamond/emerald/hex crystal prism.
vec3 sdCutCrystal(vec2 p, vec2 size, float skew, float cutRatio) {
  // 6 half-space cutting planes forming an elongated precision-cut optical crystal
  vec2 n0 = normalize(vec2(1.0,  0.14 + skew));
  vec2 n1 = normalize(vec2(-1.0, -0.14 + skew));
  vec2 n2 = normalize(vec2(0.58 + skew * 0.4,  0.82));
  vec2 n3 = normalize(vec2(-0.58 + skew * 0.4, 0.82));
  vec2 n4 = normalize(vec2(0.54 - skew * 0.35, -0.84));
  vec2 n5 = normalize(vec2(-0.54 - skew * 0.35, -0.84));

  float h0 = size.x;
  float h1 = size.x * (0.94 + 0.10 * skew);
  float h2 = size.y * cutRatio;
  float h3 = size.y * (cutRatio * 0.96);
  float h4 = size.y * cutRatio;
  float h5 = size.y * (cutRatio * 0.98);

  float d0 = dot(p, n0) - h0;
  float d1 = dot(p, n1) - h1;
  float d2 = dot(p, n2) - h2;
  float d3 = dot(p, n3) - h3;
  float d4 = dot(p, n4) - h4;
  float d5 = dot(p, n5) - h5;

  // Track exact winning plane & soft-blend normal smoothly within 2.5px of vertices
  float dMax = d0;
  vec2 nBest = n0;
  if (d1 > dMax) { dMax = d1; nBest = n1; }
  if (d2 > dMax) { dMax = d2; nBest = n2; }
  if (d3 > dMax) { dMax = d3; nBest = n3; }
  if (d4 > dMax) { dMax = d4; nBest = n4; }
  if (d5 > dMax) { dMax = d5; nBest = n5; }

  // Softmax normal weighting across all 6 cutting planes eliminates harsh vertex seams
  // while keeping straight crystal bevel edges razor-sharp!
  float k = 1.15;
  float w0 = exp((d0 - dMax) * k);
  float w1 = exp((d1 - dMax) * k);
  float w2 = exp((d2 - dMax) * k);
  float w3 = exp((d3 - dMax) * k);
  float w4 = exp((d4 - dMax) * k);
  float w5 = exp((d5 - dMax) * k);
  vec2 nSmooth = normalize(n0*w0 + n1*w1 + n2*w2 + n3*w3 + n4*w4 + n5*w5);

  return vec3(dMax, mix(nBest, nSmooth, 0.55));
}

// Samples actual underlying Aura texture (or dark optical caustic chamber when solo)
vec3 sampleRefractedBg(vec2 uv) {
  vec2 cuv = clamp(uv, vec2(0.004), vec2(0.996));
  vec3 bg = texture(uTexture, cuv).rgb;

  if (uHasUnderlying < 0.5) {
    // Aether Solo: deep pitch-black obsidian optical chamber with subtle crystalline
    // directional light planes so Snell refraction & 6-band spectral dispersion visibly
    // split crisp optical light beams inside every suspended crystal facet!
    vec2 q = cuv * 2.0 - 1.0;
    float shaft1 = exp(-pow((q.x * 0.72 + q.y * 0.54 - 0.14 + sin(uTime * 0.25) * 0.08) * 3.8, 2.0));
    float shaft2 = exp(-pow((q.x * 0.58 - q.y * 0.76 + 0.22 - cos(uTime * 0.21) * 0.06) * 4.4, 2.0));
    float ring = exp(-pow((length(q * vec2(1.0, 0.82)) - 0.68) * 5.2, 2.0));
    vec3 chamber =
      vec3(0.014, 0.020, 0.036) +
      vec3(0.18, 0.34, 0.52) * shaft1 * 0.42 +
      vec3(0.28, 0.26, 0.50) * shaft2 * 0.34 +
      vec3(0.45, 0.68, 0.92) * ring * 0.24;
    bg = max(bg, chamber);
  }
  return bg;
}

// Evaluates Maxime Heckel's exact 6-band chromatic dispersion + Fresnel + specular
// on a single precision-cut crystal facet.
vec4 shadeCrystalFacet(
  vec2 p,
  vec2 cardUv,
  vec2 halfSize,
  vec2 centerNorm,
  vec2 radiiNorm,
  float angleRad,
  float skew,
  float cutRatio,
  float zDepth,
  float seedId,
  float planeFade,
  float baseEdgeAa
) {
  float minDim = min(uSize.x, uSize.y);

  // Layered 3D parallax: deep planes shift less/opposite than front suspended planes
  vec2 parallaxOff =
    uPointerNorm * zDepth * uParallax * max(0.35, uTiltFactor) * uSize * 0.115 +
    vec2(sin(uTime * 0.38 + seedId * 2.1), cos(uTime * 0.31 + seedId * 1.7)) * (1.2 + abs(zDepth) * 1.8) * (uTime > 0.0 ? 1.0 : 0.0);

  vec2 centerPx = centerNorm * halfSize + parallaxOff;
  vec2 rel = p - centerPx;

  // Rotate into crystal local coordinates
  float microRot = angleRad + (uPointerNorm.x * zDepth * 0.06 * uParallax);
  float ca = cos(microRot);
  float sa = sin(microRot);
  vec2 pLocal = vec2(ca * rel.x + sa * rel.y, -sa * rel.x + ca * rel.y);

  vec2 crystalSize = radiiNorm * minDim;
  vec3 sdf = sdCutCrystal(pLocal, crystalSize, skew, cutRatio);
  float d = sdf.x;
  vec2 nLocal = sdf.yz;

  // Rotate edge normal back into card space
  vec2 nCard = vec2(ca * nLocal.x - sa * nLocal.y, sa * nLocal.x + ca * nLocal.y);

  // Analytic SDF anti-aliasing scaled cleanly for sharp crystal edges
  float aa = max(baseEdgeAa, 0.72 / max(uScale, 1.0));
  float cov = (1.0 - smoothstep(-aa, aa, d)) * planeFade;
  if (cov <= 0.001) return vec4(0.0);

  float innerDist = max(0.0, -d);
  float bevelW = max(2.2, min(crystalSize.x, crystalSize.y) * (0.20 + 0.18 * uFacetDepth));
  float bevelMask = 1.0 - smoothstep(0.0, bevelW, innerDist);
  float bevelSharp = pow(bevelMask, 1.25);

  // Razor-crisp outer facet rim + inner pavilion ridge line dividing the crystal table
  float outerEdgeLine = 1.0 - smoothstep(0.0, max(1.15, bevelW * 0.18), innerDist);
  float ridgeDist = abs(pLocal.x * 0.82 + pLocal.y * 0.57 * (skew >= 0.0 ? 1.0 : -1.0));
  float ridgeSide = smoothstep(-2.4, 2.4, pLocal.x * 0.82 + pLocal.y * 0.57 * (skew >= 0.0 ? 1.0 : -1.0)) * 2.0 - 1.0;
  float innerRidgeLine = exp(-pow(ridgeDist / max(1.1, minDim * 0.007), 2.0)) * (1.0 - bevelMask * 0.85);
  float bevelSeamLine = exp(-pow((innerDist - bevelW * 0.92) / max(1.0, minDim * 0.006), 2.0));

  // Construct true 3D faceted crystal normal:
  //   - Flat slightly-canted planar sub-facets across the crystal table
  //   - Steep precision-cut angled crown along the beveled perimeter
  vec2 tableTilt = vec2(
    cos(seedId * 3.7) * 0.14 + ridgeSide * 0.11,
    sin(seedId * 2.9) * 0.14 - ridgeSide * 0.08
  );
  vec2 slope = tableTilt * (1.0 - bevelSharp * 0.6) + nCard * (bevelSharp * (0.68 + 0.52 * uFacetDepth) + outerEdgeLine * 0.35);

  // Apply card's 3D tilt rotation matrix to normal & eye vector
  vec3 worldNormal = normalize(uRotate * normalize(vec3(slope.x, -slope.y, 1.0)));
  vec3 worldPos = uRotate * vec3(p.x, -p.y, zDepth * 42.0);
  vec3 eyeVector = normalize(worldPos - vec3(0.0, 0.0, VIEW));

  // ===========================================================================
  // MAXIME HECKEL 6-BAND SNELL REFRACTION & CHROMATIC DISPERSION (final.ts)
  // ===========================================================================
  float dispSpread = 0.015 + uDispersion * 0.095;
  float iorR = 1.15;
  float iorY = 1.15 + dispSpread * 0.18;
  float iorG = 1.15 + dispSpread * 0.42;
  float iorC = 1.15 + dispSpread * 0.72;
  float iorB = 1.15 + dispSpread * 0.90;
  float iorP = 1.15 + dispSpread * 1.12;

  vec3 refractVecR = refract(eyeVector, worldNormal, 1.0 / iorR);
  vec3 refractVecY = refract(eyeVector, worldNormal, 1.0 / iorY);
  vec3 refractVecG = refract(eyeVector, worldNormal, 1.0 / iorG);
  vec3 refractVecC = refract(eyeVector, worldNormal, 1.0 / iorC);
  vec3 refractVecB = refract(eyeVector, worldNormal, 1.0 / iorB);
  vec3 refractVecP = refract(eyeVector, worldNormal, 1.0 / iorP);

  // Stronger optical bend on beveled edges & deeper crystal strata
  float depthScale = 0.75 + 0.38 * abs(zDepth);
  float refractAmp = uRefraction * 0.16 * depthScale * (0.42 + 0.95 * bevelSharp);
  float caAmp = max(0.06, uDispersion * (0.48 + 0.85 * bevelSharp));
  float satBoost = mix(1.02, 1.16, uClarity);

  vec3 color = vec3(0.0);
  for (int i = 0; i < LOOP; i++) {
    float slide = (float(i) / float(LOOP)) * 0.12;

    vec2 offR = refractVecR.xy * (refractAmp + slide * 0.08 * caAmp);
    vec2 offY = refractVecY.xy * (refractAmp + slide * 0.11 * caAmp);
    vec2 offG = refractVecG.xy * (refractAmp + slide * 0.16 * caAmp);
    vec2 offC = refractVecC.xy * (refractAmp + slide * 0.21 * caAmp);
    vec2 offB = refractVecB.xy * (refractAmp + slide * 0.26 * caAmp);
    vec2 offP = refractVecP.xy * (refractAmp + slide * 0.14 * caAmp);

    vec3 sR = sampleRefractedBg(cardUv + offR);
    vec3 sY = sampleRefractedBg(cardUv + offY);
    vec3 sG = sampleRefractedBg(cardUv + offG);
    vec3 sC = sampleRefractedBg(cardUv + offC);
    vec3 sB = sampleRefractedBg(cardUv + offB);
    vec3 sP = sampleRefractedBg(cardUv + offP);

    float r = sR.r * 0.5;
    float y = (sY.r * 2.0 + sY.g * 2.0 - sY.b) / 6.0;
    float g = sG.g * 0.5;
    float c = (sC.g * 2.0 + sC.b * 2.0 - sC.r) / 6.0;
    float b = sB.b * 0.5;
    float pp = (sP.b * 2.0 + sP.r * 2.0 - sP.g) / 6.0;

    float R = r + (2.0 * pp + 2.0 * y - c) / 3.0;
    float G = g + (2.0 * y + 2.0 * c - pp) / 3.0;
    float B = b + (2.0 * c + 2.0 * pp - y) / 3.0;

    color.r += max(0.0, R);
    color.g += max(0.0, G);
    color.b += max(0.0, B);
  }
  color /= float(LOOP);
  color = sat(color, satBoost);

  // Subtle crystal absorption / optical tint without making the glass cloudy
  vec3 opticalTint = mix(vec3(1.0), mix(vec3(0.92, 0.97, 1.0), uTint, uTintStrength), 0.25 + (1.0 - uClarity) * 0.45);
  color *= opticalTint;

  // Dual light sources tracking card tilt so flat facets flash crisply as you tilt
  vec3 lightA = normalize(vec3(-0.75 + uPointerNorm.x * 0.95, 0.85 - uPointerNorm.y * 0.85, 1.05));
  vec3 lightB = normalize(vec3(0.85 - uPointerNorm.x * 0.70, -0.65 + uPointerNorm.y * 0.65, 0.90));

  float specA = mhSpecular(worldNormal, eyeVector, -lightA, 22.0, 0.08);
  float specB = mhSpecular(worldNormal, eyeVector, -lightB, 34.0, 0.04) * 0.65;
  float fresnel = mhFresnel(eyeVector, worldNormal, mix(5.2, 3.2, bevelSharp));

  // Fine spectral prismatic dispersion caustics along precision-cut bevel edges!
  // Splits grazing light into authentic thin rainbow highlights (red->gold->cyan->violet)
  // rather than a flat holographic wash across the whole crystal face.
  float edgeAngle = atan(nCard.y, nCard.x) + dot(uPointerNorm, nCard) * 1.65 + seedId * 1.3 + uTime * 0.22;
  vec3 spectralEdge = vec3(
    0.55 + 0.45 * cos(edgeAngle + 0.00),
    0.55 + 0.45 * cos(edgeAngle + 2.094),
    0.55 + 0.45 * cos(edgeAngle + 4.188)
  );
  // Extra spectral shift across the inner-to-outer bevel slope
  float prismBand = bevelSharp * (0.45 + 0.55 * fresnel) * uDispersion * 0.42;
  vec3 prismDisperse = spectralEdge * prismBand * (0.35 + 0.65 * (specA + specB + outerEdgeLine));

  // Razor-sharp Fresnel + cut-edge gleam & subtle internal pavilion ridge sparkle
  float gleamAmp = uEdgeGleam * (0.65 + 0.45 * uIntensity);
  vec3 gleamColor = mix(vec3(0.88, 0.96, 1.0), mix(vec3(0.92, 0.97, 1.0), uTint, uTintStrength), 0.5);
  vec3 edgeHighlight =
    gleamColor * (
      fresnel * (0.32 + 0.68 * bevelSharp) * 0.72 +
      outerEdgeLine * (0.42 + 0.75 * max(specA, specB)) * 0.85 +
      bevelSeamLine * (0.20 + 0.45 * specA) * 0.52 +
      innerRidgeLine * (0.18 + 0.62 * specA) * 0.48
    ) * gleamAmp;

  vec3 tableSpec = mix(vec3(1.0), spectralEdge, clamp(uDispersion * 0.35, 0.0, 0.55)) * (specA * 0.32 + specB * 0.22) * gleamAmp;

  // Optical transmittance alpha: crystal interior stays ultra-clear (showing refracted Aura!)
  // while beveled cut edges & Fresnel gleams pop with razor-sharp crispness.
  vec3 finalCol = color * (0.92 + 0.14 * uClarity) + (prismDisperse + edgeHighlight + tableSpec) * uIntensity;
  finalCol = min(finalCol, 0.88) + 0.12 * (1.0 - exp(-max(finalCol - 0.88, 0.0) / 0.12));

  // Crystal presence alpha: strong enough to cleanly show Snell refraction & prism splits,
  // never cloudy or milky; increases smoothly on beveled edges & specular flashes.
  float refractedPresence = mix(0.46, 0.78, 1.0 - uClarity * 0.42) + bevelSharp * 0.24;
  float edgePresence = clamp((outerEdgeLine + fresnel * 0.7 + specA * 0.45) * 0.65 * gleamAmp, 0.0, 1.0);
  float planeAlpha = cov * clamp(max(refractedPresence * (0.62 + 0.38 * uIntensity), edgePresence), 0.0, 0.96);

  return vec4(clamp(finalCol, 0.0, 1.0), planeAlpha);
}

void main() {
  vec2 p = vec2(vUv.x - 0.5, 0.5 - vUv.y) * uCanvasSize;
  vec2 cardUv = vec2(p.x / uSize.x + 0.5, 0.5 - p.y / uSize.y);

  // Analytic card rounded-rect SDF mask so crystals clip cleanly inside the card frame
  vec2 halfSize = uSize * 0.5;
  float r = clamp(uRadius, 0.0, min(halfSize.x, halfSize.y));
  vec2 corner = abs(p) - halfSize + r;
  float dCard = length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - r;
  float cardAa = max(fwidth(dCard) * 0.85, 0.7 / max(uScale, 1.0));
  float cardCov = 1.0 - smoothstep(-cardAa, cardAa, dCard);

  float baseEdgeAa = max(fwidth(p.x) * 0.9, 0.72 / max(uScale, 1.0));

  // Progressive facet activation from T1 (2 subtle facets) -> T5 (10 multi-depth crystal planes!)
  // Combined smoothly with user-editable Facet Depth slider (0.1..1.0)
  float activeSlots = mix(1.8, 10.0, clamp(uFacetDepth, 0.05, 1.0));

  vec3 accumRgb = vec3(0.0);
  float accumA = 0.0;

  // Depth-sorted back-to-front suspended crystal planes (zDepth: -0.85 deep -> +0.92 front)
  // Carefully composed around the card volume to frame the center kanji with volumetric depth!
  for (int idx = 0; idx < 10; idx++) {
    float fIdx = float(idx);
    // Smooth unlock weight so sliding Facet Depth brings planes in gracefully without popping
    float unlockOrder = 0.0;
    vec2 cPos = vec2(0.0);
    vec2 cRad = vec2(0.18, 0.24);
    float cAng = 0.0;
    float cSkew = 0.0;
    float cCut = 0.78;
    float cZ = 0.0;

    if (idx == 0) {
      // Deep back-left long vertical obsidian-refracting crystal blade (unlocks at T3 / 0.52)
      unlockOrder = 4.2;
      cPos = vec2(-0.56, -0.18);
      cRad = vec2(0.17, 0.42);
      cAng = 0.24;
      cSkew = 0.16;
      cCut = 0.82;
      cZ = -0.82;
    } else if (idx == 1) {
      // Deep back-right diagonal prism plate (unlocks at T3 / 0.60)
      unlockOrder = 5.0;
      cPos = vec2(0.54, 0.28);
      cRad = vec2(0.18, 0.38);
      cAng = -0.34;
      cSkew = -0.18;
      cCut = 0.80;
      cZ = -0.68;
    } else if (idx == 2) {
      // Deep upper-center crown crystal behind kanji top (unlocks at T4 / 0.72)
      unlockOrder = 6.4;
      cPos = vec2(0.08, -0.66);
      cRad = vec2(0.24, 0.19);
      cAng = 0.12;
      cSkew = 0.12;
      cCut = 0.76;
      cZ = -0.52;
    } else if (idx == 3) {
      // Deep lower-left anchor prism (unlocks at T4 / 0.80)
      unlockOrder = 7.4;
      cPos = vec2(-0.46, 0.64);
      cRad = vec2(0.21, 0.26);
      cAng = -0.48;
      cSkew = 0.14;
      cCut = 0.78;
      cZ = -0.34;
    } else if (idx == 4) {
      // Mid-depth upper-right jewel facet (ACTIVE FROM T1!)
      unlockOrder = 0.0;
      cPos = vec2(0.56, -0.54);
      cRad = vec2(0.18, 0.27);
      cAng = 0.36;
      cSkew = -0.12;
      cCut = 0.80;
      cZ = 0.12;
    } else if (idx == 5) {
      // Mid-depth lower-left diamond shard (ACTIVE FROM T1!)
      unlockOrder = 0.8;
      cPos = vec2(-0.58, 0.48);
      cRad = vec2(0.15, 0.24);
      cAng = 0.44;
      cSkew = 0.15;
      cCut = 0.79;
      cZ = 0.28;
    } else if (idx == 6) {
      // Mid-front upper-left precision prism (ACTIVE FROM T2!)
      unlockOrder = 2.1;
      cPos = vec2(-0.62, -0.56);
      cRad = vec2(0.16, 0.25);
      cAng = -0.38;
      cSkew = -0.15;
      cCut = 0.78;
      cZ = 0.46;
    } else if (idx == 7) {
      // Mid-front lower-right elongated crystal facet (ACTIVE FROM T2!)
      unlockOrder = 3.0;
      cPos = vec2(0.60, 0.56);
      cRad = vec2(0.17, 0.28);
      cAng = 0.28;
      cSkew = 0.18;
      cCut = 0.82;
      cZ = 0.62;
    } else if (idx == 8) {
      // Front-plane sharp diagonal side-shard right (unlocks at T5 / 0.88)
      unlockOrder = 8.2;
      cPos = vec2(0.72, -0.06);
      cRad = vec2(0.12, 0.26);
      cAng = -0.18;
      cSkew = 0.20;
      cCut = 0.84;
      cZ = 0.78;
    } else {
      // Front-plane floating lower-center crystal prism (unlocks at T5 / 0.94)
      unlockOrder = 9.0;
      cPos = vec2(0.04, 0.74);
      cRad = vec2(0.22, 0.15);
      cAng = -0.14;
      cSkew = -0.14;
      cCut = 0.76;
      cZ = 0.92;
    }

    float planeFade = clamp(activeSlots - unlockOrder, 0.0, 1.0);
    if (planeFade <= 0.005) continue;

    vec4 facet = shadeCrystalFacet(
      p,
      cardUv,
      halfSize,
      cPos,
      cRad,
      cAng,
      cSkew,
      cCut,
      cZ,
      fIdx + 1.0,
      planeFade,
      baseEdgeAa
    );

    // Porter-Duff front-over-back premultiplied alpha composite across depth strata
    vec3 fPremul = facet.rgb * facet.a;
    accumRgb = fPremul + accumRgb * (1.0 - facet.a);
    accumA = facet.a + accumA * (1.0 - facet.a);
  }

  // Subtle dither to eliminate 8-bit banding on delicate spectral gradients
  float dither = (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  accumRgb = clamp(accumRgb + dither * accumA, 0.0, 1.0);

  fragColor = vec4(accumRgb * cardCov, accumA * cardCov);
}`;
}

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type);
  if (!s) throw new Error('shader create failed');
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error(`shader compile error: ${log}`);
  }
  return s;
}

function linkProgram(gl: WebGL2RenderingContext, fragSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  const p = gl.createProgram()!;
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.bindAttribLocation(p, 0, 'aPosition');
  gl.linkProgram(p);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(p);
    gl.deleteProgram(p);
    throw new Error(`program link error: ${log}`);
  }
  return p;
}

export interface AetherCrystalCanvasProps {
  width: number;
  height: number;
  borderRadius: number;
  tier: EvolutionTier;
  sourceCanvasRef?: React.RefObject<HTMLCanvasElement | null>;
  hasUnderlyingAura?: boolean;
  intensity?: number; // 0..3.0
  speed?: number; // 0..3.0
  tintColor?: readonly [number, number, number]; // sRGB 0..1
  tintStrength?: number; // 0..1
  facetDepth?: number; // 0.1..1.0
  refraction?: number; // 0..1.0
  dispersion?: number; // 0..1.5
  crystalClarity?: number; // 0.1..1.0
  edgeGleam?: number; // 0..2.0
  parallax?: number; // 0..2.0
  tiltStrengthDeg?: number; // global 0..25 deg
  pointerRef: React.MutableRefObject<{ x: number; y: number; active: boolean }>;
  compact?: boolean;
  bypassPoolLimit?: boolean;
  onAvailabilityChange?: (available: boolean) => void;
}

export const AetherCrystalCanvas: React.FC<AetherCrystalCanvasProps> = ({
  width,
  height,
  borderRadius,
  tier,
  sourceCanvasRef,
  hasUnderlyingAura = false,
  intensity = 1.0,
  speed = 1.0,
  tintColor = [0.49, 0.83, 0.99],
  tintStrength = 0.0,
  facetDepth = 0.64,
  refraction = 0.38,
  dispersion = 0.74,
  crystalClarity = 0.90,
  edgeGleam = 1.08,
  parallax = 1.05,
  tiltStrengthDeg = 10,
  pointerRef,
  compact = false,
  bypassPoolLimit = false,
  onAvailabilityChange,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const onAvailabilityRef = useRef(onAvailabilityChange);
  onAvailabilityRef.current = onAvailabilityChange;

  const propsRef = useRef({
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
    tiltStrengthDeg,
  });
  propsRef.current = {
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
    tiltStrengthDeg,
  };

  const [unavailable, setUnavailable] = useState(false);
  const canvasW = width + CANVAS_PAD * 2;
  const canvasH = height + CANVAS_PAD * 2;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let rafId = 0;
    let cv: HTMLCanvasElement | null = null;
    let gl: WebGL2RenderingContext | null = null;
    let releaseSlot: (() => void) | null = null;
    let deleteResources: (() => void) | null = null;

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      teardown(true);
    };

    const teardown = (triggerFallback: boolean) => {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(rafId);
      if (cv) {
        cv.removeEventListener('webglcontextlost', onContextLost);
      }
      try {
        if (gl && !gl.isContextLost()) {
          deleteResources?.();
        }
      } catch {
        // ignore GL cleanup errors on lost context
      }
      releaseWebgl2ContextImmediately(gl);
      gl = null;
      if (cv) {
        cv.remove();
        cv = null;
      }
      releaseSlot?.();
      releaseSlot = null;
      if (triggerFallback) {
        setUnavailable(true);
        onAvailabilityRef.current?.(false);
      }
    };

    const priority = !compact && bypassPoolLimit ? 'hero' : compact ? 'compact' : 'normal';
    releaseSlot = acquireAuraWebglSlot('aether', priority, () => teardown(true));
    if (!releaseSlot) {
      setUnavailable(true);
      onAvailabilityRef.current?.(false);
      return;
    }

    cv = document.createElement('canvas');
    cv.style.width = '100%';
    cv.style.height = '100%';
    cv.style.display = 'block';
    cv.style.pointerEvents = 'none';
    cv.addEventListener('webglcontextlost', onContextLost, false);
    host.replaceChildren(cv);

    gl = cv.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
      depth: false,
      stencil: false,
    });
    if (!gl) {
      teardown(true);
      return;
    }

    setUnavailable(false);
    onAvailabilityRef.current?.(true);

    // High-res supersampling (3x-4x hero, 2x-3x compact) matching Mercury's razor-smooth edges
    const baseDpr = window.devicePixelRatio || 1;
    const dpr = Math.min(compact ? 3.0 : 4.0, Math.max(compact ? 2.0 : 3.0, baseDpr * 2.0));
    const bw = Math.max(4, Math.round(canvasW * dpr));
    const bh = Math.max(4, Math.round(canvasH * dpr));
    cv.width = bw;
    cv.height = bh;

    let prog: WebGLProgram;
    try {
      prog = linkProgram(gl, buildAetherFrag(compact ? 5 : 10));
    } catch (err) {
      console.warn('[AetherCrystalCanvas] shader init failed:', err);
      teardown(true);
      return;
    }

    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);

    // Live underlying Aura texture sampled by Maxime Heckel's 6-band refraction loop
    const bgTex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, bgTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([8, 10, 16, 255])
    );

    const u = {
      texture: gl.getUniformLocation(prog, 'uTexture'),
      hasUnderlying: gl.getUniformLocation(prog, 'uHasUnderlying'),
      tier: gl.getUniformLocation(prog, 'uTier'),
      size: gl.getUniformLocation(prog, 'uSize'),
      canvasSize: gl.getUniformLocation(prog, 'uCanvasSize'),
      radius: gl.getUniformLocation(prog, 'uRadius'),
      scale: gl.getUniformLocation(prog, 'uScale'),
      rotate: gl.getUniformLocation(prog, 'uRotate'),
      facetDepth: gl.getUniformLocation(prog, 'uFacetDepth'),
      refraction: gl.getUniformLocation(prog, 'uRefraction'),
      dispersion: gl.getUniformLocation(prog, 'uDispersion'),
      clarity: gl.getUniformLocation(prog, 'uClarity'),
      edgeGleam: gl.getUniformLocation(prog, 'uEdgeGleam'),
      parallax: gl.getUniformLocation(prog, 'uParallax'),
      intensity: gl.getUniformLocation(prog, 'uIntensity'),
      tint: gl.getUniformLocation(prog, 'uTint'),
      tintStrength: gl.getUniformLocation(prog, 'uTintStrength'),
      pointerNorm: gl.getUniformLocation(prog, 'uPointerNorm'),
      tiltFactor: gl.getUniformLocation(prog, 'uTiltFactor'),
      time: gl.getUniformLocation(prog, 'uTime'),
    };

    const rot = new Float32Array(9);
    let lastTs = performance.now();
    let lastDraw = -Infinity;
    let curX = 0;
    let curY = 0;
    let simTime = 0;
    let lastBgUpload = -Infinity;
    const FRAME_INTERVAL = compact ? 45 : 16;
    const BG_UPLOAD_INTERVAL = compact ? 90 : 32;

    deleteResources = () => {
      if (!gl) return;
      gl.deleteTexture(bgTex);
      gl.deleteBuffer(buf);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(prog);
    };

    const tick = (now: number) => {
      if (disposed || !gl || gl.isContextLost()) return;
      rafId = requestAnimationFrame(tick);
      if (now - lastDraw < FRAME_INTERVAL) return;
      const dt = Math.min(0.05, Math.max(0.0, (now - lastTs) / 1000));
      lastTs = now;
      lastDraw = now;

      const p = propsRef.current;

      // Upload actual underlying Aura canvas (Layer 1 + Layer 2) cleanly at ~30fps hero / ~11fps compact
      if (sourceCanvasRef?.current && now - lastBgUpload >= BG_UPLOAD_INTERVAL) {
        const srcCv = sourceCanvasRef.current;
        if (srcCv.width > 0 && srcCv.height > 0) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, bgTex);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCv);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
          lastBgUpload = now;
        }
      }

      simTime += dt * Math.max(0, p.speed);
      const ptr = pointerRef.current;
      const tx = ptr.active ? ptr.x : Math.sin(simTime * 0.55) * 0.36;
      const ty = ptr.active ? ptr.y : Math.cos(simTime * 0.41) * 0.28;
      const ease = 1 - Math.exp(-dt / (ptr.active ? 0.08 : 0.36));
      curX += (tx - curX) * ease;
      curY += (ty - curY) * ease;

      const tiltDeg = Math.max(0, Math.min(25, p.tiltStrengthDeg));
      const angle = tiltDeg * (Math.PI / 180);
      const rx = curY * angle;
      const ry = -curX * angle;
      const cx = Math.cos(rx);
      const sx = Math.sin(rx);
      const cy = Math.cos(ry);
      const sy = Math.sin(ry);
      rot.set([cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy]);

      const linR = Math.pow(Math.max(0, p.tintColor[0]), 2.2);
      const linG = Math.pow(Math.max(0, p.tintColor[1]), 2.2);
      const linB = Math.pow(Math.max(0, p.tintColor[2]), 2.2);

      gl.viewport(0, 0, bw, bh);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, bgTex);

      gl.uniform1i(u.texture, 0);
      gl.uniform1f(u.hasUnderlying, p.hasUnderlyingAura ? 1.0 : 0.0);
      gl.uniform1f(u.tier, Math.max(1, Math.min(5, p.tier)));
      gl.uniform2f(u.size, width, height);
      gl.uniform2f(u.canvasSize, canvasW, canvasH);
      gl.uniform1f(u.radius, p.borderRadius);
      gl.uniform1f(u.scale, bw / Math.max(1, canvasW));
      gl.uniformMatrix3fv(u.rotate, false, rot);
      gl.uniform1f(u.facetDepth, p.facetDepth);
      gl.uniform1f(u.refraction, p.refraction);
      gl.uniform1f(u.dispersion, p.dispersion);
      gl.uniform1f(u.clarity, p.crystalClarity);
      gl.uniform1f(u.edgeGleam, p.edgeGleam);
      gl.uniform1f(u.parallax, p.parallax);
      gl.uniform1f(u.intensity, p.intensity);
      gl.uniform3f(u.tint, linR, linG, linB);
      gl.uniform1f(u.tintStrength, p.tintStrength);
      gl.uniform2f(u.pointerNorm, curX, curY);
      gl.uniform1f(u.tiltFactor, Math.max(0.25, tiltDeg / 10.0));
      gl.uniform1f(u.time, simTime);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 3);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      teardown(false);
    };
  }, [
    width,
    height,
    canvasW,
    canvasH,
    compact,
    pointerRef,
    sourceCanvasRef,
    bypassPoolLimit,
  ]);

  if (unavailable) return null;

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        left: -CANVAS_PAD,
        top: -CANVAS_PAD,
        width: canvasW,
        height: canvasH,
        pointerEvents: 'none',
        zIndex: 2,
      }}
    />
  );
};
