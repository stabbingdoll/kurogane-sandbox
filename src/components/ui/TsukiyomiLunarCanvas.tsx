import React, { useEffect, useRef } from 'react';
import {
  computeLunarLightDir,
  getTsukiyomiTierEvolutionProfile,
  resolveTsukiyomiPalette,
  sampleLunarCirrusBand,
  type RgbNorm,
  type TsukiyomiPalette,
} from '../../engine/tsukiyomiLunarMath';
import {
  acquireAuraWebglSlot,
  releaseWebgl2ContextImmediately,
  type WebglSlotPriority,
} from '../../utils/webglContextPool';

export interface TsukiyomiLunarCanvasProps {
  width: number;
  height: number;
  borderRadius: number;
  tier: number;
  /** True when another color-base Aura (Aurora, Sakura, Starlight, etc.) is active underneath. */
  hasOtherColorAura: boolean;
  /** Master FX intensity (0..2.4). */
  intensity: number;
  /** Drift & libration speed multiplier (0..3.0). */
  speed: number;
  /** Center kanji readability protection (0..1.0). */
  centerClear: number;
  /** Color wheel tint RGB [0..1]. */
  tintColor: RgbNorm;
  /** Color wheel tint blend strength [0..1]. */
  tintStrength: number;
  /** Lunar phase illumination fraction (0.04..1.0). */
  lunarPhase: number;
  /** Selenographic crater & maria relief detail (0.1..1.6). */
  surfaceDetail: number;
  /** Atmospheric silver-violet aureole & 22-deg lunar halo strength (0..1.6). */
  haloIntensity: number;
  /** Translucent moonlit cirrus mist density (0..1.6). */
  mistDensity: number;
  /** Dark-side earthshine visibility (0..1.5). */
  earthshine: number;
  /** Moonlit lower-horizon reflection shimmer (0..1.6). */
  waterShimmer: number;
  pointerRef: React.MutableRefObject<{ x: number; y: number; active: boolean }>;
  compact?: boolean;
  bypassPoolLimit?: boolean;
  onAvailabilityChange?: (live: boolean) => void;
}

const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

// =============================================================================
// TSUKIYOMI LUNAR ILLUMINATION — WebGL2 Fragment Shader
// Authentic 3D ray-sphere selenographic moon with maria basins, crater-rim
// normal relief along a physically crisp Lommel-Seeliger terminator, cool
// indigo earthshine, Mie silver-violet aureole, 22-deg ice-crystal lunar halo
// (tsukikasa) + T5 paraselenae, drifting silver-lined cirrus, & water glints.
// =============================================================================
const LUNAR_FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform float uIntensity;
uniform float uSurfaceDetail;
uniform float uHaloIntensity;
uniform float uMistDensity;
uniform float uEarthshine;
uniform float uWaterShimmer;
uniform float uCenterClear;

uniform float uMoonRadius;
uniform float uMoonOffsetY;
uniform float uTierRelief;
uniform float uTierAureole;
uniform float uTierIceHalo;
uniform float uHasParaselenae;
uniform float uParallaxDepth;
uniform float uHasOtherColor;
uniform vec3 uLightDir;
uniform vec2 uPointer;

uniform vec3 uMidnightSky;
uniform vec3 uIndigo;
uniform vec3 uPaleViolet;
uniform vec3 uSilverLight;
uniform vec3 uIceHalo;
uniform vec3 uMariaShadow;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm3(vec2 p) {
  float v = 0.0;
  float amp = 0.54;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    v += amp * vnoise(p);
    p = rot * p * 2.06 + vec2(11.3, 7.9);
    amp *= 0.5;
  }
  return v;
}

// Cellular impact crater height profile (depressed bowl + raised rim crest)
float craterField(vec2 p, float scale) {
  vec2 gv = p * scale;
  vec2 id = floor(gv);
  vec2 f = fract(gv);
  float best = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 off = vec2(float(x), float(y));
      vec2 cell = id + off;
      float h = hash21(cell);
      if (h < 0.36) continue;
      vec2 center = off + vec2(hash21(cell + 13.7), hash21(cell + 47.1)) * 0.72 + 0.14;
      float r = 0.16 + 0.24 * hash21(cell + 91.3);
      float d = length(f - center) / r;
      if (d < 1.25) {
        // Raised rim near d=0.92, shallow bowl interior for d < 0.75
        float rim = exp(-pow((d - 0.92) / 0.18, 2.0)) * 0.42;
        float bowl = smoothstep(0.82, 0.0, d) * -0.58;
        best += (rim + bowl) * (0.45 + 0.55 * h);
      }
    }
  }
  return best;
}

// Evaluates realistic selenographic lunar surface height & basaltic maria mask
vec2 evalLunarTerrain(vec2 sphUv) {
  // Large recognizable dark maria basins (Oceanus Procellarum, Tranquillitatis, Serenitatis, Imbrium)
  float mareImbrium = exp(-dot(sphUv - vec2(-0.22, 0.24), sphUv - vec2(-0.22, 0.24)) * 9.5);
  float mareProcellarum = exp(-dot(sphUv - vec2(-0.42, -0.02), sphUv - vec2(-0.42, -0.02)) * 6.5);
  float mareSerenitatis = exp(-dot(sphUv - vec2(0.16, 0.22), sphUv - vec2(0.16, 0.22)) * 13.0);
  float mareTranquil = exp(-dot(sphUv - vec2(0.28, 0.02), sphUv - vec2(0.28, 0.02)) * 10.5);
  float mareCrisium = exp(-dot(sphUv - vec2(0.54, 0.14), sphUv - vec2(0.54, 0.14)) * 28.0);
  float mareNubium = exp(-dot(sphUv - vec2(-0.16, -0.26), sphUv - vec2(-0.16, -0.26)) * 11.5);

  float warp = fbm3(sphUv * 2.8 + vec2(3.1, 1.7));
  float mareNoise = fbm3(sphUv * 3.6 + warp * 0.72);
  float mariaMask = clamp(
    (mareImbrium * 0.85 + mareProcellarum * 0.72 + mareSerenitatis * 0.82 +
     mareTranquil * 0.88 + mareCrisium * 0.75 + mareNubium * 0.68) * (0.65 + 0.55 * mareNoise),
    0.0,
    1.0
  );
  mariaMask = smoothstep(0.16, 0.78, mariaMask);

  // Multi-scale highland craters (smooth observatory relief, richer in highlands, calm inside maria)
  float cLarge = craterField(sphUv + vec2(0.12, -0.08), 3.4);
  float cMed = craterField(sphUv + vec2(-0.34, 0.22), 6.2) * 0.40;
  float highlandRough = (1.0 - mariaMask * 0.65);
  float height = (cLarge + cMed) * highlandRough + fbm3(sphUv * 5.8) * 0.14 - mariaMask * 0.24;

  return vec2(height, mariaMask);
}

// Quiet distant zenith stars (very restrained so Tsukiyomi stays distinct from Starlight!)
float quietStars(vec2 p, float t) {
  vec2 gv = p * 22.0;
  vec2 id = floor(gv);
  vec2 f = fract(gv) - 0.5;
  float h = hash21(id);
  if (h < 0.945) return 0.0;
  vec2 off = vec2(hash21(id + 23.1), hash21(id + 71.9)) - 0.5;
  float d = length(f - off * 0.6);
  float tw = 0.68 + 0.32 * sin(t * 1.1 + h * 55.0);
  return (smoothstep(0.068, 0.0, d) + exp(-d * 22.0) * 0.25) * tw;
}

void main() {
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 uv = vUv;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float rCard = length(p);

  float t = uTime;
  vec2 ptr = clamp(uPointer, vec2(-1.0), vec2(1.0)) * uParallaxDepth;

  // Moon center elevated gracefully so full moon + 22° halo crown the Kanji with tranquil balance
  vec2 moonCenter = vec2(ptr.x * 0.026, uMoonOffsetY + ptr.y * 0.020);
  vec2 mp = p - moonCenter;
  float dist = length(mp);
  float moonR = max(0.12, uMoonRadius);
  float normDist = dist / moonR;

  vec3 L = normalize(uLightDir);
  // Measure how illuminated the visible face is (0 = new moon, 1 = full moon)
  float illumFrac = clamp(L.z * 0.5 + 0.5, 0.0, 1.0);
  float sunlitPower = 0.24 + 0.76 * pow(illumFrac, 0.72);

  // 1. Deep serene midnight indigo sky gradient (velvet obsidian-indigo contrasting silver light)
  vec3 skyCol = mix(
    uMidnightSky * 0.58,
    mix(uMidnightSky * 1.38, uIndigo * 0.32, 0.34 + 0.22 * sunlitPower),
    smoothstep(0.0, 1.0, uv.y)
  );
  // Soft moonlit midnight atmospheric scatter radiating softly from the moon
  float skyScatter = exp(-dist * 2.55) * (0.18 + 0.32 * uTierAureole) * sunlitPower;
  skyCol += mix(uIndigo, uPaleViolet, 0.44) * skyScatter * 0.54;

  // Subtle zenith stars (completely occluded behind moon disc & bright aureole)
  float starMask = smoothstep(moonR * 1.18, moonR * 1.75, dist) * smoothstep(0.24, 0.85, uv.y);
  float stars = quietStars(p + ptr * 0.015, t) * starMask * 0.52;
  vec3 starCol = mix(uSilverLight, uIceHalo, 0.35) * stars;

  // 2. Soft Drifting Nocturnal Cirrus Clouds (back layer behind moon glow + forward scattering)
  float mistScale = clamp(uMistDensity, 0.0, 1.6);
  vec2 cloudUv = vec2(p.x * 2.2 - t * 0.022 + ptr.x * 0.04, p.y * 4.0 + ptr.y * 0.02);
  float cWarp = fbm3(cloudUv * 0.85 + vec2(4.2, -1.3));
  float cirrusBack = smoothstep(0.38, 0.86, fbm3(cloudUv + vec2(cWarp * 0.65, t * 0.008)));
  float cirrusBand = smoothstep(0.06, 0.34, uv.y) * smoothstep(0.98, 0.54, uv.y);
  cirrusBack *= cirrusBand * mistScale;

  // Forward-scattering silver lining where cirrus clouds pass close to the sunlit lunar disc
  float moonDirBias = clamp(dot(normalize(mp + vec2(1e-4)), normalize(L.xy + vec2(1e-4))) * 0.5 + 0.5, 0.0, 1.0);
  float forwardScatter = exp(-max(0.0, dist - moonR * 0.72) * 4.6) * mix(0.45, 1.0, moonDirBias) * sunlitPower;
  vec3 cirrusBackCol = mix(uIndigo * 0.38, mix(uPaleViolet, uSilverLight, 0.68), forwardScatter) * cirrusBack * (0.24 + 0.54 * forwardScatter);

  // 3. Atmospheric Optical Halos: Inner Silver-Violet Aureole + 22-deg Ice-Crystal Lunar Halo (Tsukikasa)
  float haloMult = clamp(uHaloIntensity, 0.0, 1.6);
  float dirGlow = mix(0.55, 1.08, smoothstep(-0.35, 0.85, dot(normalize(mp + vec2(1e-4)), normalize(L.xy + vec2(1e-4)))));
  float dirBiasFinal = mix(dirGlow, 1.0, smoothstep(0.55, 0.96, illumFrac));

  // Inner Mie corona aureole hugging the sunlit limb
  float innerGlow = exp(-max(0.0, normDist - 0.96) * 5.6) * (0.40 + 0.42 * uTierAureole) * dirBiasFinal * sunlitPower;
  float outerAureole = exp(-max(0.0, normDist - 0.92) * 2.35) * (0.18 + 0.22 * uTierAureole) * dirBiasFinal * sunlitPower;
  vec3 aureoleCol =
    mix(uPaleViolet, uSilverLight, 0.70) * innerGlow * haloMult * 0.62 +
    mix(uIndigo, uPaleViolet, 0.58) * outerAureole * haloMult * 0.44;

  // Authentic 22-degree Ice-Crystal Lunar Halo (Tsukikasa) framed cleanly inside the card at r ≈ 1.44 * moonR!
  vec3 iceHaloCol = vec3(0.0);
  float iceHaloTotal = 0.0;
  float haloPresence = uTierIceHalo * haloMult;
  if (haloPresence > 0.02) {
    float haloR = moonR * 1.44;
    float dRing = (dist - haloR) / max(0.028, moonR * 0.14);
    // Subtle physical spectral dispersion: crisp pearl-silver inner rim -> pale lavender -> cool ice-azure outer rim
    float ringInner = exp(-pow(dRing + 0.34, 2.0) * 4.4);
    float ringMid = exp(-pow(dRing, 2.0) * 3.0);
    float ringOuter = exp(-pow(dRing - 0.44, 2.0) * 2.8);
    float ringShimmer = 0.74 + 0.26 * fbm3(vec2(atan(mp.y, mp.x) * 3.0 + t * 0.08, dist * 9.0));
    vec3 spectralRing =
      uSilverLight * ringInner * 0.58 +
      uPaleViolet * ringMid * 0.72 +
      uIceHalo * ringOuter * 0.64;
    float ringAmp = haloPresence * (0.22 + 0.26 * sunlitPower) * ringShimmer;
    iceHaloCol += spectralRing * ringAmp;
    iceHaloTotal += (ringInner + ringMid + ringOuter) * ringAmp;

    // T5 Paraselenae (Moon Dogs): refined luminous ice-crystal glints flanking 3 o'clock & 9 o'clock on the 22° halo
    if (uHasParaselenae > 0.5) {
      float ang = atan(mp.y, mp.x);
      float horizAlign = pow(abs(cos(ang)), 14.0);
      float dogEnv = exp(-pow(dRing, 2.0) * 3.6) * horizAlign;
      float dogStretch = exp(-pow(mp.y / (moonR * 0.16), 2.0)) * exp(-pow((abs(mp.x) - haloR) / (moonR * 0.28), 2.0));
      vec3 dogCol = mix(uSilverLight, uIceHalo, 0.38) * (dogEnv * 0.62 + dogStretch * 0.34) * haloPresence * sunlitPower;
      iceHaloCol += dogCol;
      iceHaloTotal += (dogEnv + dogStretch) * 0.48 * haloPresence;
    }
  }

  // 4. Analytical 3D Selenographic Moon Sphere (crisp limb, rich maria, smooth crater terminator relief, earthshine!)
  vec3 moonCol = vec3(0.0);
  float moonMask = smoothstep(1.012, 0.986, normDist);
  if (normDist < 1.03) {
    vec2 local2 = mp / moonR;
    float r2 = dot(local2, local2);
    float z = sqrt(max(0.0, 1.0 - min(0.9999, r2)));
    vec3 N0 = normalize(vec3(local2.x, local2.y, z));

    // Spherical selenographic coordinates with subtle libration drift & pointer tilt
    vec2 sphUv = vec2(
      atan(N0.x, N0.z) * 0.64 + ptr.x * 0.06 + sin(t * 0.05) * 0.025,
      asin(clamp(N0.y, -1.0, 1.0)) * 0.64 + ptr.y * 0.04
    );

    float reliefScale = clamp(uTierRelief * uSurfaceDetail, 0.08, 1.8);
    vec2 terrain = evalLunarTerrain(sphUv);
    float h0 = terrain.x;
    float mariaMask = terrain.y;

    // Smooth finite-difference crater relief normal perturbation attenuated cleanly near silhouette limb (zero edge noise!)
    float eps = 0.018;
    float hx = evalLunarTerrain(sphUv + vec2(eps, 0.0)).x - h0;
    float hy = evalLunarTerrain(sphUv + vec2(0.0, eps)).x - h0;
    float limbSmooth = smoothstep(0.10, 0.48, N0.z);
    vec3 bump = vec3(-hx, -hy, 0.0) * (1.35 * reliefScale * limbSmooth);
    vec3 N = normalize(N0 + bump);

    // Physically inspired Lommel-Seeliger dusty regolith illumination + crisp astronomical terminator
    float nlRaw = dot(N0, L);
    float nlBumped = dot(N, L);
    float nv = max(0.06, N0.z);

    // Soft penumbra width so the terminator is cleanly defined yet natural, never aliased
    float terminatorMask = smoothstep(-0.042, 0.072, nlRaw);
    float grazedRelief = max(0.0, nlBumped);
    float lommel = grazedRelief / (grazedRelief + nv * 0.44 + 0.16);
    float sunlit = terminatorMask * (0.28 + 1.12 * lommel);

    // Recognizable selenographic basaltic maria contrast + bright Tycho highland ray ejecta
    float rayHint = exp(-dot(sphUv - vec2(0.06, -0.36), sphUv - vec2(0.06, -0.36)) * 38.0);
    float mariaContrast = mix(0.34, 0.68, clamp(reliefScale * 0.62, 0.0, 1.0));
    float albedo = mix(0.95, 1.0 - mariaContrast, mariaMask) + rayHint * 0.14;
    albedo += h0 * 0.08 * reliefScale * limbSmooth;
    albedo = clamp(albedo, 0.22, 1.08);

    // Sunlit surface hue: refined cool lunar silver contrasted against velvety cool indigo-slate maria
    vec3 highlandCol = mix(uPaleViolet, uSilverLight, 0.86);
    vec3 mariaCol = mix(uMariaShadow * 1.18, mix(uIndigo, uSilverLight, 0.42), 0.56);
    vec3 surfaceAlbedo = mix(highlandCol, mariaCol, mariaMask * 0.82) * albedo;

    // Subtle grazing silver highlight on crater crests right along the terminator line
    float terminatorBand = exp(-pow(nlRaw / 0.10, 2.0)) * clamp(nlBumped * 1.65, 0.0, 1.0) * limbSmooth;
    vec3 litFace = surfaceAlbedo * sunlit + uSilverLight * terminatorBand * 0.14 * reliefScale;

    // Subtle cool indigo-violet Earthshine (ashen light) illuminating the shadowed hemisphere
    float darkSide = 1.0 - terminatorMask;
    float earthAmt = clamp(uEarthshine, 0.0, 1.5);
    vec3 earthshineCol =
      mix(uMidnightSky * 1.25, uMariaShadow * 1.32, 0.45 + 0.45 * (1.0 - mariaMask)) *
      (0.30 + 0.56 * earthAmt) *
      (0.75 + 0.25 * nv);

    // Delicate silver Fresnel grazing limb highlight on sunlit hemisphere
    float fresnel = pow(1.0 - nv, 3.0) * smoothstep(-0.08, 0.35, nlRaw);
    vec3 limbGlow = mix(uPaleViolet, uSilverLight, 0.78) * fresnel * 0.38;

    moonCol = litFace + earthshineCol * darkSide + limbGlow;
  }

  // 5. Foreground gossamer cirrus veil softly crossing the lower limb of the moon (adds unmistakable 3D depth!)
  vec2 fgCloudUv = vec2(p.x * 2.8 - t * 0.036 + ptr.x * 0.075, p.y * 5.4 + 1.4 + ptr.y * 0.03);
  float fgCirrus = smoothstep(0.54, 0.88, fbm3(fgCloudUv)) * smoothstep(0.14, 0.44, uv.y) * smoothstep(0.68, 0.36, uv.y);
  fgCirrus *= mistScale * 0.36;
  vec3 fgCirrusCol = mix(uMidnightSky * 1.35, mix(uPaleViolet, uSilverLight, 0.74), forwardScatter * 0.85);

  // 6. Quiet Moonlit Water / Horizon Shimmer near bottom edge of card (T3-T5)
  vec3 waterCol = vec3(0.0);
  float waterMask = smoothstep(0.28, 0.0, uv.y) * clamp(uWaterShimmer, 0.0, 1.6) * sunlitPower;
  if (waterMask > 0.005) {
    float rippleX = abs(p.x - moonCenter.x * 0.7);
    float pathWidth = 0.055 + (0.28 - uv.y) * 0.72;
    float glintBand = exp(-pow(rippleX / max(0.035, pathWidth), 2.0));
    float ripples = pow(vnoise(vec2(p.x * 16.0, uv.y * 62.0 - t * 1.15)), 2.2);
    float glints = glintBand * (0.30 + 1.40 * ripples) * waterMask;
    waterCol = mix(uPaleViolet, uSilverLight, 0.70) * glints * 0.48;
  }

  // Compose atmospheric sky + moon sphere + foreground silver-lined mist + water glints
  vec3 bgComposed = skyCol + starCol + cirrusBackCol + aureoleCol + iceHaloCol + waterCol;
  vec3 col = mix(bgComposed, moonCol + aureoleCol * 0.16, moonMask);
  col = mix(col, fgCirrusCol, clamp(fgCirrus * 0.52, 0.0, 0.36));
  col += mix(uPaleViolet, uSilverLight, 0.72) * fgCirrus * forwardScatter * 0.34;

  // Ultra-subtle Kanji readability balance (softly tames peak highlight behind glyph WITHOUT punching a dark smudge into the moon!)
  float kanjiClear = exp(-rCard * rCard * 11.0) * clamp(uCenterClear, 0.0, 1.0);
  col *= (1.0 - kanjiClear * 0.14);

  // Subtle deep midnight corner vignette
  float vig = smoothstep(1.24, 0.24, rCard);
  col *= mix(0.60, 1.04, vig);

  // Master intensity & contrast-preserving tone map (keeps cool silver crisp & indigo velvety)
  float inten = clamp(uIntensity, 0.0, 2.4);
  col *= (0.42 + 0.58 * inten);
  vec3 mapped = col / (1.0 + col * 0.48);
  float luma = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
  col = clamp(mix(vec3(luma), mapped, 1.10), 0.0, 1.0);

  // Multi-Aura composition:
  // - Solo / with Solaris, Mercury, Singularity, Aether: full serene midnight indigo cosmos
  // - Stacked with Aurora, Sakura, Starlight, etc.: solid celestial Moon + ultra-clean translucent
  //   silver-violet halo & 22° ice ring so Aurora's emerald curtains & Sakura's rose nebula shine vividly around it!
  float outAlpha = 1.0;
  if (uHasOtherColor > 0.5) {
    vec3 celestialOnly =
      (aureoleCol * 0.85 + iceHaloCol * 1.18 + cirrusBackCol * 0.42 + waterCol * 0.78 + starCol * 0.45) *
      (0.46 + 0.54 * inten);
    vec3 moonLit = moonCol * (0.44 + 0.56 * inten);
    vec3 stackedCol = mix(celestialOnly, moonLit + aureoleCol * 0.14, moonMask);
    stackedCol = stackedCol / (1.0 + stackedCol * 0.48);
    float moonOpacity = moonMask * (0.64 + 0.34 * sunlitPower);
    float atmosAlpha = clamp(
      (innerGlow * 0.34 + outerAureole * 0.18 + iceHaloTotal * 0.74 + cirrusBack * 0.12 + waterMask * 0.22) *
        clamp(inten, 0.3, 1.0),
      0.0,
      0.52
    );
    outAlpha = clamp(max(moonOpacity, atmosAlpha), 0.0, 0.94);
    col = clamp(stackedCol * 1.14, 0.0, 1.0);
  }

  fragColor = vec4(col * outAlpha, outAlpha);
}
`;

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function rgbCss(rgb: RgbNorm, alpha: number): string {
  const r = Math.round(Math.max(0, Math.min(1, rgb[0])) * 255);
  const g = Math.round(Math.max(0, Math.min(1, rgb[1])) * 255);
  const b = Math.round(Math.max(0, Math.min(1, rgb[2])) * 255);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function mixRgb(a: RgbNorm, b: RgbNorm, t: number): RgbNorm {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

/**
 * High-craft Canvas2D Lunar Illumination fallback used on compact thumbnails under CPU software WebGL
 * or whenever WebGL2 is unavailable/evicted. Faithfully renders exact lunar phase geometry, maria,
 * earthshine, silver aureole, and T3–T5 22-degree ice halo!
 */
function drawFallbackLunarScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tSec: number,
  props: TsukiyomiLunarCanvasProps,
  palette: TsukiyomiPalette
): void {
  const profile = getTsukiyomiTierEvolutionProfile(props.tier);
  const inten = Math.max(0.25, Math.min(2.0, props.intensity));
  const phase = Math.max(0.04, Math.min(1.0, props.lunarPhase));
  const ptr = props.pointerRef.current;
  const px = ptr.active ? ptr.x : 0;
  const py = ptr.active ? ptr.y : 0;

  const mx = w * (0.5 + px * 0.025);
  const my = h * (0.5 - profile.moonOffsetY + py * 0.02);
  const moonR = Math.min(w, h) * profile.moonRadius * 0.96;

  // 1. Deep midnight indigo sky
  if (!props.hasOtherColorAura) {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, rgbCss(mixRgb(palette.midnightSkyRgb, palette.indigoRgb, 0.28 * phase), 1));
    sky.addColorStop(0.55, rgbCss(palette.midnightSkyRgb, 1));
    sky.addColorStop(1, 'rgba(4, 6, 18, 1)');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
  }

  // 2. Soft atmospheric silver-violet aureole
  const haloA = Math.min(0.85, (0.24 + 0.36 * profile.aureoleStrength) * props.haloIntensity * (0.35 + 0.65 * phase) * Math.min(1.2, inten));
  const aureole = ctx.createRadialGradient(mx, my, moonR * 0.72, mx, my, moonR * 2.4);
  aureole.addColorStop(0, rgbCss(palette.silverLightRgb, haloA * 0.62));
  aureole.addColorStop(0.34, rgbCss(palette.paleVioletRgb, haloA * 0.40));
  aureole.addColorStop(0.7, rgbCss(palette.indigoRgb, haloA * 0.14));
  aureole.addColorStop(1, rgbCss(palette.indigoRgb, 0));
  ctx.fillStyle = aureole;
  ctx.fillRect(0, 0, w, h);

  // 3. Delicate 22-degree Ice-Crystal Lunar Halo (T3-T5, cleanly framed inside card!)
  const iceAmt = profile.iceHaloStrength * props.haloIntensity;
  if (iceAmt > 0.05) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const haloR = moonR * 1.44;
    ctx.strokeStyle = rgbCss(palette.paleVioletRgb, Math.min(0.46, iceAmt * 0.30 * inten));
    ctx.lineWidth = Math.max(1.1, moonR * 0.085);
    ctx.beginPath();
    ctx.arc(mx, my, haloR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = rgbCss(palette.iceHaloRgb, Math.min(0.38, iceAmt * 0.24 * inten));
    ctx.lineWidth = Math.max(0.65, moonR * 0.042);
    ctx.beginPath();
    ctx.arc(mx, my, haloR + moonR * 0.045, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Selenographic Moon Disc with accurate elliptical terminator & maria
  ctx.save();
  ctx.beginPath();
  ctx.arc(mx, my, moonR, 0, Math.PI * 2);
  ctx.clip();

  // Dark hemisphere (earthshine)
  const darkGrad = ctx.createRadialGradient(mx + moonR * 0.2, my - moonR * 0.1, moonR * 0.1, mx, my, moonR);
  darkGrad.addColorStop(0, rgbCss(palette.mariaShadowRgb, 0.58 + 0.25 * props.earthshine));
  darkGrad.addColorStop(1, rgbCss(palette.midnightSkyRgb, 0.92));
  ctx.fillStyle = darkGrad;
  ctx.fillRect(mx - moonR, my - moonR, moonR * 2, moonR * 2);

  // Illuminated lunar phase region (rotated subtly by 14 deg like real astronomical ecliptic!)
  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(-0.22);
  ctx.beginPath();
  // Right sunlit limb semicircle
  ctx.arc(0, 0, moonR, -Math.PI * 0.5, Math.PI * 0.5, false);
  // Terminator ellipse sweeping from +moonR (new) -> 0 (quarter) -> -moonR (full)
  const k = Math.cos(phase * Math.PI); // +1 at new, 0 at quarter, -1 at full
  const rx = Math.abs(k) * moonR;
  if (rx > 0.5) {
    ctx.ellipse(0, 0, rx, moonR, 0, Math.PI * 0.5, -Math.PI * 0.5, k < 0);
  } else {
    ctx.lineTo(0, -moonR);
  }
  ctx.closePath();

  const litGrad = ctx.createRadialGradient(moonR * 0.24, -moonR * 0.18, moonR * 0.08, 0, 0, moonR * 1.05);
  litGrad.addColorStop(0, rgbCss(palette.silverLightRgb, 0.96));
  litGrad.addColorStop(0.68, rgbCss(mixRgb(palette.paleVioletRgb, palette.silverLightRgb, 0.72), 0.92));
  litGrad.addColorStop(1, rgbCss(mixRgb(palette.indigoRgb, palette.silverLightRgb, 0.52), 0.88));
  ctx.fillStyle = litGrad;
  ctx.fill();

  // Subtle lunar maria blotches clipped inside the sunlit face
  ctx.clip();
  const mariaSpots: Array<[number, number, number, number]> = [
    [-0.22, -0.22, 0.34, 0.24],
    [0.18, -0.16, 0.28, 0.20],
    [0.26, 0.06, 0.32, 0.22],
    [-0.36, 0.08, 0.30, 0.18],
    [-0.10, 0.28, 0.24, 0.16],
  ];
  for (const [ox, oy, sr, op] of mariaSpots) {
    const mg = ctx.createRadialGradient(
      ox * moonR,
      oy * moonR,
      0,
      ox * moonR,
      oy * moonR,
      sr * moonR
    );
    mg.addColorStop(0, rgbCss(palette.mariaShadowRgb, op * props.surfaceDetail));
    mg.addColorStop(1, rgbCss(palette.mariaShadowRgb, 0));
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(ox * moonR, oy * moonR, sr * moonR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();

  // Subtle bottom water shimmer on T3+
  if (profile.reflectionShimmer > 0.15 && props.waterShimmer > 0.1) {
    const refl = ctx.createRadialGradient(mx, h * 0.96, 2, mx, h * 0.96, w * 0.38);
    refl.addColorStop(0, rgbCss(palette.silverLightRgb, 0.22 * profile.reflectionShimmer * props.waterShimmer * phase));
    refl.addColorStop(1, rgbCss(palette.indigoRgb, 0));
    ctx.fillStyle = refl;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
  }
}

function renderTsukiyomiOverlay2D(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tSec: number,
  props: TsukiyomiLunarCanvasProps,
  palette: TsukiyomiPalette,
  needsFallbackBackdrop: boolean
): void {
  ctx.clearRect(0, 0, w, h);

  const profile = getTsukiyomiTierEvolutionProfile(props.tier);
  const inten = Math.max(0.15, Math.min(2.2, props.intensity));
  const phase = Math.max(0.04, Math.min(1.0, props.lunarPhase));
  const ptr = props.pointerRef.current;
  const px = ptr.active ? ptr.x : 0;
  const py = ptr.active ? ptr.y : 0;

  if (needsFallbackBackdrop) {
    drawFallbackLunarScene(ctx, w, h, tSec, props, palette);
  }

  // Delicate forward-scattered nocturnal cirrus silk wisps (very serene, never busy)
  const mistAmt = Math.max(0, props.mistDensity);
  if (mistAmt > 0.08 && !props.compact) {
    const bandCount = Math.max(1, Math.min(3, Math.ceil(profile.cirrusDensity * 2.6)));
    const moonX = 0.5 + px * 0.025;
    const moonY = 0.5 - profile.moonOffsetY + py * 0.02;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let b = 0; b < bandCount; b++) {
      const pts = sampleLunarCirrusBand(b, bandCount, tSec, moonX, moonY, px, py, 20);
      const baseA = 0.068 * Math.min(1.4, mistAmt) * Math.min(1.25, inten) * (0.35 + 0.65 * phase);

      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        const wf = (p0.widthFactor + p1.widthFactor) * 0.5;
        const lit = (p0.silverLit + p1.silverLit) * 0.5;
        if (wf <= 0.03 || lit <= 0.04) continue;

        const wispCol = mixRgb(palette.paleVioletRgb, palette.silverLightRgb, 0.45 + 0.45 * lit);
        ctx.strokeStyle = rgbCss(wispCol, baseA * wf * (0.3 + 0.9 * lit));
        ctx.lineWidth = Math.max(1.2, w * 0.022 * wf);
        ctx.beginPath();
        ctx.moveTo(p0.x * w, p0.y * h);
        ctx.lineTo(p1.x * w, p1.y * h);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

let cachedIsSoftwareGl: boolean | null = null;
function detectSoftwareWebgl(gl: WebGL2RenderingContext): boolean {
  if (cachedIsSoftwareGl !== null) return cachedIsSoftwareGl;
  const rendererStr = String(gl.getParameter(gl.RENDERER) ?? '').toLowerCase();
  cachedIsSoftwareGl =
    rendererStr.includes('swiftshader') ||
    rendererStr.includes('llvmpipe') ||
    rendererStr.includes('software');
  return cachedIsSoftwareGl;
}

export const TsukiyomiLunarCanvas: React.FC<TsukiyomiLunarCanvasProps> = (props) => {
  const { width, height, borderRadius, tier, compact = false, bypassPoolLimit = false } = props;
  const webglCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    const glCanvas = webglCanvasRef.current;
    const ovCanvas = overlayCanvasRef.current;
    if (!glCanvas || !ovCanvas) return;

    let disposed = false;
    let rafId = 0;
    let timerId: number | null = null;
    let gl: WebGL2RenderingContext | null = null;
    let program: WebGLProgram | null = null;
    let vao: WebGLVertexArrayObject | null = null;
    let releaseSlot: (() => void) | null = null;
    let webglActive = false;
    let isSoftwareGl = cachedIsSoftwareGl === true;

    const locs: Record<string, WebGLUniformLocation | null> = {};

    const cleanupWebgl = () => {
      webglActive = false;
      if (gl) {
        try {
          if (vao) gl.deleteVertexArray(vao);
          if (program) gl.deleteProgram(program);
        } catch {
          // ignore
        }
        releaseWebgl2ContextImmediately(gl);
        gl = null;
      }
      vao = null;
      program = null;
      if (releaseSlot) {
        releaseSlot();
        releaseSlot = null;
      }
    };

    const priority: WebglSlotPriority = bypassPoolLimit ? 'hero' : compact ? 'compact' : 'normal';
    const skipWebglOnSoftwareCompact = compact && cachedIsSoftwareGl === true;

    if (!skipWebglOnSoftwareCompact) {
      const slot = bypassPoolLimit
        ? () => {}
        : acquireAuraWebglSlot('tsukiyomi', priority, () => {
            cleanupWebgl();
          });

      if (slot) {
        releaseSlot = slot;
        try {
          const ctx = glCanvas.getContext('webgl2', {
            alpha: true,
            antialias: false,
            depth: false,
            stencil: false,
            premultipliedAlpha: true,
            powerPreference: 'high-performance',
            preserveDrawingBuffer: false,
          });
          if (ctx) {
            isSoftwareGl = detectSoftwareWebgl(ctx);
            if (compact && isSoftwareGl) {
              releaseWebgl2ContextImmediately(ctx);
              releaseSlot();
              releaseSlot = null;
            } else {
              const vs = compileShader(ctx, ctx.VERTEX_SHADER, VERT_SRC);
              const fs = compileShader(ctx, ctx.FRAGMENT_SHADER, LUNAR_FRAG_SRC);
              if (vs && fs) {
                const prog = ctx.createProgram();
                if (prog) {
                  ctx.attachShader(prog, vs);
                  ctx.attachShader(prog, fs);
                  ctx.linkProgram(prog);
                  ctx.deleteShader(vs);
                  ctx.deleteShader(fs);
                  if (ctx.getProgramParameter(prog, ctx.LINK_STATUS)) {
                    gl = ctx;
                    program = prog;
                    vao = ctx.createVertexArray();
                    const names = [
                      'uRes',
                      'uTime',
                      'uIntensity',
                      'uSurfaceDetail',
                      'uHaloIntensity',
                      'uMistDensity',
                      'uEarthshine',
                      'uWaterShimmer',
                      'uCenterClear',
                      'uMoonRadius',
                      'uMoonOffsetY',
                      'uTierRelief',
                      'uTierAureole',
                      'uTierIceHalo',
                      'uHasParaselenae',
                      'uParallaxDepth',
                      'uHasOtherColor',
                      'uLightDir',
                      'uPointer',
                      'uMidnightSky',
                      'uIndigo',
                      'uPaleViolet',
                      'uSilverLight',
                      'uIceHalo',
                      'uMariaShadow',
                    ];
                    for (const name of names) {
                      locs[name] = ctx.getUniformLocation(prog, name);
                    }
                    webglActive = true;
                  } else {
                    ctx.deleteProgram(prog);
                    releaseWebgl2ContextImmediately(ctx);
                    releaseSlot();
                    releaseSlot = null;
                  }
                }
              } else {
                if (vs) ctx.deleteShader(vs);
                if (fs) ctx.deleteShader(fs);
                releaseWebgl2ContextImmediately(ctx);
                releaseSlot();
                releaseSlot = null;
              }
            }
          } else {
            releaseSlot();
            releaseSlot = null;
          }
        } catch {
          cleanupWebgl();
        }
      }
    }

    propsRef.current.onAvailabilityChange?.(true);

    const ovCtx = ovCanvas.getContext('2d');
    let lastTs = performance.now();
    let simTime = 3.2;

    const scheduleNext = () => {
      if (disposed) return;
      if (isSoftwareGl) {
        timerId = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(frame);
        }, propsRef.current.compact ? 250 : 145);
      } else {
        rafId = requestAnimationFrame(frame);
      }
    };

    const frame = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const cur = propsRef.current;
      const profile = getTsukiyomiTierEvolutionProfile(cur.tier);
      simTime += dt * Math.max(0, cur.speed) * profile.tempoScale;

      const palette = resolveTsukiyomiPalette(cur.tintColor, cur.tintStrength);
      const ptr = cur.pointerRef.current;
      const px = ptr.active ? ptr.x : 0;
      const py = ptr.active ? ptr.y : 0;
      const lightDir = computeLunarLightDir(cur.lunarPhase, px, py);

      let renderedWebgl = false;
      if (webglActive && gl && program && vao && !gl.isContextLost()) {
        const dpr = isSoftwareGl
          ? cur.compact
            ? 0.65
            : 0.9
          : Math.min(window.devicePixelRatio || 1, cur.compact ? 1.0 : 1.75);
        const tw = Math.max(2, Math.round(cur.width * dpr));
        const th = Math.max(2, Math.round(cur.height * dpr));
        if (glCanvas.width !== tw || glCanvas.height !== th) {
          glCanvas.width = tw;
          glCanvas.height = th;
        }
        gl.viewport(0, 0, tw, th);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        gl.useProgram(program);
        gl.bindVertexArray(vao);

        gl.uniform2f(locs.uRes, tw, th);
        gl.uniform1f(locs.uTime, simTime);
        gl.uniform1f(locs.uIntensity, cur.intensity);
        gl.uniform1f(locs.uSurfaceDetail, cur.surfaceDetail);
        gl.uniform1f(locs.uHaloIntensity, cur.haloIntensity);
        gl.uniform1f(locs.uMistDensity, cur.mistDensity * profile.cirrusDensity);
        gl.uniform1f(locs.uEarthshine, cur.earthshine * (0.4 + 1.4 * profile.earthshine));
        gl.uniform1f(locs.uWaterShimmer, cur.waterShimmer * profile.reflectionShimmer);
        gl.uniform1f(locs.uCenterClear, cur.centerClear);

        gl.uniform1f(locs.uMoonRadius, profile.moonRadius);
        gl.uniform1f(locs.uMoonOffsetY, profile.moonOffsetY);
        gl.uniform1f(locs.uTierRelief, profile.surfaceRelief);
        gl.uniform1f(locs.uTierAureole, profile.aureoleStrength);
        gl.uniform1f(locs.uTierIceHalo, profile.iceHaloStrength);
        gl.uniform1f(locs.uHasParaselenae, profile.hasParaselenae ? 1.0 : 0.0);
        gl.uniform1f(locs.uParallaxDepth, profile.parallaxDepth);
        gl.uniform1f(locs.uHasOtherColor, cur.hasOtherColorAura ? 1.0 : 0.0);
        gl.uniform3f(locs.uLightDir, lightDir[0], lightDir[1], lightDir[2]);
        gl.uniform2f(locs.uPointer, px, py);

        gl.uniform3fv(locs.uMidnightSky, palette.midnightSkyRgb);
        gl.uniform3fv(locs.uIndigo, palette.indigoRgb);
        gl.uniform3fv(locs.uPaleViolet, palette.paleVioletRgb);
        gl.uniform3fv(locs.uSilverLight, palette.silverLightRgb);
        gl.uniform3fv(locs.uIceHalo, palette.iceHaloRgb);
        gl.uniform3fv(locs.uMariaShadow, palette.mariaShadowRgb);

        gl.drawArrays(gl.TRIANGLES, 0, 3);
        renderedWebgl = true;
      }

      if (ovCtx) {
        const ovDpr = Math.min(window.devicePixelRatio || 1, cur.compact ? 1.25 : 2);
        const ow = Math.max(2, Math.round(cur.width * ovDpr));
        const oh = Math.max(2, Math.round(cur.height * ovDpr));
        if (ovCanvas.width !== ow || ovCanvas.height !== oh) {
          ovCanvas.width = ow;
          ovCanvas.height = oh;
        }
        ovCtx.save();
        ovCtx.setTransform(ovDpr, 0, 0, ovDpr, 0, 0);
        renderTsukiyomiOverlay2D(ovCtx, cur.width, cur.height, simTime, cur, palette, !renderedWebgl);
        ovCtx.restore();
      }

      scheduleNext();
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (timerId !== null) window.clearTimeout(timerId);
      cleanupWebgl();
      propsRef.current.onAvailabilityChange?.(false);
    };
  }, [compact, bypassPoolLimit]);

  return (
    <div
      data-testid="tsukiyomi-lunar-canvas"
      data-tier={tier}
      style={{
        position: 'absolute',
        inset: 0,
        width: `${width}px`,
        height: `${height}px`,
        borderRadius: `${borderRadius}px`,
        overflow: 'hidden',
        pointerEvents: 'none',
        zIndex: 1,
      }}
    >
      <canvas
        ref={webglCanvasRef}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          display: 'block',
          pointerEvents: 'none',
        }}
      />
      <canvas
        ref={overlayCanvasRef}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          display: 'block',
          pointerEvents: 'none',
        }}
      />
    </div>
  );
};
