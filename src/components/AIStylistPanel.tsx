import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, ArrowRight, Box, Store, AlertTriangle, RotateCw, Loader2, X, ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { translateCategory, translateWeave, translateZari } from '../i18n';
import { MediaFrame } from './AtelierVisual';
import aiCoutureAtelierImg from '../assets/images/ai_couture_atelier_1795457807077.jpg';
import coutureSilkBlouseImg from '../assets/images/couture_silk_blouse_1795457807051.jpg';
import coutureBridalLehengaImg from '../assets/images/couture_bridal_lehenga_1795457807078.jpg';
import coutureBandhgalaImg from '../assets/images/couture_bandhgala_single_1795457825713.jpg';
import coutureChanderiKurtaImg from '../assets/images/couture_chanderi_kurta_1795457808568.jpg';
import {
  GARMENT_CATEGORIES,
  type FabricWeaveType,
  type Garment3DConfig,
  type ZariTrimType,
} from '../types';

export interface AIStylistRecommendation {
  title: string;
  category: Garment3DConfig['category'];
  fabricWeave: FabricWeaveType;
  zariTrim: ZariTrimType;
  shadeName: string;
  shadeHex: string;
  silhouetteNote: string;
  tailoringTips: string;
  estimatedPriceInr: number;
  matchedShopId: number | null;
  matchedShopName: string;
  rationale: string;
}

interface AIStylistPanelProps {
  variant?: 'editorial' | 'studio' | 'compact';
  onApplyToStudio?: (rec: AIStylistRecommendation) => void;
  defaultCategory?: string;
  defaultWeave?: string;
}

type CoutureImageKey = 'blouse' | 'bridal' | 'bandhgala' | 'chanderi' | 'atelier';

const COUTURE_IMAGE_MAP: Record<CoutureImageKey, string> = {
  blouse: coutureSilkBlouseImg,
  bridal: coutureBridalLehengaImg,
  bandhgala: coutureBandhgalaImg,
  chanderi: coutureChanderiKurtaImg,
  atelier: aiCoutureAtelierImg,
};

function rankCoutureImageKeys(rec: AIStylistRecommendation): CoutureImageKey[] {
  const haystack = `${rec.title} ${rec.category} ${rec.fabricWeave} ${rec.silhouetteNote}`.toLowerCase();
  const scores: Record<CoutureImageKey, number> = {
    blouse: 0,
    bridal: 0,
    bandhgala: 0,
    chanderi: 0,
    atelier: 1,
  };

  if (rec.category === 'Blouse') scores.blouse += 6;
  if (rec.category === 'Wedding Wear') scores.bridal += 6;
  if (rec.category === "Men's Wear") scores.bandhgala += 6;
  if (rec.category === 'Ethnic Wear' || rec.category === 'Western Wear') scores.chanderi += 6;
  if (rec.category === 'Own Fabric' || rec.category === 'Custom Designs') scores.atelier += 5;

  if (/blouse|choli|saree|aari|boat.?neck|princess|silk/i.test(haystack)) scores.blouse += 4;
  if (/lehenga|bridal|wedding|muhurtham|reception|trousseau|zardozi|kanjeevaram/i.test(haystack)) scores.bridal += 4;
  if (/bandhgala|sherwani|mens|men's|achkan|suit|velvet|jodhpuri|blazer/i.test(haystack)) scores.bandhgala += 4;
  if (/kurti|kurta|anarkali|chanderi|khadi|cotton|salwar|linen|dress/i.test(haystack)) scores.chanderi += 4;
  if (/bespoke|custom|atelier|fabric|zari|banarasi/i.test(haystack)) scores.atelier += 2;

  return (Object.keys(scores) as CoutureImageKey[]).sort((a, b) => scores[b] - scores[a]);
}

function selectUniqueCoutureImages(recs: AIStylistRecommendation[]): string[] {
  const used = new Set<CoutureImageKey>();
  return recs.map((rec) => {
    const ranked = rankCoutureImageKeys(rec);
    const chosen = ranked.find((key) => !used.has(key)) || ranked[0];
    used.add(chosen);
    return COUTURE_IMAGE_MAP[chosen];
  });
}

interface SignatureCoutureLook {
  key: CoutureImageKey;
  image: string;
  titleKey: string;
  descKey: string;
  category: Garment3DConfig['category'];
  fabricWeave: FabricWeaveType;
  zariTrim: ZariTrimType;
  shadeHex: string;
  shadeName: string;
  occasionPrompt: string;
  stylePrompt: string;
}

const ALL_SIGNATURE_LOOKS: SignatureCoutureLook[] = [
  {
    key: 'blouse',
    image: coutureSilkBlouseImg,
    titleKey: 'ai.lookBlouseTitle',
    descKey: 'ai.lookBlouseDesc',
    category: 'Blouse',
    fabricWeave: 'banarasi',
    zariTrim: 'gold',
    shadeHex: '#6D1B2D',
    shadeName: 'Sindoor Maroon',
    occasionPrompt: 'Temple Muhurtham & Silk Saree Celebration',
    stylePrompt: 'Boat-neck raw silk saree blouse with antique gold aari embroidery',
  },
  {
    key: 'bridal',
    image: coutureBridalLehengaImg,
    titleKey: 'ai.lookBridalTitle',
    descKey: 'ai.lookBridalDesc',
    category: 'Wedding Wear',
    fabricWeave: 'kanjeevaram',
    zariTrim: 'gold',
    shadeHex: '#1F5140',
    shadeName: 'Peacock Emerald',
    occasionPrompt: 'Mysore Royal Wedding Sangeet & Reception',
    stylePrompt: 'Heirloom emerald Kanjeevaram bridal lehenga with sheer gold organza drape',
  },
  {
    key: 'bandhgala',
    image: coutureBandhgalaImg,
    titleKey: 'ai.lookBandhgalaTitle',
    descKey: 'ai.lookBandhgalaDesc',
    category: "Men's Wear",
    fabricWeave: 'velvet',
    zariTrim: 'tonal',
    shadeHex: '#3F2A1D',
    shadeName: 'Espresso Mocha',
    occasionPrompt: 'Evening Cocktail & Heritage Groom Reception',
    stylePrompt: 'Structured espresso silk-velvet Bandhgala jacket with antique brass buttons',
  },
  {
    key: 'chanderi',
    image: coutureChanderiKurtaImg,
    titleKey: 'ai.lookChanderiTitle',
    descKey: 'ai.lookChanderiDesc',
    category: 'Ethnic Wear',
    fabricWeave: 'chanderi',
    zariTrim: 'gold',
    shadeHex: '#E8DBC8',
    shadeName: 'Warm Ivory Sand',
    occasionPrompt: 'Daytime Haldi & Handloom Festive Gathering',
    stylePrompt: 'Breathable ivory Chanderi Anarkali kurta with delicate champagne zari border',
  },
];

export function AIStylistPanel({
  variant = 'editorial',
  onApplyToStudio,
  defaultCategory = 'All',
  defaultWeave = 'All',
}: AIStylistPanelProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { selectedCity } = useAuth();
  const { language } = usePreferences();

  const [occasion, setOccasion] = useState('');
  const [styleNotes, setStyleNotes] = useState('');
  const [budget, setBudget] = useState('');
  const [category, setCategory] = useState(defaultCategory);
  const [weave, setWeave] = useState(defaultWeave);

  const [popupOpen, setPopupOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState('');
  const [recommendations, setRecommendations] = useState<AIStylistRecommendation[]>([]);
  const [lastQueryLabel, setLastQueryLabel] = useState('');

  const recImages = useMemo(
    () => selectUniqueCoutureImages(recommendations),
    [recommendations]
  );

  const signatureLooks = useMemo(() => {
    if (defaultCategory === 'Ethnic Wear' || defaultCategory === 'Western Wear' || defaultCategory === 'Own Fabric') {
      return [ALL_SIGNATURE_LOOKS[3], ALL_SIGNATURE_LOOKS[0], ALL_SIGNATURE_LOOKS[2]];
    }
    if (defaultCategory === "Men's Wear") {
      return [ALL_SIGNATURE_LOOKS[2], ALL_SIGNATURE_LOOKS[3], ALL_SIGNATURE_LOOKS[1]];
    }
    return ALL_SIGNATURE_LOOKS.slice(0, 3);
  }, [defaultCategory]);

  // Close popup on Escape & lock background scroll while modal is visible
  useEffect(() => {
    if (!popupOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setPopupOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [popupOpen]);

  const handleRecommend = async (
    e?: React.FormEvent,
    override?: { occasion?: string; styleNotes?: string; category?: string; weave?: string }
  ) => {
    e?.preventDefault();
    const activeOccasion = (override?.occasion ?? occasion).trim();
    const activeNotes = (override?.styleNotes ?? styleNotes).trim();
    const activeCategory = override?.category ?? category;
    const activeWeave = override?.weave ?? weave;

    const queryLabel =
      activeOccasion ||
      activeNotes ||
      (activeCategory !== 'All' ? translateCategory(activeCategory, t) : 'Festive Indian Bespoke Celebration');

    setLastQueryLabel(queryLabel);
    setPopupOpen(true);
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ai/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          occasion: activeOccasion || 'Festive Indian Bespoke Celebration',
          city: selectedCity !== 'All' ? selectedCity : undefined,
          budget: budget ? Number(budget) : undefined,
          category: activeCategory !== 'All' ? activeCategory : undefined,
          weave: activeWeave !== 'All' ? activeWeave : undefined,
          prompt: activeNotes || undefined,
          language,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        stylistSummary?: string;
        recommendations?: AIStylistRecommendation[];
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || t('ai.unavailableMsg'));
      }
      setSummary(data.stylistSummary || '');
      setRecommendations(Array.isArray(data.recommendations) ? data.recommendations : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('ai.unavailableMsg'));
      setRecommendations([]);
      setSummary('');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectSignatureLook = (look: SignatureCoutureLook) => {
    setOccasion(look.occasionPrompt);
    setStyleNotes(look.stylePrompt);
    setCategory(look.category);
    setWeave(look.fabricWeave);
    void handleRecommend(undefined, {
      occasion: look.occasionPrompt,
      styleNotes: look.stylePrompt,
      category: look.category,
      weave: look.fabricWeave,
    });
  };

  const buildStudioUrl = (rec: {
    category: Garment3DConfig['category'];
    fabricWeave: FabricWeaveType;
    zariTrim: ZariTrimType;
    shadeHex: string;
    shadeName: string;
  }) => {
    const params = new URLSearchParams({
      category: rec.category,
      weave: rec.fabricWeave,
      zari: rec.zariTrim,
      color: rec.shadeHex,
      colorName: rec.shadeName,
    });
    return `/studio-3d?${params.toString()}`;
  };

  const buildOrderUrl = (rec: AIStylistRecommendation) => {
    const params = new URLSearchParams({
      category: rec.category,
      shade: rec.shadeName,
      weave: rec.fabricWeave,
      zari: rec.zariTrim,
    });
    if (rec.matchedShopId) params.set('shopId', String(rec.matchedShopId));
    return `/order?${params.toString()}`;
  };

  const popupModal =
    popupOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ai-couture-popup-title"
            onClick={() => setPopupOpen(false)}
          >
            <div
              className="relative w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-surface)] text-[var(--vk-ink)] shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Popup Modal Header */}
              <div className="px-5 sm:px-7 py-4 border-b border-[var(--vk-border)] bg-[var(--vk-beige)]/65 flex items-center justify-between gap-4 shrink-0">
                <div className="min-w-0 space-y-0.5">
                  <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--vk-gold)]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{t('ai.badge')}</span>
                  </div>
                  <h3 id="ai-couture-popup-title" className="font-serif text-xl sm:text-2xl font-medium text-[var(--vk-ink)] truncate">
                    {t('ai.popupTitle')}
                  </h3>
                  {lastQueryLabel && (
                    <p className="text-xs text-[var(--vk-muted)] truncate">
                      {t('ai.askingLabel')}: <span className="font-medium text-[var(--vk-ink)]">{lastQueryLabel}</span>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPopupOpen(false)}
                  aria-label={t('ai.closePopup')}
                  className="w-9 h-9 rounded-full border border-[var(--vk-border)] bg-[var(--vk-surface)] text-[var(--vk-ink)] hover:border-[var(--vk-gold)] inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Quick Ask Bar Inside Popup */}
              <form
                onSubmit={(e) => void handleRecommend(e)}
                className="px-5 sm:px-7 py-3 border-b border-[var(--vk-border)] bg-[var(--vk-bg)]/70 flex flex-col sm:flex-row gap-2.5 shrink-0"
              >
                <input
                  type="text"
                  value={occasion}
                  onChange={(e) => setOccasion(e.target.value)}
                  placeholder={t('ai.occasionPlaceholder')}
                  className="flex-1 px-3 py-2 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-lg text-xs text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                />
                <input
                  type="text"
                  value={styleNotes}
                  onChange={(e) => setStyleNotes(e.target.value)}
                  placeholder={t('ai.stylePlaceholder')}
                  className="flex-1 px-3 py-2 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-lg text-xs text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-[var(--vk-gold)]" />}
                  <span>{loading ? t('ai.generatingBtn') : t('ai.generateBtn')}</span>
                </button>
              </form>

              {/* Popup Scrollable Body */}
              <div className="p-5 sm:p-7 overflow-y-auto space-y-5 flex-1">
                {loading && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2.5 text-xs font-medium text-[var(--vk-gold)]">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{t('ai.generatingBtn')}</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                      {[0, 1, 2].map((idx) => (
                        <div key={idx} className="rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg)] overflow-hidden">
                          <div className="aspect-[4/3] vk-skeleton-bar" />
                          <div className="p-5 space-y-3">
                            <div className="h-3 w-1/3 rounded vk-skeleton-bar" />
                            <div className="h-5 w-4/5 rounded vk-skeleton-bar" />
                            <div className="h-3 w-full rounded vk-skeleton-bar" />
                            <div className="h-3 w-2/3 rounded vk-skeleton-bar" />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {!loading && error && (
                  <div className="p-5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/70 dark:border-amber-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 text-xs text-amber-950 dark:text-amber-100">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">{t('ai.unavailableTitle')}</p>
                        <p className="opacity-85 mt-0.5 leading-relaxed">{error}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRecommend()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-400/60 text-xs font-medium text-amber-900 dark:text-amber-100 hover:bg-amber-500/10 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>{t('ai.retryBtn')}</span>
                    </button>
                  </div>
                )}

                {!loading && !error && summary && (
                  <div className="p-4 rounded-xl bg-[var(--vk-beige)]/70 border border-[var(--vk-border)] space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vk-gold)]">
                      {t('ai.stylistSummary')}
                    </p>
                    <p className="text-xs sm:text-sm text-[var(--vk-ink)] leading-relaxed">{summary}</p>
                  </div>
                )}

                {!loading && !error && recommendations.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {recommendations.map((rec, idx) => (
                      <article
                        key={`${rec.title}-${idx}`}
                        className="group rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg)] overflow-hidden flex flex-col justify-between hover:border-[var(--vk-gold)]/70 transition-all duration-200"
                      >
                        <div>
                          <div className="aspect-[4/3] overflow-hidden border-b border-[var(--vk-border)] bg-[var(--vk-beige)]">
                            <MediaFrame
                              src={recImages[idx] || coutureSilkBlouseImg}
                              alt={rec.title}
                              className="w-full h-full transition-transform duration-500 group-hover:scale-[1.03]"
                            />
                          </div>

                          <div className="p-5 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--vk-gold)]">
                                {translateCategory(rec.category, t)}
                              </span>
                              <span className="font-mono text-xs font-semibold text-[var(--vk-primary)] tabular-nums">
                                ₹{rec.estimatedPriceInr.toLocaleString('en-IN')}
                              </span>
                            </div>

                            <h4 className="font-serif text-xl font-medium text-[var(--vk-ink)] leading-snug">
                              {rec.title}
                            </h4>

                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[var(--vk-surface)] border border-[var(--vk-border)] text-[var(--vk-ink)]">
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-[var(--vk-border)]"
                                  style={{ backgroundColor: rec.shadeHex }}
                                />
                                <span>{rec.shadeName}</span>
                              </span>
                              <span className="px-2 py-0.5 rounded bg-[var(--vk-surface)] border border-[var(--vk-border)] text-[var(--vk-muted)]">
                                {translateWeave(rec.fabricWeave, t)}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-[var(--vk-surface)] border border-[var(--vk-border)] text-[var(--vk-muted)]">
                                {translateZari(rec.zariTrim, t)}
                              </span>
                            </div>

                            <p className="text-xs text-[var(--vk-ink)] leading-relaxed">{rec.silhouetteNote}</p>
                            <p className="text-[11px] text-[var(--vk-muted)] leading-relaxed">{rec.tailoringTips}</p>
                            {rec.rationale && (
                              <p className="text-[11px] text-[var(--vk-emerald)] leading-relaxed">{rec.rationale}</p>
                            )}

                            {rec.matchedShopName && (
                              <div className="pt-2 border-t border-[var(--vk-border)] flex items-center justify-between gap-2 text-[11px]">
                                <span className="text-[var(--vk-muted)]">{t('ai.matchedAtelier')}:</span>
                                {rec.matchedShopId ? (
                                  <Link
                                    to={`/tailors/${rec.matchedShopId}`}
                                    onClick={() => setPopupOpen(false)}
                                    className="inline-flex items-center gap-1 font-semibold text-[var(--vk-primary)] hover:text-[var(--vk-gold)] truncate"
                                  >
                                    <Store className="w-3 h-3 shrink-0" />
                                    <span className="truncate">{rec.matchedShopName}</span>
                                  </Link>
                                ) : (
                                  <span className="font-medium text-[var(--vk-ink)] truncate">{rec.matchedShopName}</span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="px-5 pb-5 pt-1 flex flex-wrap gap-2">
                          {onApplyToStudio ? (
                            <button
                              type="button"
                              onClick={() => {
                                onApplyToStudio(rec);
                                setPopupOpen(false);
                              }}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--vk-border)] bg-[var(--vk-surface)] text-[var(--vk-ink)] hover:border-[var(--vk-gold)] text-[11px] font-medium cursor-pointer whitespace-nowrap"
                            >
                              <Box className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                              <span>{t('ai.applyTo3dBtn')}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setPopupOpen(false);
                                navigate(buildStudioUrl(rec));
                              }}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--vk-border)] bg-[var(--vk-surface)] text-[var(--vk-ink)] hover:border-[var(--vk-gold)] text-[11px] font-medium cursor-pointer whitespace-nowrap"
                            >
                              <Box className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                              <span>{t('ai.openIn3dBtn')}</span>
                            </button>
                          )}

                          <Link
                            to={buildOrderUrl(rec)}
                            onClick={() => setPopupOpen(false)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] hover:bg-[var(--vk-primary-hover)] text-[11px] font-medium whitespace-nowrap"
                          >
                            <span>{t('ai.commissionBtn')}</span>
                            <ArrowRight className="w-3 h-3" />
                          </Link>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <section
        className={`rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-surface)] shadow-[var(--vk-shadow)] ${
          variant === 'studio' ? 'p-5 sm:p-6 space-y-5' : 'p-6 sm:p-9 space-y-7'
        }`}
      >
        {/* Header with Editorial Couture Atelier Visual */}
        {variant === 'editorial' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
            <div className="lg:col-span-7 space-y-2.5">
              <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--vk-gold)]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t('ai.badge')}</span>
              </div>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[var(--vk-ink)] leading-tight">
                {t('ai.editorialTitle')}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--vk-muted)] leading-relaxed max-w-2xl">
                {t('ai.editorialSubtitle')}
              </p>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-xl overflow-hidden border border-[var(--vk-border)] bg-[var(--vk-beige)]">
                <div className="aspect-[16/10] overflow-hidden">
                  <MediaFrame
                    src={aiCoutureAtelierImg}
                    alt={t('ai.editorialTitle')}
                    className="w-full h-full"
                  />
                </div>
                <div className="px-3.5 py-2 border-t border-[var(--vk-border)] bg-[var(--vk-bg)]/80 text-[11px] text-[var(--vk-muted)] flex items-center justify-between gap-2">
                  <span className="truncate">{t('ai.showcaseCaption')}</span>
                  <Sparkles className="w-3 h-3 text-[var(--vk-gold)] shrink-0" />
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--vk-gold)]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t('ai.badge')}</span>
              </div>
              <h2 className="font-serif text-2xl font-medium text-[var(--vk-ink)]">
                {t('ai.studioTitle')}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--vk-muted)] leading-relaxed">
                {t('ai.subtitle')}
              </p>
            </div>
          </div>
        )}

        {/* Form */}
        <form onSubmit={(e) => void handleRecommend(e)} className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
          <div className="md:col-span-4 space-y-1.5">
            <label className="block text-xs font-medium text-[var(--vk-muted)]">
              {t('ai.occasionLabel')}
            </label>
            <input
              type="text"
              value={occasion}
              onChange={(e) => setOccasion(e.target.value)}
              placeholder={t('ai.occasionPlaceholder')}
              className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-xs text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
            />
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <label className="block text-xs font-medium text-[var(--vk-muted)]">
              {t('ai.styleLabel')}
            </label>
            <input
              type="text"
              value={styleNotes}
              onChange={(e) => setStyleNotes(e.target.value)}
              placeholder={t('ai.stylePlaceholder')}
              className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-xs text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="block text-xs font-medium text-[var(--vk-muted)]">
              {t('ai.budgetLabel')}
            </label>
            <select
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              className="w-full px-3 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-xs text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
            >
              <option value="">{t('ai.budgetAny')}</option>
              <option value="2200">{t('ai.budgetUnder2500')}</option>
              <option value="4500">{t('ai.budget2500to6000')}</option>
              <option value="9000">{t('ai.budget6000plus')}</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-[var(--vk-gold)]" />}
              <span>{loading ? t('ai.generatingBtn') : t('ai.generateBtn')}</span>
            </button>
          </div>

          {variant !== 'compact' && (
            <div className="md:col-span-12 flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] font-medium text-[var(--vk-muted)] mr-1">{t('order.categoryLabel')}:</span>
              <button
                type="button"
                onClick={() => setCategory('All')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium border cursor-pointer transition-colors ${
                  category === 'All'
                    ? 'bg-[var(--vk-gold)] text-[#0E1015] border-[var(--vk-gold)]'
                    : 'bg-[var(--vk-bg)] text-[var(--vk-muted)] border-[var(--vk-border)] hover:text-[var(--vk-ink)]'
                }`}
              >
                {t('common.all')}
              </button>
              {GARMENT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium border cursor-pointer transition-colors ${
                    category === cat
                      ? 'bg-[var(--vk-gold)] text-[#0E1015] border-[var(--vk-gold)]'
                      : 'bg-[var(--vk-bg)] text-[var(--vk-muted)] border-[var(--vk-border)] hover:text-[var(--vk-ink)]'
                  }`}
                >
                  {translateCategory(cat, t)}
                </button>
              ))}
            </div>
          )}
        </form>

        {/* Quick Re-open Bar When Results Exist */}
        {recommendations.length > 0 && !popupOpen && (
          <div className="p-4 rounded-xl bg-[var(--vk-beige)]/70 border border-[var(--vk-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vk-gold)]">
                {t('ai.stylistSummary')} ({recommendations.length})
              </p>
              <p className="text-xs text-[var(--vk-ink)] truncate">
                {summary || lastQueryLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPopupOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] hover:bg-[var(--vk-primary-hover)] text-xs font-medium cursor-pointer shrink-0 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
              <span>{t('ai.viewPopupBtn')}</span>
            </button>
          </div>
        )}

        {/* Signature AI Couture Looks */}
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-[var(--vk-bg)] border border-dashed border-[var(--vk-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[var(--vk-muted)]">
            <span>{t('ai.emptyHint')}</span>
            {variant === 'editorial' && (
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vk-gold)] shrink-0">
                {t('ai.signatureLooksLabel')}
              </span>
            )}
          </div>

          {variant === 'editorial' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {signatureLooks.map((look) => (
                <article
                  key={look.key}
                  className="group rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg)] overflow-hidden flex flex-col justify-between hover:border-[var(--vk-gold)]/70 transition-all duration-200 hover:-translate-y-0.5"
                >
                  <div>
                    <div className="aspect-[4/3] overflow-hidden border-b border-[var(--vk-border)] bg-[var(--vk-beige)]">
                      <MediaFrame
                        src={look.image}
                        alt={t(look.titleKey)}
                        className="w-full h-full transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--vk-gold)]">
                        <span>{translateCategory(look.category, t)}</span>
                        <span className="text-[var(--vk-muted)]">{translateWeave(look.fabricWeave, t)}</span>
                      </div>
                      <h3 className="font-serif text-lg font-medium text-[var(--vk-ink)] leading-snug">
                        {t(look.titleKey)}
                      </h3>
                      <p className="text-xs text-[var(--vk-muted)] leading-relaxed">
                        {t(look.descKey)}
                      </p>
                    </div>
                  </div>
                  <div className="px-4 pb-4 pt-1 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectSignatureLook(look)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--vk-border)] bg-[var(--vk-surface)] text-[var(--vk-ink)] hover:border-[var(--vk-gold)] text-[11px] font-medium cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-3 h-3 text-[var(--vk-gold)]" />
                      <span>{t('ai.previewPromptBtn')}</span>
                    </button>
                    <Link
                      to={buildStudioUrl(look)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] hover:bg-[var(--vk-primary-hover)] text-[11px] font-medium whitespace-nowrap"
                    >
                      <Box className="w-3 h-3 text-[var(--vk-gold)]" />
                      <span>3D</span>
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
      {popupModal}
    </>
  );
}
