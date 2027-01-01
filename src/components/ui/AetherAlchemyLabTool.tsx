import React, { useMemo, useState } from 'react';
import { RotateCcw, Save, Sparkles } from 'lucide-react';
import {
  createTierMap,
  type EssenceTierMap,
} from '../../engine/auraEssencePrototype';
import {
  AETHER_ALCHEMY_PRESETS,
  type AetherShaderParams,
  type AuraTierKey,
  createDefaultAetherShaderParams,
  type GlobalAuraConfig,
  saveSingleAuraTier,
} from '../../engine/globalAuraConfigStore';
import { AuraEvolutionCard } from './AuraEvolutionCard';
import { FluxVolumeSlider } from './FluxVolumeSlider';

export interface AetherAlchemyLabToolProps {
  draftConfig: GlobalAuraConfig;
  onUpdateDraftAether: (tier: AuraTierKey, patch: Partial<AetherShaderParams>) => void;
  onSavedNotice: (msg: string) => void;
}

const LAB_KANJI = ['空', '父', '炎', '日', '星', '極'] as const;

const LAB_STACKS: ReadonlyArray<{ id: string; label: string; tiers: Partial<EssenceTierMap> }> = [
  { id: 'solo', label: 'Solo Aether Lab', tiers: {} },
  { id: 'sakura', label: '+ Sakura', tiers: { sakura: 4 } },
  { id: 'aurora', label: '+ Aurora', tiers: { aurora: 4 } },
  { id: 'starlight', label: '+ Starlight', tiers: { starlight: 4 } },
  { id: 'quasar', label: '+ Quasar', tiers: { quasar: 4 } },
  { id: 'multi', label: '+ Multi-Stack', tiers: { quasar: 4, sakura: 4, starlight: 3 } },
];

export const AetherAlchemyLabTool: React.FC<AetherAlchemyLabToolProps> = ({
  draftConfig,
  onUpdateDraftAether,
  onSavedNotice,
}) => {
  const [labMode, setLabMode] = useState<'alchemy' | 'liquid_glass'>('alchemy');
  const [tier, setTier] = useState<AuraTierKey>(5);
  const [kanji, setKanji] = useState<string>('空');
  const [extraTiers, setExtraTiers] = useState<EssenceTierMap>(() => createTierMap({}));

  const activeTierCfg = draftConfig.auras.kotodama.tiers[tier];
  const params: AetherShaderParams = useMemo(
    () => activeTierCfg.aether ?? createDefaultAetherShaderParams(tier),
    [activeTierCfg.aether, tier]
  );

  const previewTiers: EssenceTierMap = useMemo(
    () => ({
      ...extraTiers,
      kotodama: tier,
    }),
    [extraTiers, tier]
  );

  const handleSave = () => {
    saveSingleAuraTier('kotodama', tier, {
      ...activeTierCfg,
      aether: { ...params, styleMode: 'classic' },
    });
    onSavedNotice(`Saved Aether Lab T${tier} shader parameters`);
  };

  const handleReset = () => {
    const def = createDefaultAetherShaderParams(tier);
    onUpdateDraftAether(tier, { ...def, styleMode: 'classic' });
    onSavedNotice(`Reset Aether Lab T${tier} parameters`);
  };

  return (
    <div
      className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-4 items-start"
      data-testid="aether-lab-tool"
    >
      {/* Left: Standalone Interactive Shader Stage */}
      <div className="rounded-[12px] border border-white/[0.08] bg-[#0b0c10] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span className="text-xs font-mono uppercase tracking-[0.14em] text-white font-semibold">
                Aether Shader Lab · Standalone Tool
              </span>
            </div>
            <p className="text-[11px] text-[#8994a9] mt-0.5">
              Experimental Thermochromic Alchemy Seal, Oil-Slick Liquid-Chrome Kanji &amp; LiquidGlass Prism — kept separate from Classic Aether in the main Aura Creator.
            </p>
          </div>
          <div className="inline-flex items-center rounded-md border border-white/[0.12] bg-black/70 p-0.5">
            <button
              type="button"
              data-testid="aether-lab-mode-alchemy"
              onClick={() => setLabMode('alchemy')}
              className={`px-2.5 py-1 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                labMode === 'alchemy'
                  ? 'bg-amber-400/20 text-amber-200 border border-amber-300/45'
                  : 'text-[#8994a9] hover:text-white border border-transparent'
              }`}
            >
              Alchemy Chrome
            </button>
            <button
              type="button"
              data-testid="aether-lab-mode-liquid-glass"
              onClick={() => setLabMode('liquid_glass')}
              className={`px-2.5 py-1 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                labMode === 'liquid_glass'
                  ? 'bg-sky-400/20 text-sky-200 border border-sky-300/45'
                  : 'text-[#8994a9] hover:text-white border border-transparent'
              }`}
            >
              LiquidGlass Prism
            </button>
          </div>
        </div>

        {/* Kanji + Tier Selector Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {LAB_KANJI.map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setKanji(ch)}
                className={`w-7 h-7 rounded border text-xs font-serif cursor-pointer transition-colors ${
                  kanji === ch
                    ? 'bg-white text-black border-white font-bold'
                    : 'bg-[#040406] text-[#cbd5e1] border-white/[0.1] hover:border-white/30'
                }`}
              >
                {ch}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            {([1, 2, 3, 4, 5] as AuraTierKey[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setTier(k)}
                className={`px-2.5 py-1 rounded border text-[10px] font-mono cursor-pointer transition-colors ${
                  tier === k
                    ? 'bg-amber-400/20 border-amber-300/50 text-amber-100 font-semibold'
                    : 'bg-[#040406] border-white/[0.1] text-[#8994a9] hover:text-white'
                }`}
              >
                T{k}
              </button>
            ))}
          </div>
        </div>

        {/* Quick Stack Overlays */}
        <div className="flex flex-wrap items-center gap-1">
          {LAB_STACKS.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setExtraTiers(createTierMap(st.tiers))}
              className="px-2 py-0.5 rounded border border-white/[0.1] bg-white/[0.03] hover:bg-amber-400/15 hover:border-amber-300/40 text-[10px] font-mono text-[#cbd5e1] cursor-pointer transition-colors"
            >
              {st.label}
            </button>
          ))}
        </div>

        {/* Center Hero Preview */}
        <div className="flex flex-col items-center justify-center rounded-xl bg-black border border-white/[0.07] py-8 px-4 min-h-[430px]">
          <AuraEvolutionCard
            char={kanji}
            tiers={previewTiers}
            tuning={draftConfig.globalTuning}
            overrideGlobalAuraConfig={draftConfig}
            aetherModeOverride={labMode}
            bypassAetherPoolLimit
            detailLevel="inspect"
            width={286}
            height={358}
          />
          <p className="text-[10px] font-mono text-[#7c869b] mt-4">
            Click card to trigger thermal sweep · Hover to inspect bevel &amp; specular refraction
          </p>
        </div>
      </div>

      {/* Right: Aether Shader Controls */}
      <div className="rounded-[12px] border border-white/[0.08] bg-[#0b0c10] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8994a9]">
            {labMode === 'alchemy'
              ? `Alchemy Chrome · T${tier} Parameters`
              : `LiquidGlass Prism · T${tier} Parameters`}
          </span>
        </div>

        {labMode === 'alchemy' ? (
          <div className="space-y-3">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#7c869b] mb-1.5">
                Quick Presets
              </div>
              <div className="flex flex-wrap gap-1.5">
                {AETHER_ALCHEMY_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onUpdateDraftAether(tier, { ...preset.params, styleMode: 'classic' })}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-white/[0.12] bg-[#040406] hover:bg-white/[0.1] hover:border-amber-300/45 text-[10px] font-mono text-[#e2e8f0] cursor-pointer transition-colors"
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
              label={`T${tier} · Thermal Seal Scale`}
              value={Math.round((params.sealScale ?? 1.0) * 100)}
              min={50}
              max={150}
              step={2}
              size="xs"
              showScale={false}
              formatValue={(v) => `${v}%`}
              onChange={(v) => onUpdateDraftAether(tier, { sealScale: v / 100 })}
            />
            <FluxVolumeSlider
              label={`T${tier} · Thermal Conduction Range`}
              value={Math.round((params.thermalRange ?? 0.9) * 100)}
              min={20}
              max={135}
              step={3}
              size="xs"
              showScale={false}
              formatValue={(v) => `${v}%`}
              onChange={(v) => onUpdateDraftAether(tier, { thermalRange: v / 100 })}
            />
            <FluxVolumeSlider
              label={`T${tier} · Liquid-Chrome Saturation`}
              value={Math.round((params.chromeSaturation ?? 1.0) * 100)}
              min={15}
              max={150}
              step={3}
              size="xs"
              showScale={false}
              formatValue={(v) => `${v}%`}
              onChange={(v) => onUpdateDraftAether(tier, { chromeSaturation: v / 100 })}
            />
            <FluxVolumeSlider
              label={`T${tier} · EDT Kanji Bevel Depth`}
              value={Math.round((params.bevelDepth ?? 1.0) * 100)}
              min={30}
              max={180}
              step={4}
              size="xs"
              showScale={false}
              formatValue={(v) => `${v}%`}
              onChange={(v) => onUpdateDraftAether(tier, { bevelDepth: v / 100 })}
            />
            <FluxVolumeSlider
              label={`T${tier} · Traveling Rim Glint`}
              value={Math.round((params.rimGlint ?? 1.0) * 100)}
              min={0}
              max={180}
              step={4}
              size="xs"
              showScale={false}
              formatValue={(v) => `${v}%`}
              onChange={(v) => onUpdateDraftAether(tier, { rimGlint: v / 100 })}
            />
            <FluxVolumeSlider
              label={`T${tier} · Print Film Grain`}
              value={Math.round((params.filmGrain ?? 0.22) * 100)}
              min={0}
              max={100}
              step={2}
              size="xs"
              showScale={false}
              formatValue={(v) => `${v}%`}
              onChange={(v) => onUpdateDraftAether(tier, { filmGrain: v / 100 })}
            />
          </div>
        ) : (
          <div className="space-y-3">
            <FluxVolumeSlider
              label={`T${tier} · Crystal Facet Depth`}
              value={Math.round(params.facetDepth * 100)}
              min={10}
              max={100}
              step={2}
              size="xs"
              showScale={false}
              formatValue={(v) => `${v}%`}
              onChange={(v) => onUpdateDraftAether(tier, { facetDepth: v / 100 })}
            />
            <FluxVolumeSlider
              label={`T${tier} · Snell Refraction`}
              value={Math.round(params.refraction * 100)}
              min={0}
              max={100}
              step={2}
              size="xs"
              showScale={false}
              formatValue={(v) => `${v}%`}
              onChange={(v) => onUpdateDraftAether(tier, { refraction: v / 100 })}
            />
            <FluxVolumeSlider
              label={`T${tier} · Chromatic Dispersion`}
              value={Math.round(params.dispersion * 100)}
              min={0}
              max={150}
              step={3}
              size="xs"
              showScale={false}
              formatValue={(v) => `${v}%`}
              onChange={(v) => onUpdateDraftAether(tier, { dispersion: v / 100 })}
            />
            <FluxVolumeSlider
              label={`T${tier} · Crystal Clarity`}
              value={Math.round(params.crystalClarity * 100)}
              min={10}
              max={100}
              step={2}
              size="xs"
              showScale={false}
              formatValue={(v) => `${v}%`}
              onChange={(v) => onUpdateDraftAether(tier, { crystalClarity: v / 100 })}
            />
            <FluxVolumeSlider
              label={`T${tier} · Specular Edge Gleam`}
              value={Math.round(params.edgeGleam * 100)}
              min={0}
              max={200}
              step={4}
              size="xs"
              showScale={false}
              formatValue={(v) => `${v}%`}
              onChange={(v) => onUpdateDraftAether(tier, { edgeGleam: v / 100 })}
            />
            <FluxVolumeSlider
              label={`T${tier} · Z-Depth Parallax`}
              value={Math.round(params.parallax * 100)}
              min={0}
              max={200}
              step={4}
              size="xs"
              showScale={false}
              formatValue={(v) => `${v}%`}
              onChange={(v) => onUpdateDraftAether(tier, { parallax: v / 100 })}
            />
          </div>
        )}

        <div className="pt-3 border-t border-white/[0.08] flex items-center gap-2">
          <button
            type="button"
            onClick={handleSave}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-xs font-semibold text-emerald-100 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Lab T{tier}</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-md border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.09] text-xs text-[#9aa5ba] hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </div>
  );
};
