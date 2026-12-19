import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Ruler, Sparkles, Camera, ShieldCheck, Palette, BookmarkPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { IndianAtelier3DViewer } from '../components/atelier3d/IndianAtelier3DViewer';
import { StudioFilters } from '../components/atelier3d/StudioFilters';
import type { CameraPreset, StudioLightingMood } from '../components/atelier3d/GarmentSceneEngine';
import { AIStylistPanel, type AIStylistRecommendation } from '../components/AIStylistPanel';
import { AIStitchingBriefAssistant } from '../components/AIStitchingBriefAssistant';
import { useAuth } from '../context/AuthContext';
import { translateCategory, translateFabricTexture, translateShadeFamily, translateWeave, translateZari } from '../i18n';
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
} from '../types';

const VALID_WEAVES: FabricWeaveType[] = ['banarasi', 'kanjeevaram', 'chanderi', 'khadi', 'velvet'];
const VALID_ZARI: ZariTrimType[] = ['gold', 'silver', 'tonal'];

export function Studio3DPage() {
  const { t } = useTranslation();
  const { user, apiFetch, pushToast } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [config, setConfig] = useState<Garment3DConfig>({
    category: 'Blouse',
    primaryColor: INDIAN_SHADE_SWATCHES[0].hex,
    colorName: INDIAN_SHADE_SWATCHES[0].name,
    fabricWeave: 'banarasi',
    fabricTexture: 'silk',
    zariTrim: 'gold',
    chestInches: 35,
    waistInches: 29,
    lengthFactor: 1.0,
  });

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('atelier');
  const [lightingMood, setLightingMood] = useState<StudioLightingMood>('atelier');
  const [hydratedNotice, setHydratedNotice] = useState(false);
  const [capturedUrl, setCapturedUrl] = useState<string>('');
  const [capturing, setCapturing] = useState(false);
  const [savingDesign, setSavingDesign] = useState(false);
  const [designTitle, setDesignTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [shadeFamily, setShadeFamily] = useState<ShadeFamily>('All');

  useEffect(() => {
    const catParam = searchParams.get('category');
    const weaveParam = searchParams.get('weave');
    const textureParam = searchParams.get('texture');
    const zariParam = searchParams.get('zari');
    const colorParam = searchParams.get('color');
    const colorNameParam = searchParams.get('colorName') || searchParams.get('shade');
    const chestParam = searchParams.get('chest');
    const waistParam = searchParams.get('waist');
    const notesParam = searchParams.get('notes');

    if (!catParam && !weaveParam && !textureParam && !zariParam && !colorParam && !colorNameParam) return;

    setConfig((prev) => {
      const next = { ...prev };
      if (catParam && (GARMENT_CATEGORIES as readonly string[]).includes(catParam)) {
        next.category = catParam as Garment3DConfig['category'];
      }
      if (weaveParam && VALID_WEAVES.includes(weaveParam as FabricWeaveType)) {
        next.fabricWeave = weaveParam as FabricWeaveType;
      }
      if (textureParam && (FABRIC_TEXTURES as readonly string[]).includes(textureParam)) {
        next.fabricTexture = textureParam as FabricTextureType;
      }
      if (zariParam && VALID_ZARI.includes(zariParam as ZariTrimType)) {
        next.zariTrim = zariParam as ZariTrimType;
      }
      if (colorParam && /^#[0-9a-fA-F]{6}$/.test(colorParam)) {
        next.primaryColor = colorParam;
      }
      if (colorNameParam) {
        next.colorName = colorNameParam;
      }
      if (chestParam && Number(chestParam) >= 28 && Number(chestParam) <= 50) {
        next.chestInches = Number(chestParam);
      }
      if (waistParam && Number(waistParam) >= 22 && Number(waistParam) <= 46) {
        next.waistInches = Number(waistParam);
      }
      return next;
    });
    if (notesParam) setNotes(notesParam);
    setHydratedNotice(true);
  }, [searchParams]);

  const filteredSwatches = useMemo(() => {
    if (shadeFamily === 'All') return INDIAN_SHADE_SWATCHES;
    return INDIAN_SHADE_SWATCHES.filter((sw) => sw.family === shadeFamily);
  }, [shadeFamily]);

  const handleApplyRecommendation = (rec: AIStylistRecommendation) => {
    setConfig((prev) => ({
      ...prev,
      category: rec.category,
      fabricWeave: rec.fabricWeave,
      zariTrim: rec.zariTrim,
      primaryColor: /^#[0-9a-fA-F]{6}$/.test(rec.shadeHex) ? rec.shadeHex : prev.primaryColor,
      colorName: rec.shadeName || prev.colorName,
    }));
    setDesignTitle(rec.title);
    if (rec.silhouetteNote || rec.tailoringTips) {
      setNotes([rec.silhouetteNote, rec.tailoringTips].filter(Boolean).join(' · '));
    }
    setHydratedNotice(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCommissionFrom3D = async (snapshotDataUrl?: string) => {
    const query = new URLSearchParams({
      category: config.category,
      shade: config.colorName,
      weave: config.fabricWeave,
      texture: config.fabricTexture || 'silk',
      zari: config.zariTrim,
      chest: String(config.chestInches),
      waist: String(config.waistInches),
    });
    if (notes.trim()) query.set('notes', notes.trim());

    if (snapshotDataUrl && user) {
      try {
        setCapturing(true);
        const token = localStorage.getItem('vastrakart_token');
        const res = await fetch('/api/uploads/snapshot', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ dataUrl: snapshotDataUrl }),
        });
        const data = await res.json();
        if (res.ok && data.url) {
          query.set('snapshot', data.url);
        }
      } catch {
        // continue with text specs
      } finally {
        setCapturing(false);
      }
    }

    const orderTarget = `/order?${query.toString()}`;
    if (!user) {
      pushToast(t('errors.authRequired'), t('studio.signInToSave'), 'info');
      navigate(`/auth?redirect=${encodeURIComponent(orderTarget)}`);
      return;
    }
    navigate(orderTarget);
  };

  const handleSaveDesign = async () => {
    if (!user) {
      pushToast(t('errors.authRequired'), t('studio.signInToSave'), 'info');
      navigate(`/auth?redirect=${encodeURIComponent('/studio-3d')}`);
      return;
    }
    setSavingDesign(true);
    try {
      let snapshotServerUrl = '';
      if (capturedUrl) {
        const up = await apiFetch<{ url: string }>('/api/uploads/snapshot', {
          method: 'POST',
          body: JSON.stringify({ dataUrl: capturedUrl }),
        });
        snapshotServerUrl = up.url || '';
      }

      const activeTexture = config.fabricTexture || 'silk';
      const finalTitle =
        designTitle.trim() || `${config.colorName} ${config.category} (${translateFabricTexture(activeTexture, t)})`;

      const baseSpecs = `${config.colorName} · ${translateFabricTexture(activeTexture, t)} · ${translateWeave(
        config.fabricWeave,
        t
      )} · ${translateZari(config.zariTrim, t)} · ${config.chestInches}" / ${config.waistInches}"`;

      await apiFetch('/api/saved-designs', {
        method: 'POST',
        body: JSON.stringify({
          title: finalTitle,
          category: config.category,
          config_json: config,
          reference_images: snapshotServerUrl ? [snapshotServerUrl] : [],
          notes: notes.trim() ? `${baseSpecs}\n${notes.trim()}` : baseSpecs,
          snapshot_url: snapshotServerUrl,
        }),
      });
      setDesignTitle('');
      pushToast(t('common.saved'), t('studio.savedSuccess'), 'success');
    } catch (err) {
      pushToast(t('errors.generic'), err instanceof Error ? err.message : t('errors.generic'), 'error');
    } finally {
      setSavingDesign(false);
    }
  };

  return (
    <div className="bg-[var(--vk-bg)] min-h-screen py-10 md:py-14 text-[var(--vk-ink)]">
      <div className="max-w-7xl mx-auto px-6 lg:px-10 space-y-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[var(--vk-border)]">
          <div className="space-y-2">
            <p className="text-xs font-medium tracking-[0.16em] text-[var(--vk-gold)] uppercase">
              {t('studio.eyebrow')}
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[var(--vk-ink)]">
              {t('studio.title')}
            </h1>
            <p className="text-sm text-[var(--vk-muted)] max-w-2xl leading-relaxed">
              {t('studio.subtitle')}
            </p>
          </div>
          <button
            type="button"
            disabled={capturing}
            onClick={() => handleCommissionFrom3D(capturedUrl || undefined)}
            className="inline-flex items-center gap-2 px-7 py-3.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-md hover:bg-[var(--vk-primary-hover)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>{t('studio.orderWithLook')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {hydratedNotice && (
          <div className="px-4 py-3 rounded-xl bg-[var(--vk-surface)] border border-[var(--vk-gold)]/50 text-xs text-[var(--vk-ink)] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--vk-gold)] shrink-0" />
            <span>{t('studio.hydratedBanner')}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* 3D Viewport + Fabric Texture Filters */}
          <div className="lg:col-span-8 space-y-4">
            <div className="h-[380px] sm:h-[480px] md:h-[600px] rounded-xl overflow-hidden border border-[var(--vk-border)] bg-[var(--vk-beige)]">
              <IndianAtelier3DViewer
                config={config}
                onChangeConfig={setConfig}
                cameraPreset={cameraPreset}
                onCameraPresetChange={setCameraPreset}
                lightingMood={lightingMood}
                onLightingMoodChange={setLightingMood}
                captureLabel={t('studio.captureSnapshot')}
                onCaptureSnapshot={(png) => {
                  setCapturedUrl(png);
                  pushToast(t('studio.snapshotReady'), t('studio.snapshotHelper'), 'success');
                }}
              />
            </div>

            <StudioFilters
              value={config.fabricTexture || 'silk'}
              primaryColor={config.primaryColor}
              onChange={(fabricTexture) => setConfig((c) => ({ ...c, fabricTexture }))}
              cameraPreset={cameraPreset}
              onCameraPresetChange={setCameraPreset}
              lightingMood={lightingMood}
              onLightingMoodChange={setLightingMood}
            />

            <p className="text-[11px] text-[var(--vk-muted)] text-center">{t('studio.viewerHint')}</p>
          </div>

          {/* Detailed Indian Atelier Spec Panel */}
          <div className="lg:col-span-4 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 sm:p-7 space-y-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[var(--vk-gold)]">
                <Sparkles className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                <span>{t('studio.eyebrow')}</span>
              </div>
              <h2 className="font-serif text-2xl font-medium text-[var(--vk-ink)]">
                {translateCategory(config.category, t)}
              </h2>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--vk-muted)] mb-2">
                  {t('studio.silhouetteLabel')}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {GARMENT_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, category: cat }))}
                      className={`px-3 py-2 text-left text-xs font-medium rounded border transition-colors cursor-pointer ${
                        config.category === cat
                          ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] border-[var(--vk-primary)]'
                          : 'bg-[var(--vk-bg)] text-[var(--vk-ink)] border-[var(--vk-border)] hover:border-[var(--vk-gold)]'
                      }`}
                    >
                      {translateCategory(cat, t)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label className="block text-xs font-medium text-[var(--vk-muted)]">
                    {t('studio.shadeFamilyLabel')} ({config.colorName})
                  </label>
                  <label className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--vk-gold)] cursor-pointer">
                    <Palette className="w-3 h-3 text-[var(--vk-gold)]" />
                    <span>{t('studio.customDyeLabel')}</span>
                    <input
                      type="color"
                      aria-label={t('studio.customDyeLabel')}
                      value={config.primaryColor}
                      onChange={(e) =>
                        setConfig((c) => ({
                          ...c,
                          primaryColor: e.target.value,
                          colorName: `Custom (${e.target.value.toUpperCase()})`,
                        }))
                      }
                      className="w-5 h-5 p-0 border-0 bg-transparent cursor-pointer"
                    />
                  </label>
                </div>

                {/* Shade Family Filter Tabs */}
                <div className="flex flex-wrap gap-1 mb-2.5">
                  {SHADE_FAMILIES.map((fam) => (
                    <button
                      key={fam}
                      type="button"
                      onClick={() => setShadeFamily(fam)}
                      className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                        shadeFamily === fam
                          ? 'bg-[var(--vk-gold)] text-[#0E1015]'
                          : 'bg-[var(--vk-bg)] text-[var(--vk-muted)] border border-[var(--vk-border)] hover:text-[var(--vk-ink)]'
                      }`}
                    >
                      {translateShadeFamily(fam, t)}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                  {filteredSwatches.map((sw) => (
                    <button
                      key={sw.name}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, primaryColor: sw.hex, colorName: sw.name }))}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-medium cursor-pointer transition-colors ${
                        config.primaryColor.toLowerCase() === sw.hex.toLowerCase()
                          ? 'border-[var(--vk-gold)] bg-[var(--vk-beige)] text-[var(--vk-ink)]'
                          : 'border-[var(--vk-border)] bg-[var(--vk-bg)] text-[var(--vk-muted)] hover:text-[var(--vk-ink)]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-[var(--vk-border)] shrink-0"
                        style={{ backgroundColor: sw.hex }}
                      />
                      <span>{sw.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--vk-muted)] mb-1.5">
                    {t('studio.weaveLabel')}
                  </label>
                  <select
                    value={config.fabricWeave}
                    onChange={(e) => setConfig((c) => ({ ...c, fabricWeave: e.target.value as FabricWeaveType }))}
                    className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded text-xs text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                  >
                    {VALID_WEAVES.map((w) => (
                      <option key={w} value={w}>
                        {translateWeave(w, t)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--vk-muted)] mb-1.5">
                    {t('studio.zariLabel')}
                  </label>
                  <select
                    value={config.zariTrim}
                    onChange={(e) => setConfig((c) => ({ ...c, zariTrim: e.target.value as ZariTrimType }))}
                    className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded text-xs text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                  >
                    {VALID_ZARI.map((z) => (
                      <option key={z} value={z}>
                        {translateZari(z, t)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--vk-border)] space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--vk-ink)]">
                  <Ruler className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                  <span>{t('studio.measurementsOverlay')}</span>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span>{t('studio.chestLabel')}</span>
                    <span className="font-mono tabular-nums">{config.chestInches}"</span>
                  </div>
                  <input
                    type="range"
                    min={30}
                    max={44}
                    step={0.5}
                    value={config.chestInches}
                    onChange={(e) => setConfig((c) => ({ ...c, chestInches: Number(e.target.value) }))}
                    className="w-full accent-[var(--vk-primary)]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span>{t('studio.waistLabel')}</span>
                    <span className="font-mono tabular-nums">{config.waistInches}"</span>
                  </div>
                  <input
                    type="range"
                    min={24}
                    max={40}
                    step={0.5}
                    value={config.waistInches}
                    onChange={(e) => setConfig((c) => ({ ...c, waistInches: Number(e.target.value) }))}
                    className="w-full accent-[var(--vk-primary)]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span>{t('studio.drapeLengthLabel')}</span>
                    <span className="font-mono tabular-nums">{Math.round(config.lengthFactor * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.9}
                    max={1.12}
                    step={0.02}
                    value={config.lengthFactor}
                    onChange={(e) => setConfig((c) => ({ ...c, lengthFactor: Number(e.target.value) }))}
                    className="w-full accent-[var(--vk-primary)]"
                  />
                </div>
              </div>

              {capturedUrl && (
                <div className="pt-3 border-t border-[var(--vk-border)] flex items-center gap-3">
                  <img
                    src={capturedUrl}
                    alt={t('studio.snapshotReady')}
                    referrerPolicy="no-referrer"
                    className="w-16 h-12 object-cover rounded border border-[var(--vk-border)]"
                  />
                  <div className="text-[11px]">
                    <p className="font-semibold text-[var(--vk-emerald)] flex items-center gap-1">
                      <Camera className="w-3 h-3" /> {t('studio.snapshotAttached')}
                    </p>
                    <p className="text-[var(--vk-muted)]">{t('studio.snapshotHelper')}</p>
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-[var(--vk-border)] space-y-2.5">
                <label className="block text-[11px] font-medium text-[var(--vk-muted)]">
                  {t('studio.saveTitleLabel')}
                </label>
                <input
                  type="text"
                  value={designTitle}
                  onChange={(e) => setDesignTitle(e.target.value)}
                  placeholder={t('studio.designTitlePlaceholder')}
                  className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded text-xs text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                />
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('studio.notesPlaceholder')}
                  className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded text-xs text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                />
                <button
                  type="button"
                  disabled={savingDesign}
                  onClick={handleSaveDesign}
                  className="w-full py-2.5 border border-[var(--vk-border)] text-[var(--vk-ink)] text-xs font-medium rounded-md hover:border-[var(--vk-gold)] hover:bg-[var(--vk-beige)] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                  <span>{savingDesign ? t('common.saving') : t('studio.saveDesign')}</span>
                </button>
              </div>

              <button
                type="button"
                disabled={capturing}
                onClick={() => handleCommissionFrom3D(capturedUrl || undefined)}
                className="w-full py-3.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-md hover:bg-[var(--vk-primary-hover)] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{t('studio.orderWithLook')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              {!user && (
                <p className="text-[11px] text-[var(--vk-muted)] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--vk-gold)] shrink-0" />
                  <span>{t('studio.signInToSave')}</span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* AI Craft Tools beneath the 3D Workbench */}
        <div className="space-y-6 pt-4">
          <AIStylistPanel
            variant="studio"
            defaultCategory={config.category}
            defaultWeave={config.fabricWeave}
            onApplyToStudio={handleApplyRecommendation}
          />
          <AIStitchingBriefAssistant
            category={config.category}
            fabricWeave={config.fabricWeave}
            shadeName={config.colorName}
            notes={notes}
            onApplyNotes={(refined) => {
              setNotes(refined);
              pushToast(t('common.saved'), t('ai.briefAppliedToast'), 'success');
            }}
          />
        </div>
      </div>
    </div>
  );
}
