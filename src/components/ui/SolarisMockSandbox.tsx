import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  FlaskConical,
  Globe,
  Layers,
  Play,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Square,
  Sun,
} from 'lucide-react';
import {
  CONDENSED_ESSENCE_ORDER,
  CONDENSED_ESSENCES,
  createEmptyTierMap,
  createTierMap,
  DEFAULT_PROTOTYPE_TUNING,
  type EssenceId,
  type EssenceTierMap,
  EVOLUTION_TIERS,
  type EvolutionTier,
  getActiveEssences,
  type PrototypeCardTuning,
} from '../../engine/auraEssencePrototype';
import { useColorMode } from '../../engine/colorMode';
import {
  type AetherShaderParams,
  AURA_TIER_KEYS,
  AURORA_BOREALIS_PRESETS,
  type AuroraShaderParams,
  type AuroraStyleMode,
  type AuraTierCustomSettings,
  type AuraTierKey,
  auraTierSettingsEqual,
  cloneGlobalAuraConfig,
  cloneTierSettings,
  copyAuraTierToAllTiers,
  createDefaultAetherShaderParams,
  createDefaultAuroraShaderParams,
  createDefaultMercuryFontParams,
  createDefaultSakuraShaderParams,
  DEFAULT_MERCURY_SHADER_PARAMS,
  DEFAULT_SINGULARITY_SHADER_PARAMS,
  type GlobalAuraConfig,
  MERCURY_FONT_PRESETS,
  MERCURY_MATERIAL_PRESETS,
  type MercuryFontParams,
  type MercuryMaterialMode,
  type MercuryShaderParams,
  perAuraConfigEqual,
  resetEntireGlobalAuraConfig,
  resetGlobalMixerTuning,
  resetSingleAura,
  resetSingleAuraTier,
  SAKURA_NEBULA_PRESETS,
  type SakuraShaderParams,
  type SakuraStyleMode,
  saveGlobalAuraConfig,
  saveGlobalMixerTuning,
  saveSingleAuraAllTiers,
  saveSingleAuraTier,
  setGlobalAuraApplyEnabled,
  type SingularityShaderParams,
  tuningEqual,
  useGlobalAuraConfig,
  GLOBAL_AURA_CONFIG_KEY,
} from '../../engine/globalAuraConfigStore';
import { hexToNormalizedRgb } from '../../engine/solarisFlareStore';
import { playSound } from '../../engine/soundEngine';
import { AetherAlchemyLabTool } from './AetherAlchemyLabTool';
import { AuraEvolutionCard } from './AuraEvolutionCard';
import { FluxVolumeSlider } from './FluxVolumeSlider';
import { SolarFlareRimCanvas } from './SolarFlareRimCanvas';
import { SolarisColorWheel } from './SolarisColorWheel';

// =============================================================================
// GLOBAL 14-AURA & VGPU FLARE STUDIO
// Admin designer for ALL 14 Auras with per-tier (T1-T5) color wheel presets,
// optional VGPU Flare Rim on any card, full manual Global Mixer sliders, and
// cross-profile localStorage persistence.
// =============================================================================

type InspectorTab = 'aura' | 'mixer';

const KANJI_SAMPLES: Array<{ char: string; meaning: string; reading: string }> = [
  { char: '父', meaning: 'father', reading: 'ちち' },
  { char: '炎', meaning: 'blaze', reading: 'ほのお' },
  { char: '日', meaning: 'sun / day', reading: 'ひ' },
  { char: '鉄', meaning: 'iron', reading: 'てつ' },
  { char: '星', meaning: 'star', reading: 'ほし' },
  { char: '極', meaning: 'zenith', reading: 'きわみ' },
];

const MIXER_SLIDERS: ReadonlyArray<{
  key: keyof Pick<
    PrototypeCardTuning,
    | 'vibrancy'
    | 'blendSpread'
    | 'neonGlow'
    | 'metallicReflection'
    | 'chromaticAberration'
    | 'lensFlareIntensity'
    | 'rainbowSpeed'
    | 'voidContrast'
    | 'foilAndMotes'
    | 'contourOpacity'
    | 'hollowStroke'
    | 'breathSpeed'
  >;
  label: string;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
}> = [
  { key: 'vibrancy', label: 'Vibrancy', min: 20, max: 160, step: 5, format: (v) => `${v}%` },
  { key: 'blendSpread', label: 'Blend Spread', min: 0, max: 100, step: 5, format: (v) => `${v}%` },
  { key: 'neonGlow', label: 'Neon Glow', min: 0, max: 180, step: 5, format: (v) => `${v}%` },
  {
    key: 'metallicReflection',
    label: 'Metallic Reflection',
    min: 0,
    max: 180,
    step: 5,
    format: (v) => `${v}%`,
  },
  {
    key: 'chromaticAberration',
    label: 'Chromatic Aberration',
    min: 0,
    max: 180,
    step: 5,
    format: (v) => `${v}%`,
  },
  {
    key: 'lensFlareIntensity',
    label: 'Lens Flare Intensity',
    min: 0,
    max: 180,
    step: 5,
    format: (v) => `${v}%`,
  },
  {
    key: 'rainbowSpeed',
    label: 'Rainbow Speed',
    min: 0,
    max: 250,
    step: 5,
    format: (v) => `${(v / 100).toFixed(2)}×`,
  },
  { key: 'voidContrast', label: 'Void Contrast', min: 0, max: 100, step: 5, format: (v) => `${v}%` },
  { key: 'foilAndMotes', label: 'Foil & Motes', min: 0, max: 150, step: 5, format: (v) => `${v}%` },
  {
    key: 'contourOpacity',
    label: 'Contour Opacity',
    min: 0,
    max: 100,
    step: 5,
    format: (v) => `${v}%`,
  },
  {
    key: 'hollowStroke',
    label: 'Hollow Stroke',
    min: 80,
    max: 320,
    step: 5,
    format: (v) => `${(v / 100).toFixed(2)}px`,
  },
  {
    key: 'breathSpeed',
    label: 'Breath Speed',
    min: 0,
    max: 250,
    step: 5,
    format: (v) => `${(v / 100).toFixed(2)}×`,
  },
];

interface StudioPreviewCardProps {
  char: string;
  meaning: string;
  reading: string;
  width: number;
  height: number;
  borderRadius: number;
  selectedAura: EssenceId;
  tier: AuraTierKey;
  extraTiers: EssenceTierMap;
  tiersOverride?: EssenceTierMap;
  draftConfig: GlobalAuraConfig;
  compact?: boolean;
  onClick?: () => void;
}

const StudioPreviewCard: React.FC<StudioPreviewCardProps> = ({
  char,
  meaning,
  reading,
  width,
  height,
  borderRadius,
  selectedAura,
  tier,
  extraTiers,
  tiersOverride,
  draftConfig,
  compact = false,
  onClick,
}) => {
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: -0.2,
    active: false,
  });
  const wrapRef = useRef<HTMLDivElement>(null);

  const effectiveTiers = useMemo(
    () =>
      tiersOverride ??
      createTierMap({
        ...extraTiers,
        [selectedAura]: tier,
      }),
    [tiersOverride, extraTiers, selectedAura, tier]
  );

  // Pick the strongest active VGPU flare rim across selected Aura + stacked Auras
  const activeRim = useMemo(() => {
    if (!draftConfig.applyGlobally) return null;
    let bestTier: AuraTierKey | null = null;
    let bestPreset: AuraTierCustomSettings | null = null;
    let bestVal = 0.01;
    for (const id of CONDENSED_ESSENCE_ORDER) {
      const tVal = effectiveTiers[id] ?? 0;
      if (tVal < 1) continue;
      const aCfg = draftConfig.auras[id];
      if (!aCfg?.enabled) continue;
      const tKey = Math.min(5, Math.max(1, Math.round(tVal))) as AuraTierKey;
      const preset = aCfg.tiers[tKey];
      const rimVal = id === 'solaris' ? preset.intensity : preset.rimIntensity;
      if (rimVal > bestVal || (id === 'solaris' && rimVal >= bestVal && rimVal > 0.01)) {
        bestVal = rimVal;
        bestTier = tKey;
        bestPreset = preset;
      }
    }
    if (!bestTier || !bestPreset || bestVal <= 0.01) return null;
    return { tier: bestTier, preset: bestPreset, intensity: bestVal };
  }, [draftConfig, effectiveTiers]);

  const applyTilt = (el: HTMLDivElement, nx: number, ny: number, active: boolean) => {
    const tiltDeg = draftConfig.globalTuning.tilt3D
      ? (draftConfig.applyGlobally ? draftConfig.tiltStrengthDeg : 10)
      : 0;
    if (compact || tiltDeg <= 0.01) {
      el.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg) scale(1)';
      return;
    }
    el.style.transition = active
      ? 'transform 90ms ease-out'
      : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)';
    el.style.transform = active
      ? `perspective(900px) rotateX(${(-ny * tiltDeg).toFixed(2)}deg) rotateY(${(nx * tiltDeg).toFixed(2)}deg) scale(1.015)`
      : 'perspective(900px) rotateX(0deg) rotateY(0deg) scale(1)';
  };

  const activeMercuryRadius = (() => {
    if (
      !draftConfig.applyGlobally ||
      effectiveTiers.mercury < 1 ||
      !draftConfig.auras.mercury.enabled
    ) {
      return borderRadius;
    }
    const mKey = Math.min(5, Math.max(1, Math.round(effectiveTiers.mercury))) as AuraTierKey;
    const rawR = draftConfig.auras.mercury.tiers[mKey].mercury?.radiusPx;
    if (typeof rawR !== 'number') return borderRadius;
    const clamped = Math.max(0, Math.min(48, rawR));
    return compact ? Math.round(clamped * (width / 264)) : clamped;
  })();

  return (
    <div
      ref={wrapRef}
      onClick={onClick}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2));
        const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2));
        pointerRef.current = { x: nx, y: ny, active: true };
        applyTilt(e.currentTarget, nx, ny, true);
      }}
      onPointerLeave={(e) => {
        pointerRef.current = { x: 0, y: -0.2, active: false };
        applyTilt(e.currentTarget, 0, 0, false);
      }}
      style={{
        position: 'relative',
        width,
        height,
        borderRadius: activeMercuryRadius,
        overflow: 'visible',
        transform: compact ? undefined : 'perspective(900px) rotateX(0deg) rotateY(0deg) scale(1)',
        transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
        willChange: compact ? undefined : 'transform',
        cursor: onClick ? 'pointer' : 'default',
        flexShrink: 0,
      }}
    >
      <div
        style={{
          position: 'relative',
          width,
          height,
          overflow: 'visible',
          pointerEvents: 'none',
          backfaceVisibility: 'hidden',
          outline: '1px solid transparent',
        }}
      >
        <AuraEvolutionCard
          char={char}
          meaning={meaning}
          reading={reading}
          tiers={effectiveTiers}
          tuning={draftConfig.applyGlobally ? draftConfig.globalTuning : DEFAULT_PROTOTYPE_TUNING}
          width={width}
          height={height}
          compact={compact}
          detailLevel={compact ? 'compact' : 'inspect'}
          suppressSolarisRim
          bypassBhPoolLimit
          bypassMercuryPoolLimit
          bypassAetherPoolLimit
          bypassSakuraPoolLimit={!compact}
          bypassAuroraPoolLimit={!compact}
          bypassTsukiyomiPoolLimit={!compact}
          externalPointerRef={pointerRef}
          overrideGlobalAuraConfig={draftConfig}
        />
      </div>

      {activeRim && (
        <SolarFlareRimCanvas
          width={width}
          height={height}
          borderRadius={activeMercuryRadius}
          tier={activeRim.tier}
          intensity={activeRim.intensity}
          spread={activeRim.preset.spread}
          speed={activeRim.preset.speed}
          flareColor={hexToNormalizedRgb(activeRim.preset.hex)}
          fallbackHex={activeRim.preset.hex}
          pointerRef={pointerRef}
          compact={compact}
          centerClear={activeRim.preset.centerClear}
          bleed={compact ? 18 : 112}
          bypassPoolLimit
        />
      )}
    </div>
  );
};

export const SolarisMockSandbox: React.FC = () => {
  const { resolvedTheme } = useColorMode();
  const isLight = resolvedTheme === 'light';
  const savedConfig = useGlobalAuraConfig();

  const [selectedAura, setSelectedAura] = useState<EssenceId>('solaris');
  const [tier, setTier] = useState<AuraTierKey>(5);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('aura');
  const [mercurySubTab, setMercurySubTab] = useState<'bevel' | 'font'>('bevel');
  const [sampleIdx, setSampleIdx] = useState(0);
  const [customChar, setCustomChar] = useState('');
  const [extraTiers, setExtraTiers] = useState<EssenceTierMap>(() => createEmptyTierMap());
  const [draftConfig, setDraftConfig] = useState<GlobalAuraConfig>(() =>
    cloneGlobalAuraConfig(savedConfig)
  );
  const [studioMode, setStudioMode] = useState<'creator' | 'aether_lab'>('creator');
  const [autoCycle, setAutoCycle] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  React.useEffect(() => {
    if (!autoCycle) return;
    const id = window.setInterval(() => {
      setTier((prev) => (prev >= 5 ? 1 : ((prev + 1) as AuraTierKey)));
    }, 1500);
    return () => window.clearInterval(id);
  }, [autoCycle]);

  const sample = KANJI_SAMPLES[sampleIdx];
  const activeChar = customChar.trim().slice(0, 1) || sample.char;
  const activeDef = CONDENSED_ESSENCES[selectedAura];
  const activeAuraDraft = draftConfig.auras[selectedAura];
  const activeTierDraft = activeAuraDraft.tiers[tier];
  const activeTierSaved = savedConfig.auras[selectedAura].tiers[tier];
  const isSolaris = selectedAura === 'solaris';
  const isSingularity = selectedAura === 'singularity';
  const isMercury = selectedAura === 'mercury';
  const isAether = selectedAura === 'kotodama';
  const isSakura = selectedAura === 'sakura';
  const isAurora = selectedAura === 'aurora';
  const activeSingularityParams: SingularityShaderParams =
    activeTierDraft.singularity ?? DEFAULT_SINGULARITY_SHADER_PARAMS;
  const activeMercuryParams: MercuryShaderParams =
    activeTierDraft.mercury ?? DEFAULT_MERCURY_SHADER_PARAMS;
  const activeMercuryFontParams: MercuryFontParams =
    activeTierDraft.mercuryFont ?? createDefaultMercuryFontParams(tier);
  const activeSakuraParams: SakuraShaderParams =
    activeTierDraft.sakura ?? createDefaultSakuraShaderParams(tier);
  const activeSakuraStyleMode: SakuraStyleMode = activeSakuraParams.styleMode ?? 'classic';
  const activeAuroraParams: AuroraShaderParams =
    activeTierDraft.aurora ?? createDefaultAuroraShaderParams(tier);
  const activeAuroraStyleMode: AuroraStyleMode = activeAuroraParams.styleMode ?? 'classic';

  const updateAuroraParams = (patch: Partial<AuroraShaderParams>) => {
    setDraftConfig((prev) => {
      const cur = prev.auras[selectedAura].tiers[tier];
      return {
        ...prev,
        auras: {
          ...prev.auras,
          [selectedAura]: {
            ...prev.auras[selectedAura],
            tiers: {
              ...prev.auras[selectedAura].tiers,
              [tier]: {
                ...cur,
                aurora: {
                  ...(cur.aurora ?? createDefaultAuroraShaderParams(tier)),
                  ...patch,
                },
              },
            },
          },
        },
      };
    });
  };

  const setAuroraStyleModeAllTiers = (mode: AuroraStyleMode) => {
    setDraftConfig((prev) => {
      const curAura = prev.auras.aurora;
      const nextTiers = { ...curAura.tiers };
      for (const k of AURA_TIER_KEYS) {
        const t = curAura.tiers[k];
        nextTiers[k] = {
          ...t,
          aurora: {
            ...(t.aurora ?? createDefaultAuroraShaderParams(k)),
            styleMode: mode,
          },
        };
      }
      return {
        ...prev,
        auras: {
          ...prev.auras,
          aurora: {
            ...curAura,
            tiers: nextTiers,
          },
        },
      };
    });
    // Persist the selected variant immediately so reloads always remember the user's choice
    const savedAura = savedConfig.auras.aurora;
    const nextSavedTiers = { ...savedAura.tiers };
    for (const k of AURA_TIER_KEYS) {
      const t = savedAura.tiers[k];
      nextSavedTiers[k] = {
        ...t,
        aurora: {
          ...(t.aurora ?? createDefaultAuroraShaderParams(k)),
          styleMode: mode,
        },
      };
    }
    saveSingleAuraAllTiers('aurora', {
      ...savedAura,
      tiers: nextSavedTiers,
    });
    const label =
      mode === 'classic_refined'
        ? 'Classic Refined'
        : mode === 'borealis'
          ? 'Borealis Curtains'
          : 'Classic (Original)';
    flashNotice(`Aurora variant saved: ${label}`);
  };

  const updateSakuraParams = (patch: Partial<SakuraShaderParams>) => {
    setDraftConfig((prev) => {
      const cur = prev.auras[selectedAura].tiers[tier];
      return {
        ...prev,
        auras: {
          ...prev.auras,
          [selectedAura]: {
            ...prev.auras[selectedAura],
            tiers: {
              ...prev.auras[selectedAura].tiers,
              [tier]: {
                ...cur,
                sakura: {
                  ...(cur.sakura ?? createDefaultSakuraShaderParams(tier)),
                  ...patch,
                },
              },
            },
          },
        },
      };
    });
  };

  const setSakuraStyleModeAllTiers = (mode: SakuraStyleMode) => {
    setDraftConfig((prev) => {
      const curAura = prev.auras.sakura;
      const nextTiers = { ...curAura.tiers };
      for (const k of AURA_TIER_KEYS) {
        const t = curAura.tiers[k];
        nextTiers[k] = {
          ...t,
          sakura: {
            ...(t.sakura ?? createDefaultSakuraShaderParams(k)),
            styleMode: mode,
          },
        };
      }
      return {
        ...prev,
        auras: {
          ...prev.auras,
          sakura: {
            ...curAura,
            tiers: nextTiers,
          },
        },
      };
    });
    // Persist the selected variant immediately so reloads always remember the user's choice
    const savedAura = savedConfig.auras.sakura;
    const nextSavedTiers = { ...savedAura.tiers };
    for (const k of AURA_TIER_KEYS) {
      const t = savedAura.tiers[k];
      nextSavedTiers[k] = {
        ...t,
        sakura: {
          ...(t.sakura ?? createDefaultSakuraShaderParams(k)),
          styleMode: mode,
        },
      };
    }
    saveSingleAuraAllTiers('sakura', {
      ...savedAura,
      tiers: nextSavedTiers,
    });
    const label =
      mode === 'classic_refined'
        ? 'Classic Refined'
        : mode === 'cosmic_nebula'
          ? 'Cosmic Nebula'
          : 'Classic (Original)';
    flashNotice(`Sakura variant saved: ${label}`);
  };

  const handleUpdateDraftAetherLab = (
    targetTier: AuraTierKey,
    patch: Partial<AetherShaderParams>
  ) => {
    setDraftConfig((prev) => {
      const cur = prev.auras.kotodama.tiers[targetTier];
      return {
        ...prev,
        auras: {
          ...prev.auras,
          kotodama: {
            ...prev.auras.kotodama,
            tiers: {
              ...prev.auras.kotodama.tiers,
              [targetTier]: {
                ...cur,
                aether: {
                  ...(cur.aether ?? createDefaultAetherShaderParams(targetTier)),
                  ...patch,
                  styleMode: 'classic',
                },
              },
            },
          },
        },
      };
    });
  };

  const updateSingularityParams = (patch: Partial<SingularityShaderParams>) => {
    setDraftConfig((prev) => {
      const cur = prev.auras[selectedAura].tiers[tier];
      return {
        ...prev,
        auras: {
          ...prev.auras,
          [selectedAura]: {
            ...prev.auras[selectedAura],
            tiers: {
              ...prev.auras[selectedAura].tiers,
              [tier]: {
                ...cur,
                singularity: {
                  ...(cur.singularity ?? DEFAULT_SINGULARITY_SHADER_PARAMS),
                  ...patch,
                },
              },
            },
          },
        },
      };
    });
  };

  const updateMercuryParams = (patch: Partial<MercuryShaderParams>) => {
    setDraftConfig((prev) => {
      const cur = prev.auras[selectedAura].tiers[tier];
      return {
        ...prev,
        auras: {
          ...prev.auras,
          [selectedAura]: {
            ...prev.auras[selectedAura],
            tiers: {
              ...prev.auras[selectedAura].tiers,
              [tier]: {
                ...cur,
                mercury: {
                  ...(cur.mercury ?? DEFAULT_MERCURY_SHADER_PARAMS),
                  ...patch,
                },
              },
            },
          },
        },
      };
    });
  };

  const updateMercuryFontParams = (patch: Partial<MercuryFontParams>) => {
    setDraftConfig((prev) => {
      const cur = prev.auras[selectedAura].tiers[tier];
      return {
        ...prev,
        auras: {
          ...prev.auras,
          [selectedAura]: {
            ...prev.auras[selectedAura],
            tiers: {
              ...prev.auras[selectedAura].tiers,
              [tier]: {
                ...cur,
                mercuryFont: {
                  ...(cur.mercuryFont ?? createDefaultMercuryFontParams(tier)),
                  ...patch,
                },
              },
            },
          },
        },
      };
    });
  };

  // Transfers the active tier's Plate & Bevel settings cleanly onto the SAME tier's Kanji Font
  const handleTransferBevelToFont = () => {
    if (!isMercury) return;
    playSound('uiClick');
    setDraftConfig((prev) => {
      const cur = prev.auras.mercury.tiers[tier];
      const mp = cur.mercury ?? DEFAULT_MERCURY_SHADER_PARAMS;
      const curFont = cur.mercuryFont ?? createDefaultMercuryFontParams(tier);
      const hasCustomBevelTint = cur.colorTintStrength > 0.01;
      const nextFont: MercuryFontParams = {
        ...curFont,
        enabled: true,
        intensity: cur.intensity,
        metalness: mp.metalness,
        roughness: mp.roughness,
        blurStrength: mp.blurStrength,
        // Preserve vivid Aura fusion colors unless the bevel explicitly carries a tinted grayscale look
        grayscale: hasCustomBevelTint ? mp.grayscale : 0,
        warp: mp.warp,
        warpScale: mp.warpScale,
        bevel: mp.bevel,
        shine: mp.shine,
        glare: mp.glare,
        antialiasing: mp.antialiasing,
        speed: cur.speed,
        // Never overwrite an existing Font tint with blank white/silver when the bevel has no custom tint
        tintHex: hasCustomBevelTint ? cur.hex : curFont.tintHex,
        tintStrength: hasCustomBevelTint ? cur.colorTintStrength : curFont.tintStrength,
        auraBlend: Math.max(curFont.auraBlend ?? 0.75, hasCustomBevelTint ? 0.5 : 0.75),
      };
      return {
        ...prev,
        auras: {
          ...prev.auras,
          mercury: {
            ...prev.auras.mercury,
            tiers: {
              ...prev.auras.mercury.tiers,
              [tier]: {
                ...cur,
                mercuryFont: nextFont,
              },
            },
          },
        },
      };
    });
    flashNotice(`Transferred Mercury T${tier} Bevel → Kanji Font (click Save to persist)`);
  };

  const isTierDirty =
    !auraTierSettingsEqual(activeTierDraft, activeTierSaved) ||
    activeAuraDraft.enabled !== savedConfig.auras[selectedAura].enabled;
  const isMixerDirty =
    !tuningEqual(draftConfig.globalTuning, savedConfig.globalTuning) ||
    Math.abs(draftConfig.tiltStrengthDeg - savedConfig.tiltStrengthDeg) > 0.01 ||
    draftConfig.mercuryMaterialMode !== savedConfig.mercuryMaterialMode;
  const dirtyAuras = CONDENSED_ESSENCE_ORDER.filter(
    (id) => !perAuraConfigEqual(draftConfig.auras[id], savedConfig.auras[id])
  );
  const totalDirtyCount = dirtyAuras.length + (isMixerDirty ? 1 : 0);

  const flashNotice = (msg: string) => {
    setSaveNotice(msg);
    window.setTimeout(() => {
      setSaveNotice((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const updateActiveTier = (patch: Partial<AuraTierCustomSettings>) => {
    setDraftConfig((prev) => {
      const cur = prev.auras[selectedAura].tiers[tier];
      const nextIntensity = patch.intensity ?? cur.intensity;
      const updated: AuraTierCustomSettings = {
        ...cur,
        ...patch,
        ...(isSolaris
          ? {
              intensity: nextIntensity,
              rimIntensity: patch.rimIntensity ?? nextIntensity,
              colorTintStrength: 1.0,
            }
          : {}),
      };
      return {
        ...prev,
        auras: {
          ...prev.auras,
          [selectedAura]: {
            ...prev.auras[selectedAura],
            tiers: {
              ...prev.auras[selectedAura].tiers,
              [tier]: updated,
            },
          },
        },
      };
    });
  };

  const updateMixer = (patch: Partial<PrototypeCardTuning>) => {
    setDraftConfig((prev) => ({
      ...prev,
      globalTuning: { ...prev.globalTuning, ...patch },
    }));
  };

  const handleToggleAuraEnabled = () => {
    playSound('uiClick');
    setDraftConfig((prev) => ({
      ...prev,
      auras: {
        ...prev.auras,
        [selectedAura]: {
          ...prev.auras[selectedAura],
          enabled: !prev.auras[selectedAura].enabled,
        },
      },
    }));
  };

  const setMercuryMode = (mode: MercuryMaterialMode) => {
    playSound('uiClick');
    setDraftConfig((prev) => ({
      ...prev,
      mercuryMaterialMode: mode,
    }));
  };

  const isMercuryVisibleInPreview = isMercury || (extraTiers.mercury ?? 0) >= 1;

  const buildPanelGlobalOverrides = () => ({
    ...(isMercury ? { mercuryMaterialMode: draftConfig.mercuryMaterialMode } : {}),
    tiltStrengthDeg: draftConfig.tiltStrengthDeg,
    tilt3D: draftConfig.globalTuning.tilt3D,
  });

  const handleSaveTier = () => {
    playSound('uiClick');
    const saved = saveSingleAuraTier(
      selectedAura,
      tier,
      activeTierDraft,
      activeAuraDraft.enabled,
      buildPanelGlobalOverrides()
    );
    setDraftConfig((prev) => ({
      ...prev,
      tiltStrengthDeg: saved.tiltStrengthDeg,
      mercuryMaterialMode: saved.mercuryMaterialMode,
      globalTuning: { ...prev.globalTuning, tilt3D: saved.globalTuning.tilt3D },
      auras: {
        ...prev.auras,
        [selectedAura]: {
          ...prev.auras[selectedAura],
          enabled: saved.auras[selectedAura].enabled,
          tiers: {
            ...prev.auras[selectedAura].tiers,
            [tier]: cloneTierSettings(saved.auras[selectedAura].tiers[tier]),
          },
        },
      },
    }));
    flashNotice(`Saved ${activeDef.name} T${tier} globally across all profiles`);
  };

  // Save T1-T5: applies the currently edited tier's sliders & effects to ALL tiers T1-T5 and persists globally
  const handleSaveSelectedAuraAllTiers = () => {
    playSound('uiClick');
    const saved = copyAuraTierToAllTiers(
      selectedAura,
      activeTierDraft,
      activeAuraDraft.enabled,
      buildPanelGlobalOverrides()
    );
    setDraftConfig((prev) => ({
      ...prev,
      tiltStrengthDeg: saved.tiltStrengthDeg,
      mercuryMaterialMode: saved.mercuryMaterialMode,
      globalTuning: { ...prev.globalTuning, tilt3D: saved.globalTuning.tilt3D },
      auras: {
        ...prev.auras,
        [selectedAura]: {
          enabled: saved.auras[selectedAura].enabled,
          tiers: {
            1: cloneTierSettings(saved.auras[selectedAura].tiers[1]),
            2: cloneTierSettings(saved.auras[selectedAura].tiers[2]),
            3: cloneTierSettings(saved.auras[selectedAura].tiers[3]),
            4: cloneTierSettings(saved.auras[selectedAura].tiers[4]),
            5: cloneTierSettings(saved.auras[selectedAura].tiers[5]),
          },
        },
      },
    }));
    flashNotice(`Applied ${activeDef.name} T${tier} & saved across T1–T5 globally`);
  };

  // Save All Drafts (Keep Per-Tier): saves all 5 individually customized tiers without overwriting one with another
  const handleSaveDistinctDraftsAllTiers = () => {
    playSound('uiClick');
    const saved = saveSingleAuraAllTiers(
      selectedAura,
      activeAuraDraft,
      buildPanelGlobalOverrides()
    );
    setDraftConfig((prev) => ({
      ...prev,
      tiltStrengthDeg: saved.tiltStrengthDeg,
      mercuryMaterialMode: saved.mercuryMaterialMode,
      globalTuning: { ...prev.globalTuning, tilt3D: saved.globalTuning.tilt3D },
      auras: {
        ...prev.auras,
        [selectedAura]: {
          enabled: saved.auras[selectedAura].enabled,
          tiers: {
            1: cloneTierSettings(saved.auras[selectedAura].tiers[1]),
            2: cloneTierSettings(saved.auras[selectedAura].tiers[2]),
            3: cloneTierSettings(saved.auras[selectedAura].tiers[3]),
            4: cloneTierSettings(saved.auras[selectedAura].tiers[4]),
            5: cloneTierSettings(saved.auras[selectedAura].tiers[5]),
          },
        },
      },
    }));
    flashNotice(`Saved all 5 distinct ${activeDef.name} tier drafts (T1–T5) globally`);
  };

  // Mercury-only partial copy: apply Plate & Bevel across T1-T5 while preserving distinct Kanji Fonts
  const handleCopyMercuryBevelToAll = () => {
    if (!isMercury) return;
    playSound('uiClick');
    const src = activeTierDraft;
    const nextAura = {
      enabled: activeAuraDraft.enabled,
      tiers: {
        1: {
          ...cloneTierSettings(activeAuraDraft.tiers[1]),
          hex: src.hex,
          colorTintStrength: src.colorTintStrength,
          intensity: src.intensity,
          rimIntensity: src.rimIntensity,
          spread: src.spread,
          speed: src.speed,
          centerClear: src.centerClear,
          mercury: { ...(src.mercury ?? DEFAULT_MERCURY_SHADER_PARAMS) },
        },
        2: {
          ...cloneTierSettings(activeAuraDraft.tiers[2]),
          hex: src.hex,
          colorTintStrength: src.colorTintStrength,
          intensity: src.intensity,
          rimIntensity: src.rimIntensity,
          spread: src.spread,
          speed: src.speed,
          centerClear: src.centerClear,
          mercury: { ...(src.mercury ?? DEFAULT_MERCURY_SHADER_PARAMS) },
        },
        3: {
          ...cloneTierSettings(activeAuraDraft.tiers[3]),
          hex: src.hex,
          colorTintStrength: src.colorTintStrength,
          intensity: src.intensity,
          rimIntensity: src.rimIntensity,
          spread: src.spread,
          speed: src.speed,
          centerClear: src.centerClear,
          mercury: { ...(src.mercury ?? DEFAULT_MERCURY_SHADER_PARAMS) },
        },
        4: {
          ...cloneTierSettings(activeAuraDraft.tiers[4]),
          hex: src.hex,
          colorTintStrength: src.colorTintStrength,
          intensity: src.intensity,
          rimIntensity: src.rimIntensity,
          spread: src.spread,
          speed: src.speed,
          centerClear: src.centerClear,
          mercury: { ...(src.mercury ?? DEFAULT_MERCURY_SHADER_PARAMS) },
        },
        5: {
          ...cloneTierSettings(activeAuraDraft.tiers[5]),
          hex: src.hex,
          colorTintStrength: src.colorTintStrength,
          intensity: src.intensity,
          rimIntensity: src.rimIntensity,
          spread: src.spread,
          speed: src.speed,
          centerClear: src.centerClear,
          mercury: { ...(src.mercury ?? DEFAULT_MERCURY_SHADER_PARAMS) },
        },
      },
    };
    const saved = saveSingleAuraAllTiers('mercury', nextAura, buildPanelGlobalOverrides());
    setDraftConfig((prev) => ({
      ...prev,
      tiltStrengthDeg: saved.tiltStrengthDeg,
      mercuryMaterialMode: saved.mercuryMaterialMode,
      globalTuning: { ...prev.globalTuning, tilt3D: saved.globalTuning.tilt3D },
      auras: {
        ...prev.auras,
        mercury: {
          enabled: saved.auras.mercury.enabled,
          tiers: {
            1: cloneTierSettings(saved.auras.mercury.tiers[1]),
            2: cloneTierSettings(saved.auras.mercury.tiers[2]),
            3: cloneTierSettings(saved.auras.mercury.tiers[3]),
            4: cloneTierSettings(saved.auras.mercury.tiers[4]),
            5: cloneTierSettings(saved.auras.mercury.tiers[5]),
          },
        },
      },
    }));
    flashNotice(`Applied T${tier} Plate & Bevel → T1–T5 (Kanji Fonts kept separate)`);
  };

  // Mercury-only partial copy: apply Kanji Font across T1-T5 while preserving distinct Plate & Bevels
  const handleCopyMercuryFontToAll = () => {
    if (!isMercury) return;
    playSound('uiClick');
    const srcFont = activeTierDraft.mercuryFont ?? createDefaultMercuryFontParams(tier);
    const nextAura = {
      enabled: activeAuraDraft.enabled,
      tiers: {
        1: { ...cloneTierSettings(activeAuraDraft.tiers[1]), mercuryFont: { ...srcFont } },
        2: { ...cloneTierSettings(activeAuraDraft.tiers[2]), mercuryFont: { ...srcFont } },
        3: { ...cloneTierSettings(activeAuraDraft.tiers[3]), mercuryFont: { ...srcFont } },
        4: { ...cloneTierSettings(activeAuraDraft.tiers[4]), mercuryFont: { ...srcFont } },
        5: { ...cloneTierSettings(activeAuraDraft.tiers[5]), mercuryFont: { ...srcFont } },
      },
    };
    const saved = saveSingleAuraAllTiers('mercury', nextAura, buildPanelGlobalOverrides());
    setDraftConfig((prev) => ({
      ...prev,
      tiltStrengthDeg: saved.tiltStrengthDeg,
      mercuryMaterialMode: saved.mercuryMaterialMode,
      globalTuning: { ...prev.globalTuning, tilt3D: saved.globalTuning.tilt3D },
      auras: {
        ...prev.auras,
        mercury: {
          enabled: saved.auras.mercury.enabled,
          tiers: {
            1: cloneTierSettings(saved.auras.mercury.tiers[1]),
            2: cloneTierSettings(saved.auras.mercury.tiers[2]),
            3: cloneTierSettings(saved.auras.mercury.tiers[3]),
            4: cloneTierSettings(saved.auras.mercury.tiers[4]),
            5: cloneTierSettings(saved.auras.mercury.tiers[5]),
          },
        },
      },
    }));
    flashNotice(`Applied T${tier} Kanji Font → T1–T5 (Plate & Bevels kept separate)`);
  };

  const handleResetTier = () => {
    playSound('uiClick');
    const saved = resetSingleAuraTier(selectedAura, tier);
    setDraftConfig((prev) => ({
      ...prev,
      auras: {
        ...prev.auras,
        [selectedAura]: {
          ...prev.auras[selectedAura],
          tiers: {
            ...prev.auras[selectedAura].tiers,
            [tier]: cloneTierSettings(saved.auras[selectedAura].tiers[tier]),
          },
        },
      },
    }));
    flashNotice(`Reset ${activeDef.name} T${tier} to default`);
  };

  const handleResetSelectedAura = () => {
    playSound('uiClick');
    const saved = resetSingleAura(selectedAura);
    setDraftConfig((prev) => ({
      ...prev,
      auras: {
        ...prev.auras,
        [selectedAura]: {
          enabled: saved.auras[selectedAura].enabled,
          tiers: {
            1: cloneTierSettings(saved.auras[selectedAura].tiers[1]),
            2: cloneTierSettings(saved.auras[selectedAura].tiers[2]),
            3: cloneTierSettings(saved.auras[selectedAura].tiers[3]),
            4: cloneTierSettings(saved.auras[selectedAura].tiers[4]),
            5: cloneTierSettings(saved.auras[selectedAura].tiers[5]),
          },
        },
      },
    }));
    flashNotice(`Reset all ${activeDef.name} tiers to defaults`);
  };

  const handleSaveMixer = () => {
    playSound('uiClick');
    const saved = saveGlobalAuraConfig({
      ...savedConfig,
      tiltStrengthDeg: draftConfig.tiltStrengthDeg,
      mercuryMaterialMode: draftConfig.mercuryMaterialMode,
      globalTuning: draftConfig.globalTuning,
    });
    setDraftConfig((prev) => ({
      ...prev,
      tiltStrengthDeg: saved.tiltStrengthDeg,
      mercuryMaterialMode: saved.mercuryMaterialMode,
      globalTuning: { ...saved.globalTuning },
    }));
    flashNotice('Saved Global Tuning & Tilt Strength across all profiles');
  };

  const handleResetMixer = () => {
    playSound('uiClick');
    const saved = saveGlobalAuraConfig({
      ...resetGlobalMixerTuning(),
      tiltStrengthDeg: 10,
    });
    setDraftConfig((prev) => ({
      ...prev,
      tiltStrengthDeg: saved.tiltStrengthDeg,
      globalTuning: { ...saved.globalTuning },
    }));
    flashNotice('Reset Global Tuning & Tilt Strength to defaults');
  };

  const handleSaveEverything = () => {
    playSound('uiClick');
    const saved = saveGlobalAuraConfig(draftConfig);
    setDraftConfig(cloneGlobalAuraConfig(saved));
    flashNotice('Saved ALL 14 Auras + Global Mixer across all profiles');
  };

  const handleResetEverything = () => {
    playSound('uiClick');
    const saved = resetEntireGlobalAuraConfig();
    setDraftConfig(cloneGlobalAuraConfig(saved));
    flashNotice('Reset ALL 14 Auras & Global Mixer to defaults');
  };

  const otherAuras = useMemo(
    () => CONDENSED_ESSENCE_ORDER.filter((id) => id !== selectedAura),
    [selectedAura]
  );
  const activeOtherCount = getActiveEssences(extraTiers).filter(
    (x) => x.id !== selectedAura
  ).length;

  const panelCls = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-[#08080b] border-white/[0.09] text-white';

  return (
    <div className="space-y-4" data-testid="global-aura-studio">
      {/* Header Banner */}
      <div
        className={`rounded-[10px] border p-3.5 flex flex-wrap items-center justify-between gap-3 ${panelCls}`}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-lg border flex items-center justify-center"
            style={{
              backgroundColor: `${activeTierDraft.hex}22`,
              borderColor: `${activeTierDraft.hex}66`,
              color: activeTierDraft.hex,
            }}
          >
            <Sun className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold tracking-tight">
                Global Aura &amp; Flare Studio (All 14 Auras)
              </h3>
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-[9px] font-mono uppercase tracking-[0.14em] text-emerald-200">
                Admin Editor
              </span>
              {totalDirtyCount > 0 ? (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-[9px] font-mono uppercase tracking-[0.12em] text-amber-200">
                  {totalDirtyCount} Unsaved
                </span>
              ) : (
                <span className="px-1.5 py-0.5 rounded bg-sky-500/12 border border-sky-400/30 text-[9px] font-mono uppercase tracking-[0.12em] text-sky-200">
                  All Synced
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#9aa5ba] mt-0.5">
              Customize every Aura card&apos;s color wheel tint, T1–T5 presets, optional VGPU flare rim &amp; Global Mixer. Saves locally across all profiles via{' '}
              <code className="text-[10px] text-[#cbd5e1]">{GLOBAL_AURA_CONFIG_KEY}</code>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-md border border-white/[0.14] bg-black/65 p-0.5"
            role="group"
            aria-label="Studio workspace view"
          >
            <button
              type="button"
              data-testid="studio-view-creator"
              onClick={() => {
                playSound('uiClick');
                setStudioMode('creator');
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                studioMode === 'creator'
                  ? 'bg-white/[0.14] text-white font-semibold'
                  : 'text-[#8994a9] hover:text-white'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>Aura Creator</span>
            </button>
            <button
              type="button"
              data-testid="studio-view-aether-lab"
              onClick={() => {
                playSound('uiClick');
                setStudioMode('aether_lab');
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                studioMode === 'aether_lab'
                  ? 'bg-amber-400/20 text-amber-100 border border-amber-300/40 font-semibold'
                  : 'text-[#8994a9] hover:text-white border border-transparent'
              }`}
            >
              <FlaskConical className="w-3 h-3" />
              <span>Aether Effect Lab</span>
            </button>
          </div>
          <button
            type="button"
            data-testid="global-aura-apply-toggle"
            aria-pressed={draftConfig.applyGlobally}
            onClick={() => {
              playSound('uiClick');
              const saved = setGlobalAuraApplyEnabled(!savedConfig.applyGlobally);
              setDraftConfig((prev) => ({ ...prev, applyGlobally: saved.applyGlobally }));
              flashNotice(
                saved.applyGlobally
                  ? 'Global Aura presets active across all profiles'
                  : 'Global Aura presets paused (using built-in defaults)'
              );
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
              draftConfig.applyGlobally
                ? 'bg-emerald-500/18 border-emerald-400/50 text-emerald-100'
                : 'bg-white/[0.04] border-white/[0.12] text-[#a1a1aa]'
            }`}
          >
            <Globe className="w-3 h-3" />
            <span>Global Live: {draftConfig.applyGlobally ? 'ON' : 'OFF'}</span>
          </button>
          <button
            type="button"
            data-testid="global-aura-save-everything"
            onClick={handleSaveEverything}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-500/22 hover:bg-emerald-500/32 border border-emerald-400/55 text-[11px] font-semibold text-emerald-100 cursor-pointer"
          >
            <Save className="w-3 h-3" />
            <span>Save Everything</span>
          </button>
          {studioMode === 'creator' && (
            <button
              type="button"
              onClick={() => {
                playSound('uiClick');
                setAutoCycle((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] text-[11px] font-medium text-white cursor-pointer"
            >
              {autoCycle ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{autoCycle ? 'Stop Cycle' : 'Auto T1→T5'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Save Toast */}
      {saveNotice && (
        <div
          data-testid="global-aura-save-notice"
          className="rounded-lg border border-emerald-400/40 bg-emerald-500/12 px-3 py-2 text-xs font-mono text-emerald-200 flex items-center gap-2"
        >
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>{saveNotice}</span>
        </div>
      )}

      {studioMode === 'aether_lab' ? (
        <AetherAlchemyLabTool
          draftConfig={draftConfig}
          onUpdateDraftAether={handleUpdateDraftAetherLab}
          onSavedNotice={flashNotice}
        />
      ) : (
        <>
          {/* ALL 14 AURAS SELECTOR BAR */}
          <div className={`rounded-[12px] border p-3 ${panelCls}`}>
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8994a9]">
            Select Aura to Edit ({CONDENSED_ESSENCE_ORDER.length} Total)
          </span>
          <span className="text-[10px] font-mono text-[#7c869b]">
            Rank {activeDef.rank} · {activeDef.name} {activeDef.jpName}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CONDENSED_ESSENCE_ORDER.map((id) => {
            const def = CONDENSED_ESSENCES[id];
            const aDraft = draftConfig.auras[id];
            const isSel = selectedAura === id;
            const isDirty = !perAuraConfigEqual(aDraft, savedConfig.auras[id]);
            const dotColor = aDraft.tiers[tier].hex;
            return (
              <button
                key={id}
                type="button"
                data-testid={`studio-select-aura-${id}`}
                onClick={() => {
                  playSound('uiClick');
                  setSelectedAura(id);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-mono cursor-pointer transition-colors ${
                  isSel
                    ? 'bg-white/[0.14] text-white font-semibold'
                    : 'bg-[#040406] text-[#a9b3c6] border-white/[0.09] hover:border-white/[0.22] hover:text-white'
                } ${!aDraft.enabled ? 'opacity-55' : ''}`}
                style={isSel ? { borderColor: dotColor } : undefined}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/25 shrink-0"
                  style={{ backgroundColor: dotColor }}
                />
                <span>{def.name}</span>
                {!aDraft.enabled && <span className="text-[9px] text-rose-300">OFF</span>}
                {isDirty && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" title="Unsaved changes" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split: Live Stage (left) + Tabbed Inspector (right) */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-4 items-start">
        {/* LEFT: Hero Card + T1..T5 Strip + Stack Mixer */}
        <div className="space-y-4">
          <div className={`rounded-[12px] border p-5 ${panelCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2 text-[11px] font-mono text-[#9aa5ba]">
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/30"
                  style={{ backgroundColor: activeTierDraft.hex }}
                />
                <span className="font-semibold text-white">
                  {activeDef.name} · T{tier} ({EVOLUTION_TIERS[tier]?.name ?? 'Apex'})
                </span>
                <span>·</span>
                <span>{activeTierDraft.hex}</span>
                {activeOtherCount > 0 && (
                  <>
                    <span>·</span>
                    <span className="text-sky-300">+{activeOtherCount} stacked</span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1">
                {KANJI_SAMPLES.map((k, idx) => (
                  <button
                    key={k.char}
                    type="button"
                    onClick={() => {
                      setSampleIdx(idx);
                      setCustomChar('');
                    }}
                    className={`w-7 h-7 rounded-md text-sm font-serif border cursor-pointer ${
                      !customChar && sampleIdx === idx
                        ? 'bg-white text-black border-white font-bold'
                        : 'bg-white/[0.04] text-[#cbd5e1] border-white/[0.12] hover:bg-white/[0.1]'
                    }`}
                    lang="ja"
                  >
                    {k.char}
                  </button>
                ))}
                <input
                  type="text"
                  maxLength={1}
                  value={customChar}
                  onChange={(e) => setCustomChar(e.target.value)}
                  placeholder="字"
                  aria-label="Custom kanji"
                  className="w-8 h-7 text-center rounded-md bg-[#040406] border border-white/[0.15] text-sm font-serif text-white placeholder:text-[#52525b] outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {/* Mercury Before / After A/B Comparison & Quick Stack Bar */}
            {isMercuryVisibleInPreview && (
              <div className="mb-3 p-2.5 rounded-lg bg-[#040406] border border-white/[0.1] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#94a3b8]">
                    Mercury Compare
                  </span>
                  <div
                    className="inline-flex rounded-md border border-white/[0.14] bg-black p-0.5"
                    role="group"
                    aria-label="Mercury shader before and after comparison"
                  >
                    <button
                      type="button"
                      data-testid="mercury-mode-legacy"
                      onClick={() => setMercuryMode('legacy_overlay')}
                      className={`px-2.5 py-1 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                        draftConfig.mercuryMaterialMode === 'legacy_overlay'
                          ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40 font-semibold'
                          : 'text-[#8994a9] hover:text-white border border-transparent'
                      }`}
                    >
                      Before · Silver Overlay
                    </button>
                    <button
                      type="button"
                      data-testid="mercury-mode-anodized"
                      onClick={() => setMercuryMode('anodized')}
                      className={`px-2.5 py-1 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                        draftConfig.mercuryMaterialMode === 'anodized'
                          ? 'bg-sky-400/20 text-sky-100 border border-sky-400/45 font-semibold'
                          : 'text-[#8994a9] hover:text-white border border-transparent'
                      }`}
                    >
                      After · Anodized Metal
                    </button>
                    <button
                      type="button"
                      data-testid="mercury-mode-bevel"
                      onClick={() => setMercuryMode('bevel_only')}
                      className={`px-2.5 py-1 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                        draftConfig.mercuryMaterialMode === 'bevel_only'
                          ? 'bg-slate-200/20 text-white border border-slate-300/50 font-semibold'
                          : 'text-[#8994a9] hover:text-white border border-transparent'
                      }`}
                    >
                      Bevel Only · Frame
                    </button>
                  </div>
                </div>

                {isMercury && (
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: 'solo', label: 'Solo', tiers: {} },
                        { id: 'starlight', label: '+ Starlight', tiers: { starlight: 4 } },
                        { id: 'sakura', label: '+ Sakura', tiers: { sakura: 4 } },
                        { id: 'aurora', label: '+ Aurora', tiers: { aurora: 4 } },
                        { id: 'redshift', label: '+ Redshift', tiers: { redshift: 4 } },
                        { id: 'solaris', label: '+ Solaris', tiers: { solaris: 4 } },
                        {
                          id: 'multi',
                          label: '+ Multi-Stack',
                          tiers: { starlight: 4, sakura: 4, aurora: 4, solaris: 3 },
                        },
                      ] as const
                    ).map((combo) => (
                      <button
                        key={combo.id}
                        type="button"
                        data-testid={`mercury-compare-${combo.id}`}
                        onClick={() => {
                          playSound('uiClick');
                          setExtraTiers(createTierMap(combo.tiers));
                        }}
                        className="px-2 py-0.5 rounded border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.1] hover:border-white/25 text-[10px] font-mono text-[#cbd5e1] cursor-pointer transition-colors"
                      >
                        {combo.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Classic Aether Notice + Link to Standalone Aether Effect Lab */}
            {isAether && (
              <div className="mb-3 p-2.5 rounded-lg bg-[#040406] border border-teal-400/25 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-teal-300">
                    Aether · Classic Design (Original)
                  </span>
                  <span className="text-[10px] font-mono text-[#7c869b]">
                    (Bioluminescent Jade &amp; Opal B-Spline Mesh + Iridescent Sheen)
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="open-aether-lab-from-stage"
                  onClick={() => {
                    playSound('uiClick');
                    setStudioMode('aether_lab');
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-amber-300/40 bg-amber-400/15 hover:bg-amber-400/25 text-[10px] font-mono text-amber-100 cursor-pointer transition-colors"
                >
                  <FlaskConical className="w-3 h-3" />
                  <span>Open Aether Effect Lab</span>
                </button>
              </div>
            )}

            {/* Quick Sakura Variant Switcher (Classic Original / Classic Refined / Cosmic Nebula) & Stack Showcase */}
            {isSakura && (
              <div className="mb-3 p-2.5 rounded-lg bg-[#040406] border border-pink-400/25 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-pink-300">
                      {activeSakuraStyleMode === 'classic_refined'
                        ? 'Sakura · Classic Refined (Silk Breeze & Petals)'
                        : activeSakuraStyleMode === 'cosmic_nebula'
                          ? 'Sakura · Cosmic Nebula Evolution'
                          : 'Sakura · Classic Design (Original)'}
                    </span>
                    <span className="text-[10px] font-mono text-[#7c869b]">
                      {activeSakuraStyleMode === 'classic_refined'
                        ? '(Original 6×7 Mesh + Feathered Rose Breeze, Blush Blooms & 3D Petals)'
                        : activeSakuraStyleMode === 'cosmic_nebula'
                          ? '(Volumetric Rose Nebula + Silk Trails + 3D Luminous Petals)'
                          : '(Preserved Original B-Spline Mesh + Classic Petals)'}
                    </span>
                  </div>
                  <div className="inline-flex items-center rounded-md border border-white/[0.12] bg-black/60 p-0.5">
                    <button
                      type="button"
                      data-testid="sakura-engine-classic"
                      onClick={() => {
                        playSound('uiClick');
                        setSakuraStyleModeAllTiers('classic');
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                        activeSakuraStyleMode === 'classic'
                          ? 'bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-300/40'
                          : 'text-[#8994a9] hover:text-white border border-transparent'
                      }`}
                    >
                      Classic (Original)
                    </button>
                    <button
                      type="button"
                      data-testid="sakura-engine-classic-refined"
                      onClick={() => {
                        playSound('uiClick');
                        setSakuraStyleModeAllTiers('classic_refined');
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                        activeSakuraStyleMode === 'classic_refined'
                          ? 'bg-rose-500/25 text-rose-100 border border-rose-300/45'
                          : 'text-[#8994a9] hover:text-white border border-transparent'
                      }`}
                    >
                      Classic Refined
                    </button>
                    <button
                      type="button"
                      data-testid="sakura-engine-nebula"
                      onClick={() => {
                        playSound('uiClick');
                        setSakuraStyleModeAllTiers('cosmic_nebula');
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                        activeSakuraStyleMode === 'cosmic_nebula'
                          ? 'bg-pink-500/25 text-pink-100 border border-pink-300/45'
                          : 'text-[#8994a9] hover:text-white border border-transparent'
                      }`}
                    >
                      Cosmic Nebula
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: 'solo', label: 'Solo Sakura', tiers: {} },
                      { id: 'aurora', label: '+ Aurora', tiers: { aurora: 4 } },
                      {
                        id: 'aurora-redshift',
                        label: '+ Aurora + Redshift',
                        tiers: { aurora: 4, redshift: 4, starlight: 3 },
                      },
                      { id: 'solaris', label: '+ Solaris', tiers: { solaris: 4 } },
                      { id: 'mercury', label: '+ Mercury', tiers: { mercury: 4 } },
                      { id: 'singularity', label: '+ Singularity', tiers: { singularity: 4 } },
                      { id: 'aether', label: '+ Aether', tiers: { kotodama: 4 } },
                      { id: 'starlight', label: '+ Starlight', tiers: { starlight: 4 } },
                      {
                        id: 'multi',
                        label: '+ Multi-Stack',
                        tiers: { mercury: 4, solaris: 4, starlight: 3 },
                      },
                    ] as const
                  ).map((combo) => (
                    <button
                      key={combo.id}
                      type="button"
                      data-testid={`sakura-compare-${combo.id}`}
                      onClick={() => {
                        playSound('uiClick');
                        setExtraTiers(createTierMap(combo.tiers));
                      }}
                      className="px-2 py-0.5 rounded border border-white/[0.1] bg-white/[0.03] hover:bg-pink-400/15 hover:border-pink-300/40 text-[10px] font-mono text-[#cbd5e1] cursor-pointer transition-colors"
                    >
                      {combo.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quick Aurora Variant Switcher (Classic Original / Classic Refined / Borealis Curtains) & Stack Showcase */}
            {isAurora && (
              <div className="mb-3 p-2.5 rounded-lg bg-[#040406] border border-emerald-400/25 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-emerald-300">
                      {activeAuroraStyleMode === 'classic_refined'
                        ? 'Aurora · Classic Refined (Feathered Veils)'
                        : activeAuroraStyleMode === 'borealis'
                          ? 'Aurora · Borealis Curtains Evolution'
                          : 'Aurora · Classic Design (Original)'}
                    </span>
                    <span className="text-[10px] font-mono text-[#7c869b]">
                      {activeAuroraStyleMode === 'classic_refined'
                        ? '(Original 6×7 Mesh + Soft Feathered Veils, Ionized Hem & Tapered Filaments)'
                        : activeAuroraStyleMode === 'borealis'
                          ? '(3D Folded Curtains + Geomagnetic Striations + Flowing Ribbons)'
                          : '(Preserved Original Vertical Bars + Filaments & Dial)'}
                    </span>
                  </div>
                  <div className="inline-flex items-center rounded-md border border-white/[0.12] bg-black/60 p-0.5">
                    <button
                      type="button"
                      data-testid="aurora-engine-classic"
                      onClick={() => {
                        playSound('uiClick');
                        setAuroraStyleModeAllTiers('classic');
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                        activeAuroraStyleMode === 'classic'
                          ? 'bg-teal-500/20 text-teal-200 border border-teal-300/40'
                          : 'text-[#8994a9] hover:text-white border border-transparent'
                      }`}
                    >
                      Classic (Original)
                    </button>
                    <button
                      type="button"
                      data-testid="aurora-engine-classic-refined"
                      onClick={() => {
                        playSound('uiClick');
                        setAuroraStyleModeAllTiers('classic_refined');
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                        activeAuroraStyleMode === 'classic_refined'
                          ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-300/45'
                          : 'text-[#8994a9] hover:text-white border border-transparent'
                      }`}
                    >
                      Classic Refined
                    </button>
                    <button
                      type="button"
                      data-testid="aurora-engine-borealis"
                      onClick={() => {
                        playSound('uiClick');
                        setAuroraStyleModeAllTiers('borealis');
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                        activeAuroraStyleMode === 'borealis'
                          ? 'bg-emerald-500/25 text-emerald-100 border border-emerald-300/45'
                          : 'text-[#8994a9] hover:text-white border border-transparent'
                      }`}
                    >
                      Borealis Curtains
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: 'solo', label: 'Solo Aurora', tiers: {} },
                      { id: 'sakura', label: '+ Sakura', tiers: { sakura: 4 } },
                      {
                        id: 'redshift-sakura',
                        label: '+ Redshift + Sakura',
                        tiers: { redshift: 4, sakura: 4, starlight: 4 },
                      },
                      { id: 'solaris', label: '+ Solaris', tiers: { solaris: 4 } },
                      { id: 'mercury', label: '+ Mercury', tiers: { mercury: 4 } },
                      { id: 'singularity', label: '+ Singularity', tiers: { singularity: 4 } },
                      { id: 'aether', label: '+ Aether', tiers: { kotodama: 4 } },
                      { id: 'starlight', label: '+ Starlight', tiers: { starlight: 4 } },
                      {
                        id: 'multi',
                        label: '+ Multi-Stack',
                        tiers: { sakura: 4, solaris: 4, starlight: 3 },
                      },
                    ] as const
                  ).map((combo) => (
                    <button
                      key={combo.id}
                      type="button"
                      data-testid={`aurora-compare-${combo.id}`}
                      onClick={() => {
                        playSound('uiClick');
                        setExtraTiers(createTierMap(combo.tiers));
                      }}
                      className="px-2 py-0.5 rounded border border-white/[0.1] bg-white/[0.03] hover:bg-emerald-400/15 hover:border-emerald-300/40 text-[10px] font-mono text-[#cbd5e1] cursor-pointer transition-colors"
                    >
                      {combo.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-center py-16 px-10 rounded-[10px] bg-black border border-white/[0.06] overflow-visible">
              <div className="flex flex-col items-center gap-3">
                <StudioPreviewCard
                  char={activeChar}
                  meaning={sample.meaning}
                  reading={sample.reading}
                  width={264}
                  height={348}
                  borderRadius={14}
                  selectedAura={selectedAura}
                  tier={tier}
                  extraTiers={extraTiers}
                  draftConfig={draftConfig}
                />
                <div className="text-center">
                  <div
                    className="text-[10px] font-mono uppercase tracking-[0.14em] font-semibold"
                    style={{ color: activeTierDraft.hex }}
                  >
                    {activeDef.name} {activeDef.jpName} · T{tier} {EVOLUTION_TIERS[tier]?.name}
                  </div>
                  <div className="text-[11px] text-[#9aa5ba]">
                    Hover &amp; tilt card to inspect specular, B-spline mesh &amp; flare motion
                  </div>
                </div>
              </div>
            </div>

            {/* Tier Selector */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8994a9]">
                Edit Tier
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {AURA_TIER_KEYS.map((lv) => {
                  const tDraft = activeAuraDraft.tiers[lv];
                  const tDirty = !auraTierSettingsEqual(
                    tDraft,
                    savedConfig.auras[selectedAura].tiers[lv]
                  );
                  return (
                    <button
                      key={lv}
                      type="button"
                      data-testid={`studio-tier-btn-${lv}`}
                      onClick={() => {
                        playSound('uiClick');
                        setTier(lv);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-mono cursor-pointer transition-colors ${
                        tier === lv
                          ? 'bg-white text-black border-white font-bold'
                          : 'bg-white/[0.04] text-[#cbd5e1] border-white/[0.12] hover:bg-white/[0.09]'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full border border-black/30"
                        style={{ backgroundColor: tDraft.hex }}
                      />
                      <span>T{lv}</span>
                      {tDirty && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* T1..T5 Progression Strip */}
          <div className={`rounded-[12px] border p-4 ${panelCls}`}>
            <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8994a9] mb-3">
              {activeDef.name} Progression Strip · T1 → T5
            </div>
            <div className="grid grid-cols-5 gap-2.5">
              {AURA_TIER_KEYS.map((lv) => {
                const tDraft = activeAuraDraft.tiers[lv];
                const tDirty = !auraTierSettingsEqual(
                  tDraft,
                  savedConfig.auras[selectedAura].tiers[lv]
                );
                return (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => {
                      playSound('uiClick');
                      setTier(lv);
                    }}
                    className={`flex flex-col items-center gap-1.5 p-2 rounded-lg border cursor-pointer transition-colors ${
                      tier === lv
                        ? 'border-white/55 bg-white/[0.07]'
                        : 'border-white/[0.07] bg-[#040406] hover:border-white/[0.18]'
                    }`}
                  >
                    <StudioPreviewCard
                      char={activeChar}
                      meaning={sample.meaning}
                      reading={sample.reading}
                      width={96}
                      height={128}
                      borderRadius={11}
                      selectedAura={selectedAura}
                      tier={lv}
                      extraTiers={extraTiers}
                      draftConfig={draftConfig}
                      compact
                    />
                    <span className="text-[10px] font-mono text-[#cbd5e1] whitespace-nowrap inline-flex items-center gap-1">
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: tDraft.hex }}
                      />
                      T{lv} {EVOLUTION_TIERS[lv].name.split('·')[0].trim()}
                      {tDirty ? '*' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Stack Mixer (Preview alongside any other Auras) */}
          <div className={`rounded-[12px] border p-4 space-y-2.5 ${panelCls}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8994a9] flex items-center gap-1.5">
                <Layers className="w-3 h-3 text-sky-300" /> Preview Stack (Layer Other Auras)
              </span>
              {activeOtherCount > 0 && (
                <button
                  type="button"
                  onClick={() => setExtraTiers(createEmptyTierMap())}
                  className="text-[10px] font-mono text-[#9aa5ba] hover:text-white cursor-pointer"
                >
                  Clear Stack
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5">
              {otherAuras.map((id) => {
                const def = CONDENSED_ESSENCES[id];
                const lv = extraTiers[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      playSound('uiClick');
                      setExtraTiers((prev) => ({
                        ...prev,
                        [id]: (prev[id] >= 5 ? 0 : prev[id] + 1) as EvolutionTier,
                      }));
                    }}
                    className={`flex items-center justify-between gap-1 px-2 py-1.5 rounded-md border text-[10px] font-mono cursor-pointer transition-colors ${
                      lv > 0
                        ? 'bg-white/[0.08] text-white'
                        : 'bg-[#040406] text-[#8994a9] border-white/[0.08] hover:border-white/[0.18]'
                    }`}
                    style={
                      lv > 0 ? { borderColor: draftConfig.auras[id].tiers[lv as AuraTierKey].hex } : undefined
                    }
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{
                          backgroundColor: draftConfig.auras[id].tiers[Math.max(1, lv) as AuraTierKey].hex,
                          opacity: lv > 0 ? 1 : 0.45,
                        }}
                      />
                      <span className="truncate">{def.name}</span>
                    </span>
                    <span className={lv > 0 ? 'font-bold text-white' : 'opacity-50'}>
                      {lv > 0 ? `T${lv}` : 'off'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT: Inspector Tabs (Per-Aura Preset vs Global Mixer) */}
        <div className="space-y-4">
          <div className="flex gap-1.5 p-1 rounded-[10px] bg-[#040406] border border-white/[0.08]">
            <button
              type="button"
              data-testid="studio-inspector-aura-tab"
              onClick={() => {
                playSound('uiClick');
                setInspectorTab('aura');
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                inspectorTab === 'aura'
                  ? 'bg-white/[0.12] text-white'
                  : 'text-[#8994a9] hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {activeDef.name} (T{tier})
              </span>
              {isTierDirty && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
            </button>
            <button
              type="button"
              data-testid="studio-inspector-mixer-tab"
              onClick={() => {
                playSound('uiClick');
                setInspectorTab('mixer');
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                inspectorTab === 'mixer'
                  ? 'bg-white/[0.12] text-white'
                  : 'text-[#8994a9] hover:text-white'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Global Mixer</span>
              {isMixerDirty && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
            </button>
          </div>

          {inspectorTab === 'aura' ? (
            <>
              {/* Color Wheel Card */}
              <div className={`rounded-[12px] border p-4 space-y-3 ${panelCls}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8994a9]">
                    {activeDef.name} · T{tier} Color Wheel
                  </span>
                  <button
                    type="button"
                    data-testid="studio-aura-enabled-toggle"
                    onClick={handleToggleAuraEnabled}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-mono cursor-pointer ${
                      activeAuraDraft.enabled
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                        : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                    }`}
                  >
                    {activeAuraDraft.enabled ? (
                      <Eye className="w-3 h-3" />
                    ) : (
                      <EyeOff className="w-3 h-3" />
                    )}
                    <span>{activeAuraDraft.enabled ? 'Visible' : 'Hidden'}</span>
                  </button>
                </div>

                <SolarisColorWheel
                  hex={activeTierDraft.hex}
                  onChange={(nextHex) =>
                    updateActiveTier({
                      hex: nextHex,
                      // Auto-nudge tint strength above 0 on non-Solaris Auras when user picks a color!
                      ...(!isSolaris && activeTierDraft.colorTintStrength < 0.05
                        ? { colorTintStrength: 0.75 }
                        : {}),
                    })
                  }
                />

                {!isSolaris && (
                  <FluxVolumeSlider
                    label="Color Tint Strength"
                    value={Math.round(activeTierDraft.colorTintStrength * 100)}
                    min={0}
                    max={100}
                    step={5}
                    size="xs"
                    showScale={false}
                    formatValue={(v) => (v === 0 ? 'Original' : `${v}%`)}
                    onChange={(v) => updateActiveTier({ colorTintStrength: v / 100 })}
                  />
                )}
              </div>

              {/* Per-Tier Optical Sliders & Saver */}
              <div className={`rounded-[12px] border p-4 space-y-3 ${panelCls}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8994a9] flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3 text-amber-300" /> {activeDef.name} · T{tier} Sliders
                  </span>
                  <span
                    className={`text-[10px] font-mono ${
                      isTierDirty ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  >
                    {isTierDirty ? 'Unsaved changes' : 'Saved globally'}
                  </span>
                </div>

                {isSingularity ? (
                  <div className="space-y-3" data-testid="singularity-custom-sliders">
                    <FluxVolumeSlider
                      label={`T${tier} · Disk Brightness`}
                      value={Math.round(activeTierDraft.intensity * 100)}
                      min={0}
                      max={300}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateActiveTier({ intensity: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · HDR Bloom & Glow`}
                      value={Math.round(activeTierDraft.spread * 100)}
                      min={0}
                      max={200}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateActiveTier({ spread: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Accretion Swirl Speed`}
                      value={Math.round(activeTierDraft.speed * 100)}
                      min={0}
                      max={300}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => (v === 0 ? 'Paused' : `${(v / 100).toFixed(2)}×`)}
                      onChange={(v) => updateActiveTier({ speed: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Disk Plasma Density`}
                      value={Math.round(activeSingularityParams.density * 100)}
                      min={20}
                      max={250}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateSingularityParams({ density: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Disk Turbulence`}
                      value={Math.round(activeSingularityParams.turbulence * 100)}
                      min={0}
                      max={200}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateSingularityParams({ turbulence: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Doppler Beaming`}
                      value={Math.round(activeSingularityParams.doppler * 100)}
                      min={0}
                      max={200}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateSingularityParams({ doppler: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Lensed Starfield`}
                      value={Math.round(activeSingularityParams.starBrightness * 100)}
                      min={0}
                      max={250}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => (v === 0 ? 'Void' : `${v}%`)}
                      onChange={(v) => updateSingularityParams({ starBrightness: v / 100 })}
                    />

                    <div className="pt-2 border-t border-white/[0.08] space-y-3">
                      <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#7c869b]">
                        Geodesic Camera Framing (Live GPU Re-Bake)
                      </div>
                      <FluxVolumeSlider
                        label={`T${tier} · Disk Tilt (Roll)`}
                        value={Math.round(activeSingularityParams.cameraRollDeg)}
                        min={-45}
                        max={45}
                        step={1}
                        size="xs"
                        showScale={false}
                        formatValue={(v) => `${v > 0 ? '+' : ''}${v}°`}
                        onChange={(v) => updateSingularityParams({ cameraRollDeg: v })}
                      />
                      <FluxVolumeSlider
                        label={`T${tier} · Camera Elevation`}
                        value={Math.round(activeSingularityParams.cameraPitchDeg)}
                        min={2}
                        max={35}
                        step={1}
                        size="xs"
                        showScale={false}
                        formatValue={(v) => `${v}°`}
                        onChange={(v) => updateSingularityParams({ cameraPitchDeg: v })}
                      />
                      <FluxVolumeSlider
                        label={`T${tier} · Black Hole Zoom`}
                        value={Math.round(activeSingularityParams.cameraZoom * 100)}
                        min={60}
                        max={150}
                        step={2}
                        size="xs"
                        showScale={false}
                        formatValue={(v) => `${v}%`}
                        onChange={(v) => updateSingularityParams({ cameraZoom: v / 100 })}
                      />
                    </div>
                  </div>
                ) : isMercury ? (
                  <div className="space-y-3" data-testid="mercury-custom-sliders">
                    {/* Before / After / Bevel-Only Shader Mode Toggle */}
                    <div className="p-2 rounded-lg bg-[#040406] border border-white/[0.09] space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-sky-300">
                          Shader Mode (A/B/C)
                        </span>
                        <span className="text-[9px] font-mono text-[#7c869b]">
                          {draftConfig.mercuryMaterialMode === 'legacy_overlay'
                            ? 'Screen Silver Wash'
                            : draftConfig.mercuryMaterialMode === 'bevel_only'
                              ? 'Frame Bevel Only'
                              : 'Anodized Material Modifier'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <button
                          type="button"
                          onClick={() => setMercuryMode('legacy_overlay')}
                          className={`px-1.5 py-1.5 rounded-md border text-[9.5px] font-mono cursor-pointer transition-colors ${
                            draftConfig.mercuryMaterialMode === 'legacy_overlay'
                              ? 'bg-amber-400/20 border-amber-400/45 text-amber-100 font-semibold'
                              : 'bg-black border-white/[0.1] text-[#8994a9] hover:text-white'
                          }`}
                        >
                          Before
                        </button>
                        <button
                          type="button"
                          onClick={() => setMercuryMode('anodized')}
                          className={`px-1.5 py-1.5 rounded-md border text-[9.5px] font-mono cursor-pointer transition-colors ${
                            draftConfig.mercuryMaterialMode === 'anodized'
                              ? 'bg-sky-400/20 border-sky-400/45 text-sky-100 font-semibold'
                              : 'bg-black border-white/[0.1] text-[#8994a9] hover:text-white'
                          }`}
                        >
                          Anodized
                        </button>
                        <button
                          type="button"
                          onClick={() => setMercuryMode('bevel_only')}
                          className={`px-1.5 py-1.5 rounded-md border text-[9.5px] font-mono cursor-pointer transition-colors ${
                            draftConfig.mercuryMaterialMode === 'bevel_only'
                              ? 'bg-slate-200/20 border-slate-300/55 text-white font-semibold'
                              : 'bg-black border-white/[0.1] text-[#8994a9] hover:text-white'
                          }`}
                        >
                          Bevel Only
                        </button>
                      </div>
                    </div>

                    {/* Separate Editor Tabs: Plate & Bevel vs Kanji Font (per-tier T1-T5) */}
                    <div
                      className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#040406] border border-white/[0.1]"
                      role="tablist"
                      aria-label="Mercury editor target"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mercurySubTab === 'bevel'}
                        data-testid="mercury-subtab-bevel"
                        onClick={() => {
                          playSound('uiClick');
                          setMercurySubTab('bevel');
                        }}
                        className={`px-2.5 py-1.5 rounded-md text-[10px] font-mono cursor-pointer transition-colors ${
                          mercurySubTab === 'bevel'
                            ? 'bg-white text-black font-bold'
                            : 'text-[#9aa5ba] hover:text-white hover:bg-white/[0.06]'
                        }`}
                      >
                        Plate &amp; Bevel (T{tier})
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mercurySubTab === 'font'}
                        data-testid="mercury-subtab-font"
                        onClick={() => {
                          playSound('uiClick');
                          setMercurySubTab('font');
                        }}
                        className={`px-2.5 py-1.5 rounded-md text-[10px] font-mono cursor-pointer transition-colors flex items-center justify-center gap-1.5 ${
                          mercurySubTab === 'font'
                            ? 'bg-white text-black font-bold'
                            : 'text-[#9aa5ba] hover:text-white hover:bg-white/[0.06]'
                        }`}
                      >
                        <span>Kanji Font (T{tier})</span>
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            activeMercuryFontParams.enabled ? 'bg-emerald-400' : 'bg-zinc-500'
                          }`}
                        />
                      </button>
                    </div>

                    {mercurySubTab === 'font' ? (
                      <div className="space-y-3" data-testid="mercury-font-sliders">
                        {/* Independent Metallic Kanji Font Toggle */}
                        <div className="flex items-center justify-between p-2 rounded-lg bg-[#040406] border border-white/[0.09]">
                          <div>
                            <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-slate-200">
                              T{tier} · Metallic Kanji Font
                            </div>
                            <div className="text-[9.5px] text-[#7c869b]">
                              Independent per-tier (T1–T5) metallic glyph finish
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              data-testid="mercury-pull-bevel-to-font-btn"
                              title={`Copy Mercury T${tier} Plate & Bevel settings into T${tier} Kanji Font`}
                              onClick={handleTransferBevelToFont}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-[10px] font-mono text-sky-100 cursor-pointer transition-colors"
                            >
                              <Copy className="w-3 h-3" />
                              <span>Pull T{tier} Bevel</span>
                            </button>
                            <button
                              type="button"
                              data-testid="mercury-font-enabled-toggle"
                              onClick={() => {
                                playSound('uiClick');
                                updateMercuryFontParams({
                                  enabled: !activeMercuryFontParams.enabled,
                                });
                              }}
                              className={`px-2.5 py-1 rounded-md border text-[10px] font-mono cursor-pointer ${
                                activeMercuryFontParams.enabled
                                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100 font-semibold'
                                  : 'bg-black border-white/[0.12] text-[#8994a9]'
                              }`}
                            >
                              {activeMercuryFontParams.enabled ? 'ON' : 'OFF'}
                            </button>
                          </div>
                        </div>

                        {/* Kanji Font Shader Variant: Neon Metal vs Reflective Metal (React Bits) */}
                        <div className="p-2 rounded-lg bg-[#040406] border border-white/[0.09] space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-sky-300">
                              Font Shader Variant (T{tier})
                            </span>
                            <span className="text-[9px] font-mono text-[#7c869b]">
                              {(activeMercuryFontParams.fontEngine ?? 'neon_metal') === 'reflective_card'
                                ? 'React Bits ReflectiveCard SDF'
                                : 'Unified Studio Anodized Chrome'}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-1">
                            <button
                              type="button"
                              data-testid="mercury-font-engine-neon-metal"
                              onClick={() => {
                                playSound('uiClick');
                                updateMercuryFontParams({ fontEngine: 'neon_metal' });
                              }}
                              className={`px-2 py-1.5 rounded-md border text-[10px] font-mono cursor-pointer transition-colors ${
                                (activeMercuryFontParams.fontEngine ?? 'neon_metal') === 'neon_metal'
                                  ? 'bg-sky-400/20 border-sky-400/50 text-sky-100 font-semibold'
                                  : 'bg-black border-white/[0.1] text-[#8994a9] hover:text-white'
                              }`}
                            >
                              Neon Metal
                            </button>
                            <button
                              type="button"
                              data-testid="mercury-font-engine-reflective-card"
                              onClick={() => {
                                playSound('uiClick');
                                updateMercuryFontParams({ fontEngine: 'reflective_card' });
                              }}
                              className={`px-2 py-1.5 rounded-md border text-[10px] font-mono cursor-pointer transition-colors ${
                                activeMercuryFontParams.fontEngine === 'reflective_card'
                                  ? 'bg-white/15 border-white/45 text-white font-semibold'
                                  : 'bg-black border-white/[0.1] text-[#8994a9] hover:text-white'
                              }`}
                            >
                              Reflective Metal
                            </button>
                          </div>
                          {activeMercuryFontParams.fontEngine === 'reflective_card' && (
                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
                              <span className="text-[9.5px] font-mono uppercase tracking-[0.12em] text-[#8994a9]">
                                React Bits Finish
                              </span>
                              <div className="grid grid-cols-2 gap-1 w-44">
                                <button
                                  type="button"
                                  data-testid="mercury-font-rc-theme-dark"
                                  onClick={() => {
                                    playSound('uiClick');
                                    updateMercuryFontParams({ reflectiveTheme: 'dark' });
                                  }}
                                  className={`px-2 py-1 rounded border text-[9.5px] font-mono cursor-pointer transition-colors ${
                                    (activeMercuryFontParams.reflectiveTheme ?? 'dark') === 'dark'
                                      ? 'bg-zinc-800 border-white/35 text-white font-semibold'
                                      : 'bg-black border-white/[0.1] text-[#8994a9] hover:text-white'
                                  }`}
                                >
                                  Obsidian Dark
                                </button>
                                <button
                                  type="button"
                                  data-testid="mercury-font-rc-theme-light"
                                  onClick={() => {
                                    playSound('uiClick');
                                    updateMercuryFontParams({ reflectiveTheme: 'light' });
                                  }}
                                  className={`px-2 py-1 rounded border text-[9.5px] font-mono cursor-pointer transition-colors ${
                                    activeMercuryFontParams.reflectiveTheme === 'light'
                                      ? 'bg-slate-200/20 border-slate-200/50 text-white font-semibold'
                                      : 'bg-black border-white/[0.1] text-[#8994a9] hover:text-white'
                                  }`}
                                >
                                  Platinum Light
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* 1-Click Kanji Metal Presets */}
                        <div>
                          <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#7c869b] mb-1.5">
                            Kanji Metal Preset (T{tier})
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {MERCURY_FONT_PRESETS.map((preset) => (
                              <button
                                key={preset.id}
                                type="button"
                                data-testid={`mercury-font-preset-${preset.id}`}
                                onClick={() => {
                                  playSound('uiClick');
                                  const keepEngine = preset.id !== 'reactbits';
                                  updateMercuryFontParams({
                                    ...preset.params,
                                    ...(keepEngine
                                      ? {
                                          fontEngine:
                                            activeMercuryFontParams.fontEngine ?? 'neon_metal',
                                          reflectiveTheme:
                                            activeMercuryFontParams.reflectiveTheme ?? 'dark',
                                        }
                                      : {}),
                                  });
                                }}
                                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-white/[0.12] bg-[#040406] hover:bg-white/[0.1] hover:border-white/30 text-[10px] font-mono text-[#e2e8f0] cursor-pointer transition-colors"
                              >
                                <span
                                  className="w-2 h-2 rounded-full border border-white/25"
                                  style={{ backgroundColor: preset.swatch }}
                                />
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <FluxVolumeSlider
                          label={`T${tier} · Font Intensity`}
                          value={Math.round(activeMercuryFontParams.intensity * 100)}
                          min={0}
                          max={300}
                          step={5}
                          size="xs"
                          showScale={false}
                          formatValue={(v) => `${v}%`}
                          onChange={(v) => updateMercuryFontParams({ intensity: v / 100 })}
                        />
                        <FluxVolumeSlider
                          label={`T${tier} · Font Metalness`}
                          value={Math.round(activeMercuryFontParams.metalness * 100)}
                          min={0}
                          max={100}
                          step={2}
                          size="xs"
                          showScale={false}
                          formatValue={(v) => `${(v / 100).toFixed(2)}`}
                          onChange={(v) => updateMercuryFontParams({ metalness: v / 100 })}
                        />
                        <FluxVolumeSlider
                          label={`T${tier} · Font Roughness`}
                          value={Math.round(activeMercuryFontParams.roughness * 100)}
                          min={0}
                          max={100}
                          step={2}
                          size="xs"
                          showScale={false}
                          formatValue={(v) => `${(v / 100).toFixed(2)}`}
                          onChange={(v) => updateMercuryFontParams({ roughness: v / 100 })}
                        />
                        <FluxVolumeSlider
                          label={`T${tier} · Font Blur`}
                          value={Math.round(activeMercuryFontParams.blurStrength)}
                          min={0}
                          max={40}
                          step={1}
                          size="xs"
                          showScale={false}
                          formatValue={(v) => `${v}px`}
                          onChange={(v) => updateMercuryFontParams({ blurStrength: v })}
                        />
                        <FluxVolumeSlider
                          label={`T${tier} · Font Grayscale`}
                          value={Math.round(activeMercuryFontParams.grayscale * 100)}
                          min={0}
                          max={100}
                          step={2}
                          size="xs"
                          showScale={false}
                          formatValue={(v) => `${(v / 100).toFixed(2)}`}
                          onChange={(v) => updateMercuryFontParams({ grayscale: v / 100 })}
                        />
                        <FluxVolumeSlider
                          label={`T${tier} · Font Shine`}
                          value={Math.round(activeMercuryFontParams.shine * 100)}
                          min={0}
                          max={300}
                          step={5}
                          size="xs"
                          showScale={false}
                          formatValue={(v) => `${(v / 100).toFixed(2)}`}
                          onChange={(v) => updateMercuryFontParams({ shine: v / 100 })}
                        />
                        <FluxVolumeSlider
                          label={`T${tier} · Font Glare`}
                          value={Math.round(activeMercuryFontParams.glare * 100)}
                          min={0}
                          max={100}
                          step={2}
                          size="xs"
                          showScale={false}
                          formatValue={(v) => `${(v / 100).toFixed(2)}`}
                          onChange={(v) => updateMercuryFontParams({ glare: v / 100 })}
                        />
                        <FluxVolumeSlider
                          label={`T${tier} · Font Warp`}
                          value={Math.round(activeMercuryFontParams.warp * 100)}
                          min={0}
                          max={200}
                          step={5}
                          size="xs"
                          showScale={false}
                          formatValue={(v) => `${(v / 100).toFixed(2)}`}
                          onChange={(v) => updateMercuryFontParams({ warp: v / 100 })}
                        />
                        <FluxVolumeSlider
                          label={`T${tier} · Font Warp Scale`}
                          value={Math.round(activeMercuryFontParams.warpScale * 100)}
                          min={20}
                          max={400}
                          step={10}
                          size="xs"
                          showScale={false}
                          formatValue={(v) => `${(v / 100).toFixed(1)}`}
                          onChange={(v) => updateMercuryFontParams({ warpScale: v / 100 })}
                        />
                        <FluxVolumeSlider
                          label={`T${tier} · Font Bevel (3D Emboss)`}
                          value={Math.round(activeMercuryFontParams.bevel * 10) / 10}
                          min={0}
                          max={16}
                          step={0.5}
                          size="xs"
                          showScale={false}
                          formatValue={(v) => `${v.toFixed(1)}px`}
                          onChange={(v) => updateMercuryFontParams({ bevel: v })}
                        />
                        <FluxVolumeSlider
                          label={`T${tier} · Font Antialiasing`}
                          value={Math.round(activeMercuryFontParams.antialiasing * 100)}
                          min={50}
                          max={400}
                          step={10}
                          size="xs"
                          showScale={false}
                          formatValue={(v) => `${(v / 100).toFixed(2)}×`}
                          onChange={(v) => updateMercuryFontParams({ antialiasing: v / 100 })}
                        />
                        <FluxVolumeSlider
                          label={`T${tier} · Font Drift Speed`}
                          value={Math.round(activeMercuryFontParams.speed * 100)}
                          min={0}
                          max={300}
                          step={5}
                          size="xs"
                          showScale={false}
                          formatValue={(v) => (v === 0 ? 'Paused' : `${(v / 100).toFixed(2)}×`)}
                          onChange={(v) => updateMercuryFontParams({ speed: v / 100 })}
                        />
                        <FluxVolumeSlider
                          label={`T${tier} · Font Shadow Depth`}
                          value={Math.round(activeMercuryFontParams.shadowDepth * 100)}
                          min={0}
                          max={200}
                          step={5}
                          size="xs"
                          showScale={false}
                          formatValue={(v) => `${(v / 100).toFixed(2)}`}
                          onChange={(v) => updateMercuryFontParams({ shadowDepth: v / 100 })}
                        />

                        {/* Independent Kanji Font Tint Picker */}
                        <div className="pt-2 border-t border-white/[0.08] space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#9aa5ba]">
                              T{tier} · Font Metal Tint
                            </span>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="color"
                                value={activeMercuryFontParams.tintHex}
                                onChange={(e) =>
                                  updateMercuryFontParams({
                                    tintHex: e.target.value,
                                    tintStrength: Math.max(0.65, activeMercuryFontParams.tintStrength),
                                  })
                                }
                                aria-label="Kanji font metal tint"
                                className="w-6 h-5 rounded border border-white/20 bg-transparent cursor-pointer"
                              />
                              <span className="text-[10px] font-mono text-[#cbd5e1]">
                                {activeMercuryFontParams.tintHex}
                              </span>
                            </div>
                          </div>
                          <FluxVolumeSlider
                            label={`T${tier} · Font Tint Strength`}
                            value={Math.round(activeMercuryFontParams.tintStrength * 100)}
                            min={0}
                            max={100}
                            step={5}
                            size="xs"
                            showScale={false}
                            formatValue={(v) => (v === 0 ? 'Pure Silver' : `${v}%`)}
                            onChange={(v) => updateMercuryFontParams({ tintStrength: v / 100 })}
                          />
                          <FluxVolumeSlider
                            label={`T${tier} · Font Aura Blend`}
                            value={Math.round((activeMercuryFontParams.auraBlend ?? 0.75) * 100)}
                            min={0}
                            max={100}
                            step={5}
                            size="xs"
                            showScale={false}
                            formatValue={(v) => (v === 0 ? 'Pure Metal' : `${v}%`)}
                            onChange={(v) => updateMercuryFontParams({ auraBlend: v / 100 })}
                          />
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* 1-Click Transfer from Bevel -> Kanji Font for this exact tier */}
                        <button
                          type="button"
                          data-testid="mercury-transfer-bevel-to-font-btn"
                          onClick={handleTransferBevelToFont}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border border-sky-400/40 bg-sky-500/12 hover:bg-sky-500/22 text-[11px] font-mono text-sky-100 cursor-pointer transition-colors"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy T{tier} Bevel → T{tier} Kanji Font</span>
                        </button>

                        {/* 1-Click Reflective Material Presets */}
                        <div>
                          <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#7c869b] mb-1.5">
                            Material Preset
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {MERCURY_MATERIAL_PRESETS.map((preset) => (
                              <button
                                key={preset.id}
                                type="button"
                                data-testid={`mercury-preset-${preset.id}`}
                                onClick={() => {
                                  playSound('uiClick');
                                  updateActiveTier({
                                    hex: preset.hex,
                                    colorTintStrength: preset.hex === '#ffffff' ? 0 : 0.65,
                                    mercury: { ...preset.params },
                                  });
                                }}
                                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-white/[0.12] bg-[#040406] hover:bg-white/[0.1] hover:border-white/30 text-[10px] font-mono text-[#e2e8f0] cursor-pointer transition-colors"
                              >
                                <span
                                  className="w-2 h-2 rounded-full border border-white/25"
                                  style={{ backgroundColor: preset.hex }}
                                />
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <FluxVolumeSlider
                          label={`T${tier} · Plate Intensity`}
                      value={Math.round(activeTierDraft.intensity * 100)}
                      min={0}
                      max={300}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateActiveTier({ intensity: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Metalness`}
                      value={Math.round(activeMercuryParams.metalness * 100)}
                      min={0}
                      max={100}
                      step={2}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${(v / 100).toFixed(2)}`}
                      onChange={(v) => updateMercuryParams({ metalness: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Roughness`}
                      value={Math.round(activeMercuryParams.roughness * 100)}
                      min={0}
                      max={100}
                      step={2}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${(v / 100).toFixed(2)}`}
                      onChange={(v) => updateMercuryParams({ roughness: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Blur`}
                      value={Math.round(activeMercuryParams.blurStrength)}
                      min={0}
                      max={40}
                      step={1}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}px`}
                      onChange={(v) => updateMercuryParams({ blurStrength: v })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Grayscale`}
                      value={Math.round(activeMercuryParams.grayscale * 100)}
                      min={0}
                      max={100}
                      step={2}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${(v / 100).toFixed(2)}`}
                      onChange={(v) => updateMercuryParams({ grayscale: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Shine`}
                      value={Math.round(activeMercuryParams.shine * 100)}
                      min={0}
                      max={300}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${(v / 100).toFixed(2)}`}
                      onChange={(v) => updateMercuryParams({ shine: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Glare`}
                      value={Math.round(activeMercuryParams.glare * 100)}
                      min={0}
                      max={100}
                      step={2}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${(v / 100).toFixed(2)}`}
                      onChange={(v) => updateMercuryParams({ glare: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Warp`}
                      value={Math.round(activeMercuryParams.warp * 100)}
                      min={0}
                      max={200}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${(v / 100).toFixed(2)}`}
                      onChange={(v) => updateMercuryParams({ warp: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Warp Scale`}
                      value={Math.round(activeMercuryParams.warpScale * 100)}
                      min={20}
                      max={400}
                      step={10}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${(v / 100).toFixed(1)}`}
                      onChange={(v) => updateMercuryParams({ warpScale: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Bevel`}
                      value={Math.round(activeMercuryParams.bevel * 10) / 10}
                      min={0}
                      max={16}
                      step={0.5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v.toFixed(1)}px`}
                      onChange={(v) => updateMercuryParams({ bevel: v })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Radius`}
                      value={Math.round(activeMercuryParams.radiusPx)}
                      min={0}
                      max={48}
                      step={1}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}px`}
                      onChange={(v) => updateMercuryParams({ radiusPx: v })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Antialiasing`}
                      value={Math.round(activeMercuryParams.antialiasing * 100)}
                      min={50}
                      max={400}
                      step={10}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${(v / 100).toFixed(2)}×`}
                      onChange={(v) => updateMercuryParams({ antialiasing: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Ambient Drift Speed`}
                      value={Math.round(activeTierDraft.speed * 100)}
                      min={0}
                      max={300}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => (v === 0 ? 'Paused' : `${(v / 100).toFixed(2)}×`)}
                      onChange={(v) => updateActiveTier({ speed: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Add VGPU Flare Rim`}
                      value={Math.round(activeTierDraft.rimIntensity * 100)}
                      min={0}
                      max={300}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => (v === 0 ? 'Off' : `${v}%`)}
                      onChange={(v) => updateActiveTier({ rimIntensity: v / 100 })}
                    />
                      </>
                    )}

                    {/* Shared Global Tilt Mirror (syncs with Global Mixer!) */}
                    <div className="pt-2 border-t border-white/[0.08] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-sky-300">
                          Global Tilt (All Auras)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            playSound('uiClick');
                            updateMixer({ tilt3D: !draftConfig.globalTuning.tilt3D });
                          }}
                          className={`px-2 py-0.5 rounded border text-[10px] font-mono cursor-pointer ${
                            draftConfig.globalTuning.tilt3D
                              ? 'bg-sky-500/20 border-sky-400/50 text-sky-100'
                              : 'bg-[#040406] border-white/[0.12] text-[#8994a9]'
                          }`}
                        >
                          Tilt: {draftConfig.globalTuning.tilt3D ? 'ON' : 'OFF'}
                        </button>
                      </div>
                      <FluxVolumeSlider
                        label="Tilt Strength"
                        value={Math.round(draftConfig.tiltStrengthDeg * 2) / 2}
                        min={0}
                        max={25}
                        step={0.5}
                        size="xs"
                        showScale={false}
                        formatValue={(v) => (v === 0 ? 'Flat (0°)' : `${v.toFixed(1)}°`)}
                        onChange={(v) =>
                          setDraftConfig((prev) => ({
                            ...prev,
                            tiltStrengthDeg: Math.max(0, Math.min(25, v)),
                          }))
                        }
                      />
                    </div>
                  </div>
                ) : isSakura && activeSakuraStyleMode === 'cosmic_nebula' ? (
                  <div className="space-y-3" data-testid="sakura-nebula-sliders">
                    {/* 1-Click Sakura Cosmic Nebula Presets */}
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#7c869b] mb-1.5">
                        Cosmic Nebula Preset (T{tier})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {SAKURA_NEBULA_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            data-testid={`sakura-nebula-preset-${preset.id}`}
                            onClick={() => {
                              playSound('uiClick');
                              updateSakuraParams({ ...preset.params, styleMode: 'cosmic_nebula' });
                            }}
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-white/[0.12] bg-[#040406] hover:bg-white/[0.1] hover:border-pink-300/45 text-[10px] font-mono text-[#e2e8f0] cursor-pointer transition-colors"
                          >
                            <span
                              className="w-2 h-2 rounded-full border border-white/25"
                              style={{ backgroundColor: preset.swatch }}
                            />
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <FluxVolumeSlider
                      label={`T${tier} · Nebula Intensity`}
                      value={Math.round(activeTierDraft.intensity * 100)}
                      min={0}
                      max={240}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateActiveTier({ intensity: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Nebula Depth & Dust Lanes`}
                      value={Math.round(activeSakuraParams.nebulaDepth * 100)}
                      min={20}
                      max={160}
                      step={4}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateSakuraParams({ nebulaDepth: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Rose Celestial Mist`}
                      value={Math.round(activeSakuraParams.mistDensity * 100)}
                      min={10}
                      max={150}
                      step={4}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateSakuraParams({ mistDensity: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Luminous Petals`}
                      value={Math.round(activeSakuraParams.petalDensity * 100)}
                      min={0}
                      max={160}
                      step={4}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateSakuraParams({ petalDensity: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Flowing Silk & Comet Trails`}
                      value={Math.round(activeSakuraParams.trailLength * 100)}
                      min={0}
                      max={180}
                      step={4}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateSakuraParams({ trailLength: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Blossom Nebula Heart`}
                      value={Math.round(activeSakuraParams.blossomBloom * 100)}
                      min={0}
                      max={160}
                      step={4}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateSakuraParams({ blossomBloom: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Starlight Nursery Dust`}
                      value={Math.round(activeSakuraParams.starlightDust * 100)}
                      min={0}
                      max={160}
                      step={4}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateSakuraParams({ starlightDust: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Center Kanji Clarity`}
                      value={Math.round(activeTierDraft.centerClear * 100)}
                      min={0}
                      max={100}
                      step={2}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateActiveTier({ centerClear: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Cosmic Drift Speed`}
                      value={Math.round(activeTierDraft.speed * 100)}
                      min={0}
                      max={300}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => (v === 0 ? 'Paused' : `${(v / 100).toFixed(2)}×`)}
                      onChange={(v) => updateActiveTier({ speed: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Add VGPU Flare Rim`}
                      value={Math.round(activeTierDraft.rimIntensity * 100)}
                      min={0}
                      max={300}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => (v === 0 ? 'Off' : `${v}%`)}
                      onChange={(v) => updateActiveTier({ rimIntensity: v / 100 })}
                    />

                    {/* Shared Global Tilt Mirror for testing Sakura Depth Parallax live */}
                    <div className="pt-2 border-t border-white/[0.08] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-pink-300">
                          Global Tilt (All Auras)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            playSound('uiClick');
                            updateMixer({ tilt3D: !draftConfig.globalTuning.tilt3D });
                          }}
                          className={`px-2 py-0.5 rounded border text-[10px] font-mono cursor-pointer ${
                            draftConfig.globalTuning.tilt3D
                              ? 'bg-pink-500/20 border-pink-400/50 text-pink-100'
                              : 'bg-[#040406] border-white/[0.12] text-[#8994a9]'
                          }`}
                        >
                          Tilt: {draftConfig.globalTuning.tilt3D ? 'ON' : 'OFF'}
                        </button>
                      </div>
                      <FluxVolumeSlider
                        label="Tilt Strength"
                        value={Math.round(draftConfig.tiltStrengthDeg * 2) / 2}
                        min={0}
                        max={25}
                        step={0.5}
                        size="xs"
                        showScale={false}
                        formatValue={(v) => (v === 0 ? 'Flat (0°)' : `${v.toFixed(1)}°`)}
                        onChange={(v) =>
                          setDraftConfig((prev) => ({
                            ...prev,
                            tiltStrengthDeg: Math.max(0, Math.min(25, v)),
                          }))
                        }
                      />
                    </div>
                  </div>
                ) : isAurora && activeAuroraStyleMode === 'borealis' ? (
                  <div className="space-y-3" data-testid="aurora-borealis-sliders">
                    {/* 1-Click Aurora Borealis Presets */}
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#7c869b] mb-1.5">
                        Borealis Preset (T{tier})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {AURORA_BOREALIS_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            data-testid={`aurora-borealis-preset-${preset.id}`}
                            onClick={() => {
                              playSound('uiClick');
                              updateAuroraParams({ ...preset.params, styleMode: 'borealis' });
                            }}
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-white/[0.12] bg-[#040406] hover:bg-white/[0.1] hover:border-emerald-300/45 text-[10px] font-mono text-[#e2e8f0] cursor-pointer transition-colors"
                          >
                            <span
                              className="w-2 h-2 rounded-full border border-white/25"
                              style={{ backgroundColor: preset.swatch }}
                            />
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <FluxVolumeSlider
                      label={`T${tier} · Borealis Intensity`}
                      value={Math.round(activeTierDraft.intensity * 100)}
                      min={0}
                      max={240}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateActiveTier({ intensity: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Curtain Depth & Layering`}
                      value={Math.round(activeAuroraParams.curtainDepth * 100)}
                      min={20}
                      max={160}
                      step={4}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateAuroraParams({ curtainDepth: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Vertical Ray Striations`}
                      value={Math.round(activeAuroraParams.rayFineStructure * 100)}
                      min={10}
                      max={160}
                      step={4}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateAuroraParams({ rayFineStructure: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Flowing Silk Ribbons`}
                      value={Math.round(activeAuroraParams.ribbonFlow * 100)}
                      min={0}
                      max={160}
                      step={4}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateAuroraParams({ ribbonFlow: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Spectral Shift (Emerald→Violet)`}
                      value={Math.round(activeAuroraParams.spectralShift * 100)}
                      min={0}
                      max={150}
                      step={4}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateAuroraParams({ spectralShift: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Ionization Rim & Zenith Bloom`}
                      value={Math.round(activeAuroraParams.zenithBloom * 100)}
                      min={0}
                      max={160}
                      step={4}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateAuroraParams({ zenithBloom: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Polar Night Starfield`}
                      value={Math.round(activeAuroraParams.polarStars * 100)}
                      min={0}
                      max={160}
                      step={4}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateAuroraParams({ polarStars: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Center Kanji Clarity`}
                      value={Math.round(activeTierDraft.centerClear * 100)}
                      min={0}
                      max={100}
                      step={2}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateActiveTier({ centerClear: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Fluid Drift Speed`}
                      value={Math.round(activeTierDraft.speed * 100)}
                      min={0}
                      max={300}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => (v === 0 ? 'Paused' : `${(v / 100).toFixed(2)}×`)}
                      onChange={(v) => updateActiveTier({ speed: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Add VGPU Flare Rim`}
                      value={Math.round(activeTierDraft.rimIntensity * 100)}
                      min={0}
                      max={300}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => (v === 0 ? 'Off' : `${v}%`)}
                      onChange={(v) => updateActiveTier({ rimIntensity: v / 100 })}
                    />

                    {/* Shared Global Tilt Mirror for testing Aurora Curtain Parallax live */}
                    <div className="pt-2 border-t border-white/[0.08] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-emerald-300">
                          Global Tilt (All Auras)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            playSound('uiClick');
                            updateMixer({ tilt3D: !draftConfig.globalTuning.tilt3D });
                          }}
                          className={`px-2 py-0.5 rounded border text-[10px] font-mono cursor-pointer ${
                            draftConfig.globalTuning.tilt3D
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                              : 'bg-[#040406] border-white/[0.12] text-[#8994a9]'
                          }`}
                        >
                          Tilt: {draftConfig.globalTuning.tilt3D ? 'ON' : 'OFF'}
                        </button>
                      </div>
                      <FluxVolumeSlider
                        label="Tilt Strength"
                        value={Math.round(draftConfig.tiltStrengthDeg * 2) / 2}
                        min={0}
                        max={25}
                        step={0.5}
                        size="xs"
                        showScale={false}
                        formatValue={(v) => (v === 0 ? 'Flat (0°)' : `${v.toFixed(1)}°`)}
                        onChange={(v) =>
                          setDraftConfig((prev) => ({
                            ...prev,
                            tiltStrengthDeg: Math.max(0, Math.min(25, v)),
                          }))
                        }
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    <FluxVolumeSlider
                      label={isSolaris ? `T${tier} · Rim Intensity` : `T${tier} · Aura FX Intensity`}
                      value={Math.round(activeTierDraft.intensity * 100)}
                      min={0}
                      max={300}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateActiveTier({ intensity: v / 100 })}
                    />

                    {!isSolaris && (
                      <FluxVolumeSlider
                        label={`T${tier} · Add VGPU Flare Rim`}
                        value={Math.round(activeTierDraft.rimIntensity * 100)}
                        min={0}
                        max={300}
                        step={5}
                        size="xs"
                        showScale={false}
                        formatValue={(v) => (v === 0 ? 'Off' : `${v}%`)}
                        onChange={(v) => updateActiveTier({ rimIntensity: v / 100 })}
                      />
                    )}

                    <FluxVolumeSlider
                      label={`T${tier} · Spread / Reach`}
                      value={Math.round(activeTierDraft.spread * 100)}
                      min={0}
                      max={200}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateActiveTier({ spread: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Speed`}
                      value={Math.round(activeTierDraft.speed * 100)}
                      min={0}
                      max={300}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => (v === 0 ? 'Paused' : `${(v / 100).toFixed(2)}×`)}
                      onChange={(v) => updateActiveTier({ speed: v / 100 })}
                    />
                    <FluxVolumeSlider
                      label={`T${tier} · Center Clear`}
                      value={Math.round(activeTierDraft.centerClear * 100)}
                      min={0}
                      max={100}
                      step={5}
                      size="xs"
                      showScale={false}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => updateActiveTier({ centerClear: v / 100 })}
                    />
                  </>
                )}

                {/* Per-Tier Saver Actions */}
                <div className="pt-2 border-t border-white/[0.08] space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="studio-save-tier-btn"
                      onClick={handleSaveTier}
                      className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/55 text-xs font-semibold text-emerald-100 cursor-pointer transition-colors"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>
                        Save {activeDef.name} T{tier}
                      </span>
                    </button>
                    <button
                      type="button"
                      data-testid="studio-save-aura-all-btn"
                      onClick={handleSaveSelectedAuraAllTiers}
                      title={`Apply T${tier} sliders & effects to all tiers T1–T5 and save globally`}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-sky-500/18 hover:bg-sky-500/28 border border-sky-400/45 text-xs font-medium text-sky-100 cursor-pointer transition-colors"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save T1–T5</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      data-testid="studio-save-drafts-per-tier-btn"
                      onClick={handleSaveDistinctDraftsAllTiers}
                      title="Save each tier's separate draft without overwriting other tiers"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.09] text-[10px] font-mono text-[#cbd5e1] cursor-pointer"
                    >
                      <Save className="w-3 h-3" />
                      <span>Save Per-Tier Drafts</span>
                    </button>
                    {isMercury && (
                      <>
                        <button
                          type="button"
                          data-testid="mercury-copy-bevel-all-btn"
                          onClick={handleCopyMercuryBevelToAll}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.09] text-[10px] font-mono text-sky-200 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Bevel → T1–T5</span>
                        </button>
                        <button
                          type="button"
                          data-testid="mercury-copy-font-all-btn"
                          onClick={handleCopyMercuryFontToAll}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.09] text-[10px] font-mono text-amber-200 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Font → T1–T5</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      data-testid="studio-reset-tier-btn"
                      onClick={handleResetTier}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.09] text-[10px] font-mono text-[#9aa5ba] hover:text-white cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset T{tier}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="studio-reset-aura-btn"
                      onClick={handleResetSelectedAura}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.09] text-[10px] font-mono text-[#9aa5ba] hover:text-white cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset {activeDef.name}</span>
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className={`rounded-[12px] border p-4 space-y-3 ${panelCls}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8994a9] flex items-center gap-1.5">
                  <Sliders className="w-3 h-3 text-sky-300" /> Global Mixer (All Cards &amp; Profiles)
                </span>
                <span
                  className={`text-[10px] font-mono ${
                    isMixerDirty ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  {isMixerDirty ? 'Unsaved changes' : 'Saved globally'}
                </span>
              </div>

              <div className="space-y-2.5">
                <div className="p-2.5 rounded-lg bg-sky-500/8 border border-sky-400/25">
                  <FluxVolumeSlider
                    label="Global Tilt Strength (All Auras)"
                    data-testid="global-tilt-strength-slider"
                    value={Math.round(draftConfig.tiltStrengthDeg * 2) / 2}
                    min={0}
                    max={25}
                    step={0.5}
                    size="xs"
                    showScale={false}
                    formatValue={(v) => (v === 0 ? 'Flat (0°)' : `${v.toFixed(1)}°`)}
                    onChange={(v) =>
                      setDraftConfig((prev) => ({
                        ...prev,
                        tiltStrengthDeg: Math.max(0, Math.min(25, v)),
                      }))
                    }
                  />
                </div>

                {MIXER_SLIDERS.map((s) => (
                  <FluxVolumeSlider
                    key={s.key}
                    label={s.label}
                    value={Math.round(draftConfig.globalTuning[s.key] * 100)}
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    size="xs"
                    showScale={false}
                    formatValue={s.format}
                    onChange={(v) => updateMixer({ [s.key]: v / 100 })}
                  />
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/[0.08]">
                {(
                  [
                    { key: 'tilt3D', label: '3D Hover Tilt' },
                    { key: 'minimalCard', label: 'Minimal Card' },
                    { key: 'soundEnabled', label: 'Sound FX' },
                  ] as const
                ).map((tg) => {
                  const on = draftConfig.globalTuning[tg.key];
                  return (
                    <button
                      key={tg.key}
                      type="button"
                      onClick={() => {
                        playSound('uiClick');
                        updateMixer({ [tg.key]: !on });
                      }}
                      className={`px-2.5 py-1 rounded-md border text-[10px] font-mono cursor-pointer ${
                        on
                          ? 'bg-sky-500/18 border-sky-400/50 text-sky-100'
                          : 'bg-[#040406] border-white/[0.12] text-[#8994a9]'
                      }`}
                    >
                      {tg.label}: {on ? 'ON' : 'OFF'}
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-white/[0.08] space-y-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="studio-save-mixer-btn"
                    onClick={handleSaveMixer}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/55 text-xs font-semibold text-emerald-100 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Global Mixer</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetMixer}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-md border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.09] text-xs text-[#9aa5ba] hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Mixer</span>
                  </button>
                </div>
                <button
                  type="button"
                  data-testid="studio-reset-everything-btn"
                  onClick={handleResetEverything}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-[11px] font-mono text-rose-200 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset ALL 14 Auras &amp; Global Mixer</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
        </>
      )}
    </div>
  );
};
