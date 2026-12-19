import React from 'react';
import { Eye, Lamp, Layers, Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CameraPreset, StudioLightingMood } from './GarmentSceneEngine';
import { translateFabricTexture } from '../../i18n';
import { FABRIC_TEXTURES, type FabricTextureType } from '../../types';

interface StudioFiltersProps {
  value: FabricTextureType;
  primaryColor?: string;
  onChange: (next: FabricTextureType) => void;
  cameraPreset?: CameraPreset;
  onCameraPresetChange?: (preset: CameraPreset) => void;
  lightingMood?: StudioLightingMood;
  onLightingMoodChange?: (mood: StudioLightingMood) => void;
  compact?: boolean;
}

const TEXTURE_TECH_META: Record<
  FabricTextureType,
  {
    weaveTagKey: string;
    normalReliefKey: string;
    roughnessLabel: string;
    normalScaleLabel: string;
    sheenLabel: string;
  }
> = {
  silk: {
    weaveTagKey: 'studio.filters.silkWeaveTag',
    normalReliefKey: 'studio.filters.silkDesc',
    roughnessLabel: '0.72',
    normalScaleLabel: '0.94×',
    sheenLabel: '1.00',
  },
  cotton: {
    weaveTagKey: 'studio.filters.cottonWeaveTag',
    normalReliefKey: 'studio.filters.cottonDesc',
    roughnessLabel: '0.94',
    normalScaleLabel: '1.34×',
    sheenLabel: '0.50',
  },
  linen: {
    weaveTagKey: 'studio.filters.linenWeaveTag',
    normalReliefKey: 'studio.filters.linenDesc',
    roughnessLabel: '0.98',
    normalScaleLabel: '1.92×',
    sheenLabel: '0.32',
  },
  wool: {
    weaveTagKey: 'studio.filters.woolWeaveTag',
    normalReliefKey: 'studio.filters.woolDesc',
    roughnessLabel: '0.90',
    normalScaleLabel: '1.68×',
    sheenLabel: '0.96',
  },
};

function FiberWeaveSwatch({
  texture,
  tintHex,
}: {
  texture: FabricTextureType;
  tintHex: string;
}) {
  const patternId = `vk-weave-${texture}`;
  return (
    <span
      className="relative w-10 h-10 rounded-lg overflow-hidden border border-[var(--vk-border)] shrink-0 shadow-xs"
      style={{ backgroundColor: tintHex }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" className="w-full h-full">
        <defs>
          {texture === 'silk' && (
            <pattern id={patternId} width="8" height="8" patternUnits="userSpaceOnUse">
              <path d="M0 8 L8 0 M-2 2 L2 -2 M6 10 L10 6" stroke="rgba(255,255,255,0.42)" strokeWidth="1.2" />
              <path d="M0 4 L4 0 M4 8 L8 4" stroke="rgba(0,0,0,0.18)" strokeWidth="0.9" />
            </pattern>
          )}
          {texture === 'cotton' && (
            <pattern id={patternId} width="6" height="6" patternUnits="userSpaceOnUse">
              <rect x="0" y="0" width="3" height="3" fill="rgba(255,255,255,0.22)" />
              <rect x="3" y="3" width="3" height="3" fill="rgba(255,255,255,0.22)" />
              <rect x="3" y="0" width="3" height="3" fill="rgba(0,0,0,0.2)" />
              <rect x="0" y="3" width="3" height="3" fill="rgba(0,0,0,0.2)" />
            </pattern>
          )}
          {texture === 'linen' && (
            <pattern id={patternId} width="10" height="10" patternUnits="userSpaceOnUse">
              <path d="M0 2.5 H10 M0 7.5 H10" stroke="rgba(255,255,255,0.34)" strokeWidth="1.6" />
              <path d="M2.5 0 V10 M7.5 0 V10" stroke="rgba(0,0,0,0.28)" strokeWidth="1.4" />
              <rect x="1" y="6" width="5" height="2" fill="rgba(255,255,255,0.28)" />
            </pattern>
          )}
          {texture === 'wool' && (
            <pattern id={patternId} width="12" height="8" patternUnits="userSpaceOnUse">
              <path
                d="M0 4 L3 1 L6 4 L9 7 L12 4 M0 8 L3 5 L6 8 M6 0 L9 3 L12 0"
                fill="none"
                stroke="rgba(255,255,255,0.34)"
                strokeWidth="1.35"
              />
              <path
                d="M0 2 L3 -1 L6 2 L9 5 L12 2"
                fill="none"
                stroke="rgba(0,0,0,0.25)"
                strokeWidth="1.1"
              />
            </pattern>
          )}
        </defs>
        <rect width="32" height="32" fill={`url(#${patternId})`} />
      </svg>
    </span>
  );
}

export function StudioFilters({
  value,
  primaryColor = '#6D1B2D',
  onChange,
  cameraPreset,
  onCameraPresetChange,
  lightingMood,
  onLightingMoodChange,
  compact = false,
}: StudioFiltersProps) {
  const { t } = useTranslation();
  const activeMeta = TEXTURE_TECH_META[value];
  const isMacroActive = cameraPreset === 'detail';

  return (
    <section
      aria-label={t('studio.filters.heading')}
      className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] uppercase text-[var(--vk-gold)]">
            <Layers className="w-3.5 h-3.5 text-[var(--vk-gold)] shrink-0" />
            <span>{t('studio.filters.heading')}</span>
          </div>
          <p className="text-xs text-[var(--vk-muted)]">{t('studio.filters.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onLightingMoodChange && (
            <div
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--vk-border)] bg-[var(--vk-bg)] p-0.5"
              role="group"
              aria-label={t('studio.lightingLabel')}
            >
              {(
                [
                  { id: 'atelier', label: t('studio.moodAtelier'), Icon: Lamp },
                  { id: 'daylight', label: t('studio.moodDaylight'), Icon: Sun },
                  { id: 'evening', label: t('studio.moodEvening'), Icon: Moon },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onLightingMoodChange(id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    lightingMood === id
                      ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)]'
                      : 'text-[var(--vk-muted)] hover:text-[var(--vk-ink)]'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}

          {onCameraPresetChange && (
            <button
              type="button"
              onClick={() => onCameraPresetChange(isMacroActive ? 'atelier' : 'detail')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isMacroActive
                  ? 'bg-[var(--vk-gold)] text-[#0E1015] border-[var(--vk-gold)]'
                  : 'bg-[var(--vk-bg)] text-[var(--vk-ink)] border-[var(--vk-border)] hover:border-[var(--vk-gold)]'
              }`}
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isMacroActive
                  ? t('studio.filters.exitMacroBtn')
                  : t('studio.filters.inspectMacroBtn')}
              </span>
            </button>
          )}
        </div>
      </div>

      <div
        className={`grid gap-2.5 ${
          compact ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'
        }`}
        role="radiogroup"
        aria-label={t('studio.filters.heading')}
      >
        {FABRIC_TEXTURES.map((tex) => {
          const selected = value === tex;
          const meta = TEXTURE_TECH_META[tex];
          return (
            <button
              key={tex}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(tex)}
              className={`text-left p-3 rounded-xl border transition-all flex items-start gap-3 cursor-pointer ${
                selected
                  ? 'bg-[var(--vk-beige)] border-[var(--vk-gold)] ring-1 ring-[var(--vk-gold)] shadow-xs'
                  : 'bg-[var(--vk-bg)] border-[var(--vk-border)] hover:border-[var(--vk-gold)]/70'
              }`}
            >
              <FiberWeaveSwatch texture={tex} tintHex={primaryColor} />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-serif text-base font-medium text-[var(--vk-ink)] truncate">
                    {translateFabricTexture(tex, t)}
                  </span>
                  {selected && (
                    <span
                      className="w-2 h-2 rounded-full bg-[var(--vk-gold)] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <p className="text-[11px] font-medium text-[var(--vk-gold)] truncate">
                  {t(meta.weaveTagKey)}
                </p>
                {!compact && (
                  <p className="text-[11px] text-[var(--vk-muted)] line-clamp-2 leading-snug pt-0.5">
                    {t(meta.normalReliefKey)}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Live PBR Normal Map & Surface Telemetry Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--vk-border)] text-[11px] text-[var(--vk-muted)]">
        <span className="font-medium text-[var(--vk-ink)]">
          {translateFabricTexture(value, t)} · {t(activeMeta.weaveTagKey)}
        </span>
        <span className="font-mono tabular-nums">
          {t('studio.filters.normalReliefLabel')} {activeMeta.normalScaleLabel} ·{' '}
          {t('studio.filters.roughnessLabel')} {activeMeta.roughnessLabel} ·{' '}
          {t('studio.filters.sheenLabel')} {activeMeta.sheenLabel}
        </span>
      </div>
    </section>
  );
}
