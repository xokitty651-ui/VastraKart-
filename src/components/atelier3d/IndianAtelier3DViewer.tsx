import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCw, Pause, Camera, ChevronDown, ChevronUp, Palette, Sun, Lamp, Moon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { GarmentSceneEngine, type CameraPreset, type StudioLightingMood } from './GarmentSceneEngine';
import { translateCategory, translateFabricTexture, translateShadeFamily, translateWeave, translateZari } from '../../i18n';
import {
  FABRIC_TEXTURES,
  GARMENT_CATEGORIES,
  INDIAN_SHADE_SWATCHES,
  SHADE_FAMILIES,
  type FabricTextureType,
  type FabricWeaveType,
  type Garment3DConfig,
  type ShadeFamily,
  type ZariTrimType,
} from '../../types';

interface IndianAtelier3DViewerProps {
  config: Garment3DConfig;
  onChangeConfig?: (next: Garment3DConfig) => void;
  compact?: boolean;
  className?: string;
  onCaptureSnapshot?: (pngDataUrl: string) => void;
  captureLabel?: string;
  cameraPreset?: CameraPreset;
  onCameraPresetChange?: (preset: CameraPreset) => void;
  lightingMood?: StudioLightingMood;
  onLightingMoodChange?: (mood: StudioLightingMood) => void;
}

const WEAVES: FabricWeaveType[] = ['banarasi', 'kanjeevaram', 'chanderi', 'khadi', 'velvet'];
const ZARI_OPTIONS: ZariTrimType[] = ['gold', 'silver', 'tonal'];

export function IndianAtelier3DViewer({
  config,
  onChangeConfig,
  compact = false,
  className = '',
  onCaptureSnapshot,
  captureLabel,
  cameraPreset: controlledPreset,
  onCameraPresetChange,
  lightingMood: controlledMood,
  onLightingMoodChange,
}: IndianAtelier3DViewerProps) {
  const { t } = useTranslation();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GarmentSceneEngine | null>(null);

  const [autoRotate, setAutoRotate] = useState(true);
  const [internalPreset, setInternalPreset] = useState<CameraPreset>('atelier');
  const [internalMood, setInternalMood] = useState<StudioLightingMood>('atelier');
  const [dockOpen, setDockOpen] = useState(!compact);
  const [shadeFamily, setShadeFamily] = useState<ShadeFamily>('All');
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const preset = controlledPreset ?? internalPreset;
  const lightingMood = controlledMood ?? internalMood;

  const visibleSwatches = useMemo(() => {
    if (shadeFamily === 'All') return INDIAN_SHADE_SWATCHES;
    return INDIAN_SHADE_SWATCHES.filter((sw) => sw.family === shadeFamily);
  }, [shadeFamily]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    try {
      const engine = new GarmentSceneEngine(el, config);
      engineRef.current = engine;
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch {
      setWebglUnavailable(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.updateConfig(config);
  }, [config]);

  useEffect(() => {
    if (controlledPreset) {
      engineRef.current?.setCameraPreset(controlledPreset);
    }
  }, [controlledPreset]);

  useEffect(() => {
    if (controlledMood) {
      engineRef.current?.setLightingMood(controlledMood);
    }
  }, [controlledMood]);

  const handlePreset = (p: CameraPreset) => {
    setInternalPreset(p);
    onCameraPresetChange?.(p);
    engineRef.current?.setCameraPreset(p);
  };

  const handleMood = (m: StudioLightingMood) => {
    setInternalMood(m);
    onLightingMoodChange?.(m);
    engineRef.current?.setLightingMood(m);
  };

  const handleToggleRotate = () => {
    const next = !autoRotate;
    setAutoRotate(next);
    engineRef.current?.setAutoRotate(next);
  };

  const handleCapture = () => {
    if (!engineRef.current || !onCaptureSnapshot) return;
    const dataUrl = engineRef.current.captureSnapshot();
    onCaptureSnapshot(dataUrl);
  };

  const resolvedCaptureLabel = captureLabel || t('studio.captureSnapshot');

  return (
    <div className={`relative w-full h-full bg-[var(--vk-beige)] overflow-hidden select-none ${className}`}>
      {webglUnavailable ? (
        <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-[var(--vk-ink)]">
          <p className="font-serif text-2xl text-[var(--vk-ink)]">{t('studio.webglUnavailable')}</p>
          <p className="text-xs text-[var(--vk-muted)] mt-2 max-w-sm leading-relaxed">
            {t('studio.webglUnavailableDesc')}
          </p>
        </div>
      ) : (
        <div ref={mountRef} className="w-full h-full min-h-[340px]" aria-label={t('studio.title')} />
      )}

      {!webglUnavailable && (
        <div className="absolute top-3.5 right-3.5 flex flex-wrap items-center gap-1.5 z-10">
          {(
            [
              { id: 'atelier', label: t('studio.cam34') },
              { id: 'front', label: t('studio.camFront') },
              { id: 'back', label: t('studio.camBack') },
              { id: 'detail', label: t('studio.camDetail') },
            ] as Array<{ id: CameraPreset; label: string }>
          ).map((cam) => (
            <button
              key={cam.id}
              type="button"
              onClick={() => handlePreset(cam.id)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                preset === cam.id
                  ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] border-[var(--vk-primary)]'
                  : 'bg-[var(--vk-surface)] text-[var(--vk-ink)] border-[var(--vk-border)] hover:border-[var(--vk-gold)]'
              }`}
            >
              {cam.label}
            </button>
          ))}
          <button
            type="button"
            onClick={handleToggleRotate}
            title={t('studio.spinToggle')}
            aria-label={t('studio.spinToggle')}
            className="px-2.5 py-1 text-[11px] font-medium rounded border bg-[var(--vk-surface)] text-[var(--vk-ink)] border-[var(--vk-border)] hover:border-[var(--vk-gold)] inline-flex items-center gap-1 cursor-pointer"
          >
            {autoRotate ? <Pause className="w-3 h-3" /> : <RotateCw className="w-3 h-3" />}
          </button>
          {onCaptureSnapshot && (
            <button
              type="button"
              onClick={handleCapture}
              className="px-3 py-1 text-[11px] font-medium rounded bg-[var(--vk-gold)] text-[#0E1015] hover:opacity-90 transition-opacity inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Camera className="w-3 h-3" />
              <span>{resolvedCaptureLabel}</span>
            </button>
          )}
        </div>
      )}

      <div className="absolute top-3.5 left-3.5 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded px-3 py-1.5 z-10 pointer-events-none shadow-sm">
        <p className="text-[10px] tracking-[0.14em] text-[var(--vk-gold)] font-semibold uppercase">
          {t('nav.studio3d')} · {translateFabricTexture(config.fabricTexture || 'silk', t)}
        </p>
        <p className="font-serif text-sm font-medium text-[var(--vk-ink)]">
          {translateCategory(config.category, t)} · {config.colorName}
        </p>
      </div>

      {onChangeConfig && (
        <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-col items-center pointer-events-none">
          <button
            type="button"
            onClick={() => setDockOpen((o) => !o)}
            className="pointer-events-auto mb-1.5 px-3 py-1 rounded bg-[var(--vk-surface)] border border-[var(--vk-border)] text-[11px] font-medium text-[var(--vk-ink)] hover:border-[var(--vk-gold)] inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shadow-sm"
          >
            {dockOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            <span>{dockOpen ? t('studio.hideControls') : t('studio.showControls')}</span>
          </button>

          {dockOpen && (
            <div className="pointer-events-auto w-full max-w-4xl bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-lg p-3.5 shadow-md space-y-2.5">
              {/* Row 1: Category selector + Studio Lighting Presets */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {GARMENT_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => onChangeConfig({ ...config, category: cat })}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                        config.category === cat
                          ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] border-[var(--vk-primary)]'
                          : 'bg-[var(--vk-bg)] text-[var(--vk-ink)] border-[var(--vk-border)] hover:border-[var(--vk-gold)]'
                      }`}
                    >
                      {translateCategory(cat, t)}
                    </button>
                  ))}
                </div>

                {!webglUnavailable && (
                  <div className="inline-flex items-center gap-1 rounded border border-[var(--vk-border)] bg-[var(--vk-bg)] p-0.5">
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
                        title={`${t('studio.lightingLabel')}: ${label}`}
                        onClick={() => handleMood(id)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          lightingMood === id
                            ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)]'
                            : 'text-[var(--vk-muted)] hover:text-[var(--vk-ink)]'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span className="hidden sm:inline">{label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Row 2: Colour Family Filter Tabs + Weave & Zari Selects */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--vk-border)]">
                <div className="flex flex-wrap items-center gap-1">
                  {SHADE_FAMILIES.map((fam) => (
                    <button
                      key={fam}
                      type="button"
                      onClick={() => setShadeFamily(fam)}
                      className={`px-2 py-0.5 text-[10px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                        shadeFamily === fam
                          ? 'bg-[var(--vk-gold)] text-[#0E1015]'
                          : 'bg-[var(--vk-bg)] text-[var(--vk-muted)] hover:text-[var(--vk-ink)]'
                      }`}
                    >
                      {translateShadeFamily(fam, t)}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={t('studio.filters.heading')}
                    value={config.fabricTexture || 'silk'}
                    onChange={(e) =>
                      onChangeConfig({ ...config, fabricTexture: e.target.value as FabricTextureType })
                    }
                    className="px-2.5 py-1 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded text-[11px] font-medium text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                  >
                    {FABRIC_TEXTURES.map((tex) => (
                      <option key={tex} value={tex}>
                        {translateFabricTexture(tex, t)}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label={t('studio.weaveLabel')}
                    value={config.fabricWeave}
                    onChange={(e) =>
                      onChangeConfig({ ...config, fabricWeave: e.target.value as FabricWeaveType })
                    }
                    className="px-2.5 py-1 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded text-[11px] font-medium text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                  >
                    {WEAVES.map((w) => (
                      <option key={w} value={w}>
                        {translateWeave(w, t)}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label={t('studio.zariLabel')}
                    value={config.zariTrim}
                    onChange={(e) =>
                      onChangeConfig({ ...config, zariTrim: e.target.value as ZariTrimType })
                    }
                    className="px-2.5 py-1 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded text-[11px] font-medium text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                  >
                    {ZARI_OPTIONS.map((z) => (
                      <option key={z} value={z}>
                        {translateZari(z, t)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 3: Real Fabric Swatches + Custom Dye Picker */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {visibleSwatches.map((sw) => (
                  <button
                    key={sw.name}
                    type="button"
                    title={`${sw.name} (${translateShadeFamily(sw.family, t)})`}
                    onClick={() =>
                      onChangeConfig({ ...config, primaryColor: sw.hex, colorName: sw.name })
                    }
                    style={{ backgroundColor: sw.hex }}
                    className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                      config.primaryColor.toLowerCase() === sw.hex.toLowerCase()
                        ? 'ring-2 ring-offset-1 ring-[var(--vk-gold)] scale-110 border-[var(--vk-surface)]'
                        : 'border-[var(--vk-border)] hover:scale-105'
                    }`}
                  />
                ))}
                <label
                  title={t('studio.customDyeLabel')}
                  className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--vk-border)] bg-[var(--vk-bg)] text-[10px] font-medium text-[var(--vk-ink)] cursor-pointer hover:border-[var(--vk-gold)]"
                >
                  <Palette className="w-3 h-3 text-[var(--vk-gold)]" />
                  <span>{t('studio.customDyeLabel')}</span>
                  <input
                    type="color"
                    aria-label={t('studio.customDyeLabel')}
                    value={config.primaryColor}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        primaryColor: e.target.value,
                        colorName: `Custom (${e.target.value.toUpperCase()})`,
                      })
                    }
                    className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
