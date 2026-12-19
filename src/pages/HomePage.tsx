import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Star,
  MapPin,
  Scissors,
  Ruler,
  Truck,
  Sparkles,
  CheckCircle2,
  Box,
  LocateFixed,
  Loader2,
  Navigation,
  ExternalLink,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AtelierVisual, MediaFrame } from '../components/AtelierVisual';
import { IndianAtelier3DViewer } from '../components/atelier3d/IndianAtelier3DViewer';
import { AtelierGridSkeleton } from '../components/TailoringSkeletons';
import { AIStylistPanel } from '../components/AIStylistPanel';
import { useAuth } from '../context/AuthContext';
import { useRealTailors } from '../hooks/useRealTailors';
import { translateCategory } from '../i18n';
import { CATEGORY_EDITORIAL_IMAGES, resolveCategoryImage } from '../data/categoryMedia';
import {
  ORDER_STATUS_STEPS,
  type BannerItem,
  type CategoryItem,
  type FabricWeaveType,
  type Garment3DConfig,
  type Review,
  type Shop,
} from '../types';

const FabricJourney = lazy(() => import('../components/FabricJourney'));

const CATEGORY_DEFAULT_IMAGES = CATEGORY_EDITORIAL_IMAGES;

const DISCOVER_CATEGORIES = [
  {
    name: 'Blouse',
    group: 'heritage',
    subtitle: 'Aari-embroidered silk saree cholis, princess-cut fits & hand-piped dori backs',
    image: CATEGORY_EDITORIAL_IMAGES.Blouse,
  },
  {
    name: 'Ethnic Wear',
    group: 'heritage',
    subtitle: 'Handloom cotton kurtis, festive anarkalis & tailored salwar sets',
    image: CATEGORY_EDITORIAL_IMAGES['Ethnic Wear'],
  },
  {
    name: 'Western Wear',
    group: 'tailored',
    subtitle: 'Sculpted linen midi dresses, structured jackets & bespoke workwear',
    image: CATEGORY_EDITORIAL_IMAGES['Western Wear'],
  },
  {
    name: 'Wedding Wear',
    group: 'heritage',
    subtitle: 'Kalidar bridal lehengas, zardozi trousseaus & hand-canvassed sherwanis',
    image: CATEGORY_EDITORIAL_IMAGES['Wedding Wear'],
  },
  {
    name: "Men's Wear",
    group: 'tailored',
    subtitle: 'Bespoke bandhgalas, hand-basted wool suits & pleated trousers',
    image: CATEGORY_EDITORIAL_IMAGES["Men's Wear"],
  },
  {
    name: 'Own Fabric',
    group: 'custom',
    subtitle: 'Send your unstitched saree, silk, or handloom cloth for custom tailoring',
    image: CATEGORY_EDITORIAL_IMAGES['Own Fabric'],
  },
  {
    name: 'Custom Designs',
    group: 'custom',
    subtitle: 'Bring your moodboard, 3D swatch, or sketch to life with master cutters',
    image: CATEGORY_EDITORIAL_IMAGES['Custom Designs'],
  },
];

const HERO_SWATCH_PRESETS: Array<{
  label: string;
  hex: string;
  weave: FabricWeaveType;
  category: Garment3DConfig['category'];
}> = [
  { label: 'Sindoor Silk', hex: '#6D1B2D', weave: 'banarasi', category: 'Blouse' },
  { label: 'Emerald Zari', hex: '#1F5140', weave: 'kanjeevaram', category: 'Wedding Wear' },
  { label: 'Midnight Velvet', hex: '#141B29', weave: 'velvet', category: "Men's Wear" },
  { label: 'Saffron Chanderi', hex: '#C4882A', weave: 'chanderi', category: 'Ethnic Wear' },
];

const HOW_IT_WORKS_STEPS = [
  {
    num: '01',
    icon: MapPin,
    titleKey: 'home.howSteps.s1Title',
    descKey: 'home.howSteps.s1Desc',
    ctaKey: 'home.howSteps.s1Cta',
    ctaTo: '/explore',
  },
  {
    num: '02',
    icon: Box,
    titleKey: 'home.howSteps.s2Title',
    descKey: 'home.howSteps.s2Desc',
    ctaKey: 'home.howSteps.s2Cta',
    ctaTo: '/order?measurement=home_visit',
  },
  {
    num: '03',
    icon: Ruler,
    titleKey: 'home.howSteps.s3Title',
    descKey: 'home.howSteps.s3Desc',
    ctaKey: 'home.howSteps.s3Cta',
    ctaTo: '/explore?category=Own%20Fabric',
  },
  {
    num: '04',
    icon: Truck,
    titleKey: 'home.howSteps.s4Title',
    descKey: 'home.howSteps.s4Desc',
    ctaKey: 'home.howSteps.s4Cta',
    ctaTo: '/orders',
  },
  {
    num: '05',
    icon: Scissors,
    titleKey: 'home.howSteps.s5Title',
    descKey: 'home.howSteps.s5Desc',
    ctaKey: 'home.howSteps.s5Cta',
    ctaTo: '/order',
  },
];

export function HomePage() {
  const { t, i18n } = useTranslation();
  const {
    selectedCity,
    userCoords,
    detectedLocation,
    detectingLocation,
    detectLiveLocation,
    mapsApiKey,
    subscribeShopUpdates,
    subscribePlatformUpdates,
  } = useAuth();
  const [featuredShops, setFeaturedShops] = useState<Shop[]>([]);
  const [loadingShops, setLoadingShops] = useState(true);
  const { realPlaces, loadingReal } = useRealTailors({
    city: selectedCity,
    userCoords,
    lang: (i18n.language || 'en').slice(0, 2),
    mapsApiKey,
    enabled: true,
  });
  const [featuredReviews, setFeaturedReviews] = useState<Review[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'heritage' | 'tailored' | 'custom'>('all');
  const [activeProcessStep, setActiveProcessStep] = useState(0);
  const [publicStats, setPublicStats] = useState<{
    approvedAteliers: number;
    citiesCovered: number;
    statesCovered: number;
    completedOrders: number;
    verifiedReviews: number;
    avgRating: number;
  }>({
    approvedAteliers: 0,
    citiesCovered: 0,
    statesCovered: 0,
    completedOrders: 0,
    verifiedReviews: 0,
    avgRating: 0,
  });

  const [hero3DConfig, setHero3DConfig] = useState<Garment3DConfig>({
    category: 'Blouse',
    primaryColor: '#6D1B2D',
    colorName: 'Sindoor Silk',
    fabricWeave: 'banarasi',
    fabricTexture: 'silk',
    zariTrim: 'gold',
    chestInches: 36,
    waistInches: 30,
    lengthFactor: 1,
  });

  const loadShops = useCallback(() => {
    setLoadingShops(true);
    fetch('/api/shops?city=All&sort=rating')
      .then((r) => r.json())
      .then((data) => {
        const all = (data.shops || []) as Shop[];
        const cityFirst =
          selectedCity && selectedCity !== 'All'
            ? [
                ...all.filter((s) => s.city.toLowerCase() === selectedCity.toLowerCase()),
                ...all.filter((s) => s.city.toLowerCase() !== selectedCity.toLowerCase()),
              ]
            : all;
        setFeaturedShops(cityFirst.slice(0, 3));
      })
      .catch(() => setFeaturedShops([]))
      .finally(() => setLoadingShops(false));
  }, [selectedCity]);

  useEffect(() => {
    loadShops();
    return subscribeShopUpdates(() => loadShops());
  }, [loadShops, subscribeShopUpdates]);

  const loadPlatformContent = useCallback(() => {
    fetch('/api/categories?activeOnly=true')
      .then((r) => r.json())
      .then((d) => setCategories(d.categories || []))
      .catch(() => {});

    fetch('/api/banners?activeOnly=true')
      .then((r) => r.json())
      .then((d) => setBanners(d.banners || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch('/api/reviews/featured')
      .then((r) => r.json())
      .then((d) => setFeaturedReviews(d.reviews || []))
      .catch(() => setFeaturedReviews([]));

    fetch('/api/stats/public')
      .then((r) => r.json())
      .then((d) => setPublicStats(d))
      .catch(() => {});

    loadPlatformContent();
    return subscribePlatformUpdates(() => loadPlatformContent());
  }, [loadPlatformContent, subscribePlatformUpdates]);

  const activeCategories =
    categories.length > 0
      ? categories.map((c) => {
          const fallback = DISCOVER_CATEGORIES.find((d) => d.name === c.name);
          const subtitleKey = `home.catSubtitles.${c.name}`;
          const translatedSubtitle = t(subtitleKey, { defaultValue: '' });
          return {
            name: c.name,
            group: fallback?.group || 'custom',
            subtitle: translatedSubtitle || c.description || fallback?.subtitle || '',
            image: resolveCategoryImage(c.name, c.image_url) || CATEGORY_DEFAULT_IMAGES[c.name],
          };
        })
      : DISCOVER_CATEGORIES.map((d) => ({
          ...d,
          subtitle: t(`home.catSubtitles.${d.name}`, { defaultValue: d.subtitle }),
        }));

  const visibleCategories =
    categoryFilter === 'all'
      ? activeCategories
      : activeCategories.filter((c) => c.group === categoryFilter);

  const spotlightStep = HOW_IT_WORKS_STEPS[activeProcessStep] || HOW_IT_WORKS_STEPS[0];
  const SpotlightIcon = spotlightStep.icon;

  return (
    <div className="relative bg-transparent text-[var(--vk-ink)]">
      {/* SHARED FULL-HOMEPAGE SCROLL-DRIVEN ATELIER & SCOOTY DELIVERY BACKGROUND LAYER */}
      <Suspense fallback={null}>
        <FabricJourney />
      </Suspense>

      {banners.length > 0 && (
        <section className="relative z-10 max-w-7xl mx-auto px-6 lg:px-10 pt-6">
          <div className="bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] rounded-2xl px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[var(--vk-gold)]/30 shadow-[var(--vk-shadow)]">
            <div className="space-y-0.5">
              <p className="font-serif text-xl sm:text-2xl font-medium">{banners[0].title}</p>
              {banners[0].subtitle && <p className="text-xs opacity-80">{banners[0].subtitle}</p>}
            </div>
            <Link
              to={banners[0].cta_link || '/explore'}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--vk-gold)] text-[#0E1015] text-xs font-semibold rounded-lg hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              <span>{banners[0].cta_text || t('nav.exploreTailors')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>
      )}

      {/* 1. ARCHITECTURAL HERO SECTION + INTERACTIVE 3D VIEWPORT */}
      <section className="relative z-10 max-w-7xl mx-auto px-6 lg:px-10 pt-10 pb-14 md:pt-14 md:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 flex flex-col justify-between bg-[var(--vk-surface)]/82 backdrop-blur-md rounded-2xl p-7 sm:p-9 border border-[var(--vk-border)] shadow-[var(--vk-shadow)]"
          >
            <div className="space-y-5">
              <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[var(--vk-gold)]">
                {t('home.heroEyebrow')}
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-[54px] font-medium leading-[1.08] tracking-tight text-[var(--vk-ink)]">
                {t('home.heroTitle')}
              </h1>
              <p className="text-sm sm:text-base leading-relaxed text-[var(--vk-muted)] max-w-xl">
                {t('home.heroDesc')}
              </p>

              {/* Interactive Quick Swatch Bar updating 3D Canvas Live */}
              <div className="pt-2 space-y-2">
                <p className="text-[11px] font-medium text-[var(--vk-muted)] uppercase tracking-wider">
                  {t('home.swatchesEyebrow')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {HERO_SWATCH_PRESETS.map((preset) => {
                    const isSelected = hero3DConfig.colorName === preset.label;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          setHero3DConfig((prev) => ({
                            ...prev,
                            primaryColor: preset.hex,
                            colorName: preset.label,
                            fabricWeave: preset.weave,
                            category: preset.category,
                          }))
                        }
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--vk-beige)] border-[var(--vk-primary)] text-[var(--vk-ink)]'
                            : 'bg-[var(--vk-bg)]/80 border-[var(--vk-border)] text-[var(--vk-muted)] hover:text-[var(--vk-ink)]'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                          style={{ backgroundColor: preset.hex }}
                        />
                        <span>{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/studio-3d"
                className="inline-flex items-center gap-2 px-6 py-3.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-sm font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                {t('home.ctaOpenStudio')}
              </Link>
              <Link
                to="/explore"
                className="inline-flex items-center gap-2 px-6 py-3.5 border border-[var(--vk-border)] bg-[var(--vk-bg)]/70 text-[var(--vk-ink)] text-sm font-medium rounded-lg hover:border-[var(--vk-primary)] transition-colors whitespace-nowrap"
              >
                {t('home.ctaExploreTailors')}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 min-h-[340px] sm:min-h-[430px] lg:min-h-[550px]"
          >
            <div className="h-full w-full rounded-2xl overflow-hidden border border-[var(--vk-border)] bg-[var(--vk-beige)]/75 shadow-[var(--vk-shadow)]">
              <IndianAtelier3DViewer
                config={hero3DConfig}
                onChangeConfig={setHero3DConfig}
                compact
                className="w-full h-full min-h-[340px] sm:min-h-[430px] lg:min-h-[550px]"
              />
            </div>
          </motion.div>
        </div>

        {/* Full-Width 4-Column Architectural KPI Hairline Strip */}
        <div className="mt-8 rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-surface)]/82 backdrop-blur-md grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--vk-border)]">
          <div className="p-5 sm:p-6">
            <p className="font-serif text-3xl font-semibold text-[var(--vk-ink)] tabular-nums">
              {activeCategories.length}
            </p>
            <p className="text-xs text-[var(--vk-muted)] mt-1">{t('home.categoriesEyebrow')}</p>
          </div>
          <div className="p-5 sm:p-6">
            <p className="font-serif text-3xl font-semibold text-[var(--vk-ink)] tabular-nums">
              {publicStats.approvedAteliers}
            </p>
            <p className="text-xs text-[var(--vk-muted)] mt-1">{t('home.statsAteliers')}</p>
          </div>
          <div className="p-5 sm:p-6">
            <p className="font-serif text-3xl font-semibold text-[var(--vk-ink)] tabular-nums">
              {publicStats.citiesCovered || t('nav.allIndia')}
            </p>
            <p className="text-xs text-[var(--vk-muted)] mt-1">{t('home.statsCities')}</p>
          </div>
          <div className="p-5 sm:p-6">
            <p className="font-serif text-3xl font-semibold text-[var(--vk-gold)] tabular-nums">
              {publicStats.verifiedReviews > 0 ? `${publicStats.avgRating.toFixed(1)} ★` : publicStats.completedOrders}
            </p>
            <p className="text-xs text-[var(--vk-muted)] mt-1">
              {publicStats.verifiedReviews > 0 ? t('home.patronsSay') : t('home.statsOrders')}
            </p>
          </div>
        </div>
      </section>

      {/* 2. INTERACTIVE SILHOUETTE & CATEGORY GALLERY */}
      <section
        id="categories"
        className="relative z-10 bg-[var(--vk-surface)]/62 backdrop-blur-[3px] border-y border-[var(--vk-border)] py-20 md:py-24"
      >
        <div className="max-w-7xl mx-auto px-6 lg:px-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[var(--vk-gold)] mb-2.5">
                {t('home.categoriesEyebrow')}
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[var(--vk-ink)]">
                {t('home.categoriesTitle')}
              </h2>
            </div>

            {/* Interactive Segmented Silhouette Tabs */}
            <div className="inline-flex flex-wrap rounded-xl border border-[var(--vk-border)] bg-[var(--vk-bg)]/90 p-1 gap-1 self-start lg:self-auto">
              {[
                { id: 'all', label: t('common.all') },
                { id: 'heritage', label: translateCategory('Wedding Wear', t) },
                { id: 'tailored', label: translateCategory("Men's Wear", t) },
                { id: 'custom', label: translateCategory('Own Fabric', t) },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id as typeof categoryFilter)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    categoryFilter === tab.id
                      ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)]'
                      : 'text-[var(--vk-muted)] hover:text-[var(--vk-ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {visibleCategories.map((cat) => (
              <Link
                key={cat.name}
                to={`/explore?category=${encodeURIComponent(cat.name)}`}
                className="group bg-[var(--vk-surface)]/92 backdrop-blur-sm rounded-xl border border-[var(--vk-border)] overflow-hidden hover:border-[var(--vk-primary)] transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-[4/3] overflow-hidden bg-[var(--vk-beige)]">
                    <MediaFrame
                      src={cat.image}
                      alt={translateCategory(cat.name, t)}
                      className="w-full h-full transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="p-5">
                    <h3 className="font-serif text-2xl font-medium text-[var(--vk-ink)] group-hover:text-[var(--vk-gold)] transition-colors mb-1.5">
                      {translateCategory(cat.name, t)}
                    </h3>
                    <p className="text-xs text-[var(--vk-muted)] leading-relaxed">{cat.subtitle}</p>
                  </div>
                </div>
                <div className="px-5 py-3 border-t border-[var(--vk-border)] text-xs font-medium text-[var(--vk-ink)] flex items-center justify-between">
                  <span>{t('home.exploreCategory', { category: translateCategory(cat.name, t) })}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 2B. AI COUTURE CONCIERGE & STYLING RECOMMENDATIONS */}
      <section className="relative z-10 max-w-7xl mx-auto px-6 lg:px-10 py-14 md:py-16">
        <AIStylistPanel variant="editorial" />
      </section>

      {/* 3. FEATURED VERIFIED TAILOR ATELIERS */}
      <section className="relative z-10 bg-[var(--vk-beige)]/50 backdrop-blur-[3px] border-b border-[var(--vk-border)] py-20 md:py-24">
        <div className="max-w-7xl mx-auto px-6 lg:px-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[var(--vk-gold)] mb-2.5">
                {t('home.verifiedKarigars')}
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[var(--vk-ink)]">
                {t('home.featuredAteliersTitle')}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void detectLiveLocation()}
                disabled={detectingLocation}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--vk-border)] bg-[var(--vk-surface)] text-xs font-medium text-[var(--vk-ink)] hover:border-[var(--vk-primary)] transition-colors cursor-pointer whitespace-nowrap"
              >
                {detectingLocation ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--vk-gold)]" />
                ) : (
                  <LocateFixed className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                )}
                <span>
                  {detectedLocation
                    ? `${detectedLocation.city}`
                    : t('common.nearMe')}
                </span>
              </button>
              <Link
                to="/explore"
                className="inline-flex items-center gap-2 text-sm font-medium text-[var(--vk-ink)] hover:text-[var(--vk-gold)] transition-colors whitespace-nowrap"
              >
                {t('home.viewDirectory')}
                <ArrowRight className="w-4 h-4 text-[var(--vk-gold)]" />
              </Link>
            </div>
          </div>

          {loadingShops ? (
            <AtelierGridSkeleton cards={3} columnsClassName="grid-cols-1 md:grid-cols-3" label={t('common.loading')} />
          ) : featuredShops.length === 0 ? (
            <div className="bg-[var(--vk-surface)]/92 backdrop-blur-sm border border-[var(--vk-border)] rounded-2xl p-12 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-[var(--vk-beige)] flex items-center justify-center mx-auto">
                <Scissors className="w-5 h-5 text-[var(--vk-gold)]" />
              </div>
              <h3 className="font-serif text-2xl font-medium text-[var(--vk-ink)]">
                {t('explore.emptyTitle')}
              </h3>
              <p className="text-sm text-[var(--vk-muted)] max-w-md mx-auto">
                {t('explore.emptyDesc')}
              </p>
              <Link
                to="/auth?mode=partner"
                className="inline-flex items-center gap-2 px-6 py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors"
              >
                {t('home.partnerBtn')}
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
              {featuredShops.map((shop) => (
                <Link
                  key={shop.id}
                  to={`/tailors/${shop.id}`}
                  className="group bg-[var(--vk-surface)]/92 backdrop-blur-sm rounded-xl overflow-hidden border border-[var(--vk-border)] hover:border-[var(--vk-primary)] transition-all duration-200 hover:-translate-y-0.5 flex flex-col"
                >
                  <div className="aspect-[4/3] overflow-hidden bg-[var(--vk-beige)]">
                    <MediaFrame
                      src={shop.cover_image}
                      variant={shop.banner_variant}
                      alt={shop.name}
                      className="w-full h-full transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="p-6 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-xs text-[var(--vk-muted)] mb-2">
                        <span className="truncate">
                          {shop.neighborhood} · {shop.city}
                          {typeof shop.distance_km === 'number' ? ` · ${shop.distance_km} km` : ''}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[var(--vk-ink)] font-medium tabular-nums shrink-0">
                          <Star className="w-3 h-3 fill-[var(--vk-gold)] text-[var(--vk-gold)]" />
                          {shop.review_count > 0 ? shop.rating_avg.toFixed(1) : t('explore.newAtelier')}
                        </span>
                      </div>
                      <h3 className="font-serif text-2xl font-medium text-[var(--vk-ink)] group-hover:text-[var(--vk-gold)] transition-colors mb-1.5">
                        {shop.name}
                      </h3>
                      <p className="text-sm text-[var(--vk-muted)] leading-relaxed line-clamp-2 mb-3">
                        {shop.tagline}
                      </p>
                      <p className="text-xs text-[var(--vk-emerald)] font-medium mb-4">
                        {shop.services.slice(0, 3).map((sv) => translateCategory(sv.garment_category, t)).join(' · ')}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[var(--vk-border)] flex items-center justify-between text-xs">
                      <span className="text-[var(--vk-muted)]">
                        {t('common.startingFrom')}{' '}
                        <strong className="text-[var(--vk-ink)] font-semibold tabular-nums">
                          ₹{shop.starting_price}
                        </strong>
                      </span>
                      <span className="text-[var(--vk-gold)] font-semibold inline-flex items-center gap-1">
                        {t('explore.viewProfile')} <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}

          {/* LIVE REAL TAILORING SHOPS FROM GOOGLE MAPS NEAR SELECTED/DETECTED LOCATION */}
          {!loadingReal && realPlaces.length > 0 && (
            <div className="mt-12 pt-10 border-t border-[var(--vk-border)] space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[var(--vk-gold)]">
                    {t('explore.liveRealEyebrow', 'Live Tailoring Directory · Google Places')}
                  </p>
                  <h3 className="font-serif text-2xl sm:text-3xl font-medium text-[var(--vk-ink)] mt-0.5">
                    {selectedCity !== 'All'
                      ? t('explore.liveRealTitleCity', {
                          city: selectedCity,
                          defaultValue: `Real Tailoring Shops Around ${selectedCity}`,
                        })
                      : t('explore.liveRealTitleIndia', 'Real Tailoring Shops Nearby')}
                  </h3>
                </div>
                <span className="text-[10px] text-[var(--vk-muted)] font-medium px-2.5 py-1 rounded bg-[var(--vk-surface)] border border-[var(--vk-border)]">
                  Powered by Google
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {realPlaces.slice(0, 3).map((place) => (
                  <div
                    key={place.placeId}
                    className="bg-[var(--vk-surface)]/92 backdrop-blur-sm rounded-xl border border-[var(--vk-border)] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[var(--vk-gold)] font-semibold">
                          {t('explore.liveShopBadge', 'Google Maps Shop')}
                        </span>
                        {place.rating && (
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--vk-ink)] tabular-nums">
                            <Star className="w-3 h-3 fill-[var(--vk-gold)] text-[var(--vk-gold)]" />
                            {place.rating.toFixed(1)} ({place.userRatingCount})
                          </span>
                        )}
                      </div>
                      <h4 className="font-serif text-xl font-medium text-[var(--vk-ink)] leading-snug">
                        {place.name}
                      </h4>
                      <p className="text-xs text-[var(--vk-muted)] line-clamp-2">{place.address || place.shortAddress}</p>
                    </div>
                    <div className="pt-3 border-t border-[var(--vk-border)] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {place.directionsUri && (
                          <a
                            href={place.directionsUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 rounded-lg border border-[var(--vk-border)] text-[var(--vk-ink)] hover:border-[var(--vk-primary)]"
                            title={t('shop.directionsBtn')}
                          >
                            <Navigation className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                          </a>
                        )}
                        {place.googleMapsUri && (
                          <a
                            href={place.googleMapsUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 rounded-lg border border-[var(--vk-border)] text-[var(--vk-ink)] hover:border-[var(--vk-primary)]"
                            title="Google Maps"
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                          </a>
                        )}
                      </div>
                      <Link
                        to={`/order?placeId=${encodeURIComponent(place.placeId)}&placeName=${encodeURIComponent(place.name)}`}
                        className="px-3.5 py-2 text-xs font-medium bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        {t('explore.commissionPlaceBtn', 'Commission Stitching')} <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4. INTERACTIVE 5-MILESTONE BESPOKE WORKFLOW */}
      <section id="how-it-works" className="relative z-10 max-w-7xl mx-auto px-6 lg:px-10 py-20 md:py-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl space-y-2.5 bg-[var(--vk-surface)]/80 backdrop-blur-md rounded-2xl p-6 border border-[var(--vk-border)]">
            <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[var(--vk-gold)]">
              {t('home.howEyebrow')}
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[var(--vk-ink)]">
              {t('home.howTitle')}
            </h2>
            <p className="text-sm text-[var(--vk-muted)] leading-relaxed">
              {t('home.scrollHint')}
            </p>
          </div>
          <Link
            to="/order"
            className="inline-flex items-center gap-2 px-6 py-3.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors whitespace-nowrap self-start md:self-auto"
          >
            {t('home.ctaStartOrder')}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Interactive Step Rail */}
          <div className="lg:col-span-5 flex flex-col gap-2.5">
            {HOW_IT_WORKS_STEPS.map((step, idx) => {
              const active = idx === activeProcessStep;
              return (
                <button
                  key={step.num}
                  type="button"
                  onClick={() => setActiveProcessStep(idx)}
                  className={`w-full text-left px-5 py-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-4 ${
                    active
                      ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] border-[var(--vk-primary)] shadow-[var(--vk-shadow)]'
                      : 'bg-[var(--vk-surface)]/88 backdrop-blur-sm text-[var(--vk-ink)] border-[var(--vk-border)] hover:border-[var(--vk-primary)]/50'
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="font-mono text-xs font-semibold tabular-nums text-[var(--vk-gold)]">
                      {step.num}
                    </span>
                    <span className="font-serif text-xl font-medium truncate">{t(step.titleKey)}</span>
                  </div>
                  <ArrowRight className={`w-4 h-4 shrink-0 ${active ? 'opacity-100' : 'opacity-40'}`} />
                </button>
              );
            })}
          </div>

          {/* Focused Spotlight Stage */}
          <div className="lg:col-span-7 bg-[var(--vk-surface)]/92 backdrop-blur-md border border-[var(--vk-border)] rounded-2xl p-8 md:p-10 flex flex-col justify-between space-y-8 shadow-[var(--vk-shadow)]">
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[var(--vk-gold)]">
                  {t('home.processStepBadge', { num: spotlightStep.num })}
                </span>
                <div className="w-10 h-10 rounded-xl bg-[var(--vk-beige)] border border-[var(--vk-border)] flex items-center justify-center text-[var(--vk-ink)]">
                  <SpotlightIcon className="w-5 h-5 text-[var(--vk-gold)]" />
                </div>
              </div>

              <h3 className="font-serif text-3xl sm:text-4xl font-medium text-[var(--vk-ink)]">
                {t(spotlightStep.titleKey)}
              </h3>

              <p className="text-sm sm:text-base text-[var(--vk-muted)] leading-relaxed max-w-xl">
                {t(spotlightStep.descKey)}
              </p>
            </div>

            <div className="pt-6 border-t border-[var(--vk-border)] flex flex-wrap items-center justify-between gap-4">
              <Link
                to={spotlightStep.ctaTo}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors"
              >
                <span>{t(spotlightStep.ctaKey)}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>

              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setActiveProcessStep((s) => (s - 1 + HOW_IT_WORKS_STEPS.length) % HOW_IT_WORKS_STEPS.length)
                  }
                  className="px-3 py-1.5 rounded-lg border border-[var(--vk-border)] text-[var(--vk-ink)] hover:border-[var(--vk-primary)] cursor-pointer"
                >
                  {t('common.previous')}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveProcessStep((s) => (s + 1) % HOW_IT_WORKS_STEPS.length)}
                  className="px-3 py-1.5 rounded-lg border border-[var(--vk-border)] text-[var(--vk-ink)] hover:border-[var(--vk-primary)] cursor-pointer"
                >
                  {t('common.next')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. ATELIER STANDARD & VERIFIED PATRON REVIEWS */}
      <section className="relative z-10 max-w-7xl mx-auto px-6 lg:px-10 py-10 md:py-16 space-y-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-[var(--vk-border)] bg-[var(--vk-surface)]/85 shadow-[var(--vk-shadow)]">
              <AtelierVisual variant="measurement" className="w-full h-full" label="Bespoke stitching precision" />
            </div>
          </div>

          <div className="lg:col-span-7 space-y-8 bg-[var(--vk-surface)]/84 backdrop-blur-md rounded-2xl p-7 sm:p-9 border border-[var(--vk-border)]">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[var(--vk-gold)] mb-2.5">
                {t('home.assuranceEyebrow')}
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[var(--vk-ink)]">
                {t('home.assuranceTitle')}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {[
                {
                  title: t('home.assurance1Title'),
                  body: t('home.assurance1Desc'),
                },
                {
                  title: t('home.assurance2Title'),
                  body: t('home.assurance2Desc'),
                },
                {
                  title: t('home.assurance3Title'),
                  body: t('home.assurance3Desc'),
                },
                {
                  title: t('home.howSteps.s4Title'),
                  body: t('home.howSteps.s4Desc'),
                },
              ].map((item) => (
                <div key={item.title} className="space-y-1.5 pt-3 border-t border-[var(--vk-border)]">
                  <div className="flex items-center gap-2 text-[var(--vk-ink)]">
                    <CheckCircle2 className="w-4 h-4 text-[var(--vk-gold)] shrink-0" />
                    <h3 className="font-medium text-sm">{item.title}</h3>
                  </div>
                  <p className="text-xs text-[var(--vk-muted)] leading-relaxed pl-6">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {featuredReviews.length > 0 && (
          <div className="pt-14 border-t border-[var(--vk-border)]">
            <div className="mb-10 inline-block bg-[var(--vk-surface)]/82 backdrop-blur-md rounded-2xl px-6 py-4 border border-[var(--vk-border)]">
              <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[var(--vk-gold)] mb-1.5">
                {t('home.patronsSay')}
              </p>
              <h2 className="font-serif text-3xl font-medium text-[var(--vk-ink)]">
                {t('home.patronsSay')}
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
              {featuredReviews.slice(0, 3).map((r) => (
                <blockquote
                  key={r.id}
                  className="bg-[var(--vk-surface)]/92 backdrop-blur-sm p-7 rounded-xl border border-[var(--vk-border)] flex flex-col justify-between space-y-6"
                >
                  <p className="font-serif text-lg leading-relaxed text-[var(--vk-ink)] italic">
                    “{r.comment}”
                  </p>
                  <footer className="pt-4 border-t border-[var(--vk-border)]">
                    <p className="text-sm font-medium text-[var(--vk-ink)]">{r.customer_name}</p>
                    <p className="text-xs text-[var(--vk-muted)] mt-0.5">
                      {r.shop_name} · {r.shop_city} · {r.rating.toFixed(1)} ★
                    </p>
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 6. PARTNER SPOTLIGHT BAND */}
      <section className="relative z-10 max-w-7xl mx-auto px-6 lg:px-10 py-14 pb-20 md:pb-24">
        <div className="bg-[#141B29]/95 dark:bg-[#161920]/95 backdrop-blur-md text-[#F8F7F2] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch border border-[var(--vk-gold)]/25 shadow-[var(--vk-shadow)]">
          <div className="lg:col-span-7 p-10 md:p-14 flex flex-col justify-center space-y-5">
            <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#D4A853]">
              {t('home.partnerEyebrow')}
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-medium leading-tight text-[#F8F7F2]">
              {t('home.partnerTitle')}
            </h2>
            <p className="text-sm sm:text-base text-[#F8F7F2]/80 max-w-xl leading-relaxed">
              {t('home.partnerDesc')}
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <Link
                to="/auth?mode=partner"
                className="inline-flex items-center gap-2.5 px-7 py-3.5 bg-[#D4A853] text-[#0E1015] text-sm font-semibold rounded-lg hover:bg-[#E1BA6D] transition-colors whitespace-nowrap"
              >
                {t('home.partnerBtn')}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/tailor-dashboard"
                className="inline-flex items-center gap-2 px-6 py-3.5 border border-[#F8F7F2]/25 text-[#F8F7F2] text-sm font-medium rounded-lg hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                {t('nav.tailorStudio')}
              </Link>
            </div>
          </div>
          <div className="lg:col-span-5 min-h-[260px]">
            <MediaFrame
              src="/images/tailor-workshop.jpg"
              alt="Master tailor stitching at sewing machine"
              className="w-full h-full min-h-[260px]"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
