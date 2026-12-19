import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Star,
  MapPin,
  Clock,
  ArrowRight,
  SlidersHorizontal,
  LocateFixed,
  List,
  Map as MapIcon,
  Navigation,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Phone,
  ExternalLink,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MediaFrame } from '../components/AtelierVisual';
import { AtelierMap } from '../components/AtelierMap';
import { IndiaCoverageMap } from '../components/IndiaCoverageMap';
import { AtelierGridSkeleton } from '../components/TailoringSkeletons';
import { AIStylistPanel } from '../components/AIStylistPanel';
import { DynamicTranslateText } from '../components/DynamicTranslateText';
import { IndiaCityCombobox } from '../components/IndiaCityCombobox';
import { useAuth } from '../context/AuthContext';
import { useRealTailors } from '../hooks/useRealTailors';
import { translateCategory, translateIndiaState } from '../i18n';
import {
  CITY_TO_STATE,
  GARMENT_CATEGORIES,
  INDIAN_STATES,
  type CategoryItem,
  type Shop,
} from '../types';
import { findIndiaCity, getCityCoordinates, normalizeIndiaStateName } from '../data/indiaLocations';

const OCCASION_OPTIONS = [
  'All',
  'Wedding Wear',
  'Ethnic Wear',
  'Western Wear',
  'Blouse',
  "Men's Wear",
  'Own Fabric',
  'Custom Designs',
];

export function ExploreTailorsPage() {
  const { t, i18n } = useTranslation();
  const {
    selectedCity,
    setSelectedCity,
    userCoords,
    setUserCoords,
    detectedLocation,
    detectingLocation,
    detectLiveLocation,
    mapsApiKey,
    subscribeShopUpdates,
    subscribePlatformUpdates,
  } = useAuth();
  const [searchParams] = useSearchParams();

  const [selectedState, setSelectedState] = useState<string>(() => {
    const paramState = normalizeIndiaStateName(searchParams.get('state'));
    if (paramState) return paramState;
    if (selectedCity !== 'All') {
      return findIndiaCity(selectedCity)?.state || CITY_TO_STATE[selectedCity] || 'All';
    }
    return 'All';
  });
  const [search, setSearch] = useState('');
  const [pincode, setPincode] = useState('');
  const [category, setCategory] = useState(searchParams.get('category') || 'All');
  const [occasion, setOccasion] = useState(searchParams.get('occasion') || 'All');
  const [maxPrice, setMaxPrice] = useState(5000);
  const [minRating, setMinRating] = useState(0);
  const [maxDistance, setMaxDistance] = useState(50);
  const [sort, setSort] = useState<'rating' | 'distance' | 'price_low'>('rating');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [mapKind, setMapKind] = useState<'india' | 'street'>('street');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [dbCategories, setDbCategories] = useState<CategoryItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [shops, setShops] = useState<Shop[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const { realPlaces, loadingReal, realSource } = useRealTailors({
    city: selectedCity,
    state: selectedState,
    userCoords,
    search,
    openNow: openNowOnly,
    lang: (i18n.language || 'en').slice(0, 2),
    mapsApiKey,
    enabled: true,
  });

  useEffect(() => {
    const occParam = searchParams.get('occasion');
    const catParam = searchParams.get('category');
    const stateParam = searchParams.get('state');
    if (occParam) setOccasion(occParam);
    if (catParam) setCategory(catParam);
    if (stateParam) setSelectedState(normalizeIndiaStateName(stateParam));
  }, [searchParams]);

  useEffect(() => {
    if (selectedCity !== 'All') {
      const resolvedState = findIndiaCity(selectedCity)?.state || CITY_TO_STATE[selectedCity];
      if (resolvedState) {
        setSelectedState(resolvedState);
      }
    }
  }, [selectedCity]);

  useEffect(() => {
    setPage(1);
  }, [selectedState, selectedCity, search, pincode, category, occasion, maxPrice, minRating, maxDistance, sort]);

  const fetchShops = useCallback(() => {
    setLoading(true);
    setError('');

    const params = new URLSearchParams();
    if (selectedState && selectedState !== 'All') params.set('state', selectedState);
    if (selectedCity && selectedCity !== 'All') params.set('city', selectedCity);
    if (search.trim()) params.set('search', search.trim());
    if (pincode.trim()) params.set('pincode', pincode.trim());
    if (category !== 'All') params.set('category', category);
    if (occasion !== 'All') params.set('occasion', occasion);
    if (maxPrice < 5000) params.set('maxPrice', String(maxPrice));
    if (minRating > 0) params.set('minRating', String(minRating));
    if (maxDistance < 50) params.set('maxDistance', String(maxDistance));
    if (userCoords) {
      params.set('lat', String(userCoords.lat));
      params.set('lng', String(userCoords.lng));
    }
    params.set('sort', sort);
    params.set('page', String(page));
    params.set('limit', '24');

    fetch(`/api/shops?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        setShops(data.shops || []);
        setTotalPages(data.totalPages || 1);
        setTotalCount(data.total || 0);
      })
      .catch(() => {
        setError(t('errors.generic'));
      })
      .finally(() => {
        setLoading(false);
      });
  }, [selectedState, selectedCity, search, pincode, category, occasion, maxPrice, minRating, maxDistance, sort, page, userCoords, t]);

  useEffect(() => {
    fetchShops();
    return subscribeShopUpdates(() => fetchShops());
  }, [fetchShops, subscribeShopUpdates]);

  useEffect(() => {
    const loadCats = () => {
      fetch('/api/categories?activeOnly=true')
        .then((r) => r.json())
        .then((d) => setDbCategories(d.categories || []))
        .catch(() => {});
    };
    loadCats();
    return subscribePlatformUpdates(() => loadCats());
  }, [subscribePlatformUpdates]);

  const categoryOptions =
    dbCategories.length > 0 ? dbCategories.map((c) => c.name) : [...GARMENT_CATEGORIES];

  const handleUseMyLocation = async () => {
    const geo = await detectLiveLocation();
    if (geo) {
      setSelectedState('All');
      setSelectedCity('All');
      setSort('distance');
      setMaxDistance(50);
    }
  };

  const activeAdvancedCount =
    (pincode.trim() ? 1 : 0) +
    (occasion !== 'All' ? 1 : 0) +
    (maxPrice < 5000 ? 1 : 0) +
    (minRating > 0 ? 1 : 0) +
    (maxDistance < 50 ? 1 : 0);

  const mapCenter =
    (selectedCity !== 'All'
      ? getCityCoordinates(selectedCity, selectedState)
      : selectedState !== 'All'
      ? getCityCoordinates(undefined, selectedState)
      : null) || { lat: 21.8, lng: 79.0 };

  return (
    <div className="bg-[var(--vk-bg)] min-h-screen py-12 md:py-16 text-[var(--vk-ink)]">
      <div className="max-w-7xl mx-auto px-6 lg:px-10 space-y-8">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[var(--vk-border)]">
          <div className="space-y-2">
            <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[var(--vk-gold)]">
              {t('explore.eyebrow')}
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[var(--vk-ink)]">
              {t('explore.title')}
            </h1>
            <p className="text-sm text-[var(--vk-muted)] max-w-xl">
              {t('explore.subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleUseMyLocation()}
              disabled={detectingLocation}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                userCoords
                  ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] border-[var(--vk-primary)]'
                  : 'bg-[var(--vk-surface)] text-[var(--vk-ink)] border-[var(--vk-border)] hover:border-[var(--vk-primary)]'
              }`}
            >
              {detectingLocation ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--vk-gold)]" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
              )}
              <span>{detectingLocation ? t('common.loading') : t('explore.useGps')}</span>
            </button>

            <select
              aria-label={t('explore.stateLabel')}
              value={selectedState}
              onChange={(e) => {
                const nextState = e.target.value;
                setSelectedState(nextState);
                setSelectedCity('All');
                if (nextState !== 'All') setUserCoords(null);
              }}
              className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-lg px-3.5 py-2 text-xs font-medium text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
            >
              {INDIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {translateIndiaState(st, t)}
                </option>
              ))}
            </select>

            <IndiaCityCombobox
              variant="compact"
              includeAllOption
              allLabel={t('explore.allCities')}
              stateFilter={selectedState}
              value={selectedCity}
              onSelect={(nextCity, cityMeta) => {
                setSelectedCity(nextCity);
                if (nextCity !== 'All') {
                  setUserCoords(null);
                  const nextSt = cityMeta?.state || findIndiaCity(nextCity)?.state || CITY_TO_STATE[nextCity];
                  if (nextSt) {
                    setSelectedState(nextSt);
                  }
                }
              }}
              ariaLabel={t('explore.cityLabel')}
              className="min-w-[180px]"
            />

            <div className="inline-flex rounded-lg border border-[var(--vk-border)] bg-[var(--vk-surface)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  viewMode === 'list' ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)]' : 'text-[var(--vk-muted)] hover:text-[var(--vk-ink)]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                {t('explore.gridView')}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  viewMode === 'map' ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)]' : 'text-[var(--vk-muted)] hover:text-[var(--vk-ink)]'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                {t('explore.mapView')}
              </button>
            </div>
          </div>
        </div>

        {/* Sleek Segmented Category Ribbon */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {['All', ...categoryOptions].map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] border-[var(--vk-primary)]'
                      : 'bg-[var(--vk-surface)] text-[var(--vk-muted)] border-[var(--vk-border)] hover:text-[var(--vk-ink)] hover:border-[var(--vk-primary)]/40'
                  }`}
                >
                  {cat === 'All' ? t('explore.allServices') : translateCategory(cat, t)}
                </button>
              );
            })}
          </div>
          <span className="text-xs font-mono tabular-nums font-medium text-[var(--vk-gold)]">
            {t('explore.matchedCount', { count: totalCount })}
          </span>
        </div>

        {/* Streamlined Search + Collapsible Advanced Filter Dock */}
        <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-6 relative">
              <Search className="w-4 h-4 text-[var(--vk-gold)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('explore.searchPlaceholder')}
                className="w-full pl-10 pr-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)] placeholder:text-[var(--vk-muted)] focus:outline-none focus:border-[var(--vk-primary)]"
              />
            </div>

            <div className="md:col-span-3">
              <select
                aria-label={t('explore.sortLabel')}
                value={sort}
                onChange={(e) => setSort(e.target.value as 'rating' | 'distance' | 'price_low')}
                className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-xs font-medium text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
              >
                <option value="rating">{t('explore.sortRating')}</option>
                <option value="distance">{t('explore.sortNearest')}</option>
                <option value="price_low">{t('explore.sortPriceLow')}</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <button
                type="button"
                onClick={() => setShowAdvancedFilters((v) => !v)}
                className="w-full inline-flex items-center justify-between px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-xs font-medium text-[var(--vk-ink)] hover:border-[var(--vk-primary)] cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                  <span>
                    {t('common.filter')}
                    {activeAdvancedCount > 0 ? ` (${activeAdvancedCount})` : ''}
                  </span>
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${showAdvancedFilters ? 'rotate-180' : ''}`}
                />
              </button>
            </div>
          </div>

          {showAdvancedFilters && (
            <div className="pt-4 border-t border-[var(--vk-border)] grid grid-cols-1 md:grid-cols-12 gap-5 items-center text-xs text-[var(--vk-muted)]">
              <div className="md:col-span-3">
                <label className="block text-[11px] font-medium mb-1">{t('auth.pincode')}</label>
                <input
                  type="text"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder={t('explore.pincodePlaceholder')}
                  className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-xs font-mono text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-[11px] font-medium mb-1">{t('explore.occasionLabel')}</label>
                <select
                  aria-label={t('explore.occasionLabel')}
                  value={occasion}
                  onChange={(e) => setOccasion(e.target.value)}
                  className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-xs text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-primary)]"
                >
                  {OCCASION_OPTIONS.map((o) => (
                    <option key={o} value={o}>
                      {o === 'All' ? t('common.all') : translateCategory(o, t)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3 space-y-1.5">
                <div className="flex justify-between">
                  <span>{t('explore.maxPriceLabel')}</span>
                  <span className="font-semibold text-[var(--vk-ink)] tabular-nums">
                    {maxPrice >= 5000 ? t('explore.anyBudget') : `₹${maxPrice}`}
                  </span>
                </div>
                <input
                  type="range"
                  min={1000}
                  max={5000}
                  step={200}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(Number(e.target.value))}
                  className="w-full accent-[var(--vk-gold)]"
                />
              </div>

              <div className="md:col-span-3 flex flex-wrap gap-2">
                {[0, 4.5, 4.8].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setMinRating(r)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                      minRating === r
                        ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] border-[var(--vk-primary)]'
                        : 'bg-[var(--vk-bg)] text-[var(--vk-ink)] border-[var(--vk-border)]'
                    }`}
                  >
                    {r === 0 ? `${t('common.all')} ★` : `${r}+ ★`}
                  </button>
                ))}
                {[50, 15, 5].map((km) => (
                  <button
                    key={km}
                    type="button"
                    onClick={() => setMaxDistance(km)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                      maxDistance === km
                        ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] border-[var(--vk-primary)]'
                        : 'bg-[var(--vk-bg)] text-[var(--vk-ink)] border-[var(--vk-border)]'
                    }`}
                  >
                    {km === 50 ? t('common.all') : `≤${km}km`}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Detected Live Location Banner */}
        {detectedLocation && (
          <div className="bg-[var(--vk-beige)] border border-[var(--vk-gold)]/45 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[var(--vk-ink)]">
              <LocateFixed className="w-4 h-4 text-[var(--vk-gold)] shrink-0" />
              <span>
                <strong>{t('common.liveLocation')}:</strong>{' '}
                {detectedLocation.formattedAddress ||
                  `${detectedLocation.locality ? `${detectedLocation.locality}, ` : ''}${detectedLocation.city}, ${detectedLocation.state}`}
                {detectedLocation.pincode ? ` (${detectedLocation.pincode})` : ''}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOpenNowOnly((v) => !v)}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                  openNowOnly
                    ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] border-[var(--vk-primary)]'
                    : 'bg-[var(--vk-surface)] text-[var(--vk-ink)] border-[var(--vk-border)]'
                }`}
              >
                {t('explore.openNowFilter', 'Open Now')}
              </button>
            </div>
          </div>
        )}

        {/* Results */}
        {error && (
          <div className="bg-[var(--vk-surface)] border border-[var(--vk-couture)]/35 rounded-xl p-6 text-sm text-[var(--vk-ink)]">
            {error}
          </div>
        )}

        {loading ? (
          <AtelierGridSkeleton cards={6} label={t('common.loading')} />
        ) : shops.length === 0 && realPlaces.length === 0 ? (
          <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-14 text-center space-y-4">
            <h3 className="font-serif text-3xl text-[var(--vk-ink)]">{t('explore.emptyTitle')}</h3>
            <p className="text-sm text-[var(--vk-muted)] max-w-md mx-auto">{t('explore.emptyDesc')}</p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedState('All');
                  setSelectedCity('All');
                  setUserCoords(null);
                  setSearch('');
                  setPincode('');
                  setCategory('All');
                  setOccasion('All');
                  setMaxPrice(5000);
                  setMinRating(0);
                  setMaxDistance(50);
                }}
                className="px-6 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors cursor-pointer"
              >
                {t('common.reset')}
              </button>
              <Link
                to="/auth?mode=partner"
                className="px-6 py-2.5 border border-[var(--vk-border)] text-[var(--vk-ink)] text-xs font-medium rounded-lg hover:border-[var(--vk-primary)] transition-colors"
              >
                {t('home.partnerBtn')}
              </Link>
            </div>
          </div>
        ) : viewMode === 'map' ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-lg border border-[var(--vk-border)] bg-[var(--vk-surface)] p-0.5">
                <button
                  type="button"
                  onClick={() => setMapKind('india')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    mapKind === 'india' ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)]' : 'text-[var(--vk-muted)]'
                  }`}
                >
                  {t('maps.craftHubs')}
                </button>
                <button
                  type="button"
                  onClick={() => setMapKind('street')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    mapKind === 'street' ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)]' : 'text-[var(--vk-muted)]'
                  }`}
                >
                  {t('maps.verifiedAteliers')}
                </button>
              </div>
              <p className="text-xs text-[var(--vk-muted)]">
                {t('maps.clickPinHint')}
              </p>
            </div>

            {mapKind === 'india' ? (
              <IndiaCoverageMap
                onSelectLocation={({ state, city }) => {
                  if (state) setSelectedState(state);
                  if (city) setSelectedCity(city);
                  else if (state) setSelectedCity('All');
                }}
              />
            ) : (
              <AtelierMap
                shops={shops}
                realPlaces={realPlaces}
                mapsApiKey={mapsApiKey}
                center={mapCenter}
                userCoords={userCoords}
                selectedState={selectedState}
                selectedCity={selectedCity}
                onSelectState={(st) => {
                  setSelectedState(st);
                  if (st === 'All') setSelectedCity('All');
                }}
                onSelectCity={(ct) => {
                  setSelectedCity(ct);
                  if (ct !== 'All' && CITY_TO_STATE[ct]) {
                    setSelectedState(CITY_TO_STATE[ct]);
                  }
                }}
              />
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {shops.map((shop) => (
                <div
                  key={shop.id}
                  className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] text-[var(--vk-gold)] font-medium">
                      {shop.neighborhood}, {shop.city}
                      {typeof shop.distance_km === 'number' ? ` · ${shop.distance_km} km` : ''}
                    </p>
                    <Link
                      to={`/tailors/${shop.id}`}
                      className="font-serif text-xl font-medium text-[var(--vk-ink)] hover:text-[var(--vk-gold)] truncate block"
                    >
                      {shop.name}
                    </Link>
                    <p className="text-xs text-[var(--vk-muted)] tabular-nums mt-0.5">
                      ★ {shop.review_count > 0 ? shop.rating_avg.toFixed(1) : t('explore.newAtelier')} · {t('common.startingFrom')} ₹{shop.starting_price}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 shrink-0">
                    <Link
                      to={`/order?shopId=${shop.id}`}
                      className="px-3 py-1.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg text-center"
                    >
                      {t('common.orderNow')}
                    </Link>
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 border border-[var(--vk-border)] text-[var(--vk-ink)] text-[11px] font-medium rounded-lg inline-flex items-center gap-1"
                    >
                      <Navigation className="w-3 h-3 text-[var(--vk-gold)]" /> {t('common.directions')}
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
              {shops.map((shop) => (
                <div
                  key={shop.id}
                  className="bg-[var(--vk-surface)] rounded-xl border border-[var(--vk-border)] hover:border-[var(--vk-primary)] transition-all duration-200 overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <Link to={`/tailors/${shop.id}`} className="block aspect-[4/3] bg-[var(--vk-beige)] overflow-hidden">
                      <MediaFrame
                        src={shop.cover_image}
                        variant={shop.banner_variant}
                        alt={shop.name}
                        className="w-full h-full hover:scale-[1.03] transition-transform duration-500"
                      />
                    </Link>
                    <div className="p-6 space-y-2.5">
                      <div className="flex items-center justify-between text-xs text-[var(--vk-muted)]">
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="w-3.5 h-3.5 text-[var(--vk-gold)] shrink-0" />
                          {shop.neighborhood}, {shop.city}
                          {shop.state ? `, ${shop.state}` : ''}
                          {typeof shop.distance_km === 'number' && ` · ${shop.distance_km} km`}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[var(--vk-ink)] font-medium tabular-nums shrink-0">
                          <Star className="w-3.5 h-3.5 fill-[var(--vk-gold)] text-[var(--vk-gold)]" />
                          {shop.review_count > 0 ? `${shop.rating_avg.toFixed(1)} (${shop.review_count})` : t('explore.newAtelier')}
                        </span>
                      </div>

                      <Link to={`/tailors/${shop.id}`} className="block">
                        <h2 className="font-serif text-2xl font-medium text-[var(--vk-ink)] hover:text-[var(--vk-gold)] transition-colors">
                          {shop.name}
                        </h2>
                      </Link>

                      <DynamicTranslateText
                        text={shop.tagline}
                        compact
                        className="text-sm text-[var(--vk-muted)] leading-relaxed line-clamp-2"
                      />

                      <p className="text-xs text-[var(--vk-emerald)] font-medium pt-1">
                        {shop.services.slice(0, 3).map((sv) => translateCategory(sv.garment_category, t)).join(' · ')}
                        {shop.is_available === 0 ? ` · ${t('shop.unavailableBadge')}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="px-6 py-4 border-t border-[var(--vk-border)] bg-[var(--vk-bg)]/60 flex items-center justify-between gap-3">
                    <div className="text-xs">
                      <p className="text-[var(--vk-muted)] inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[var(--vk-gold)]" />
                        {t('explore.daysAvg', { days: shop.turnaround_days })}
                      </p>
                      <p className="text-[var(--vk-ink)] font-semibold mt-0.5 tabular-nums">
                        {t('common.startingFrom')} ₹{shop.starting_price}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={t('shop.directionsBtn')}
                        className="p-2 text-[var(--vk-ink)] border border-[var(--vk-border)] rounded-lg hover:border-[var(--vk-primary)] transition-colors"
                      >
                        <Navigation className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                      </a>
                      <Link
                        to={`/tailors/${shop.id}`}
                        className="px-3 py-2 text-xs font-medium text-[var(--vk-ink)] border border-[var(--vk-border)] rounded-lg hover:border-[var(--vk-primary)] transition-colors whitespace-nowrap"
                      >
                        {t('explore.viewProfile')}
                      </Link>
                      <Link
                        to={`/order?shopId=${shop.id}`}
                        className="px-3.5 py-2 text-xs font-medium bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        {t('common.orderNow')} <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-4 pt-4">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-4 py-2 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-lg text-xs font-medium text-[var(--vk-ink)] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> {t('common.previous')}
                </button>
                <span className="text-xs text-[var(--vk-muted)] tabular-nums">
                  {t('common.pageOf', { page, total: totalPages })}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-4 py-2 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-lg text-xs font-medium text-[var(--vk-ink)] disabled:opacity-40 cursor-pointer"
                >
                  {t('common.next')} <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </>
        )}

        {/* LIVE GOOGLE MAPS NEARBY TAILORING SHOPS */}
        {(loadingReal || realPlaces.length > 0) && (
          <section className="pt-6 border-t border-[var(--vk-border)] space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[var(--vk-gold)] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  {t('explore.liveRealEyebrow', 'Live Tailoring Directory · Google Places')}
                </p>
                <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[var(--vk-ink)] mt-1">
                  {selectedCity !== 'All'
                    ? t('explore.liveRealTitleCity', {
                        city: selectedCity,
                        defaultValue: `Real Tailoring Shops Around ${selectedCity}`,
                      })
                    : t('explore.liveRealTitleIndia', 'Real Tailoring Shops Nearby')}
                </h2>
                <p className="text-xs text-[var(--vk-muted)] mt-1">
                  {t(
                    'explore.liveRealSubtitle',
                    'Verified live storefronts from Google Maps with direct directions, phone numbers, and VastraKart concierge commissioning.'
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOpenNowOnly((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    openNowOnly
                      ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] border-[var(--vk-primary)]'
                      : 'bg-[var(--vk-surface)] text-[var(--vk-ink)] border-[var(--vk-border)]'
                  }`}
                >
                  {t('explore.openNowFilter', 'Open Now')}
                </button>
                {realSource !== 'unconfigured' && (
                  <span className="text-[10px] text-[var(--vk-muted)] font-medium px-2 py-1 rounded bg-[var(--vk-surface)] border border-[var(--vk-border)]">
                    Powered by Google
                  </span>
                )}
              </div>
            </div>

            {loadingReal ? (
              <AtelierGridSkeleton cards={3} label={t('common.loading')} />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {realPlaces.map((place) => (
                  <div
                    key={place.placeId}
                    className="bg-[var(--vk-surface)] rounded-xl border border-[var(--vk-border)] hover:border-[var(--vk-gold)] transition-all p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="px-2 py-0.5 rounded bg-[var(--vk-beige)] border border-[var(--vk-border)] text-[var(--vk-gold)] font-semibold">
                          {t('explore.liveShopBadge', 'Google Maps Shop')}
                        </span>
                        {place.openNow !== null && place.openNow !== undefined && (
                          <span
                            className={`font-semibold ${
                              place.openNow
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {place.openNow ? t('explore.openNowBadge', 'Open Now') : t('explore.closedNowBadge', 'Closed')}
                          </span>
                        )}
                      </div>

                      <h3 className="font-serif text-xl font-medium text-[var(--vk-ink)] leading-snug">
                        {place.name}
                      </h3>

                      <p className="text-xs text-[var(--vk-muted)] flex items-start gap-1.5 leading-relaxed">
                        <MapPin className="w-3.5 h-3.5 text-[var(--vk-gold)] shrink-0 mt-0.5" />
                        <span>{place.address || place.shortAddress}</span>
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--vk-ink)] tabular-nums">
                        {place.rating ? (
                          <span className="inline-flex items-center gap-1 font-medium">
                            <Star className="w-3.5 h-3.5 fill-[var(--vk-gold)] text-[var(--vk-gold)]" />
                            {place.rating.toFixed(1)} ({place.userRatingCount})
                          </span>
                        ) : (
                          <span className="text-[var(--vk-muted)]">{place.primaryType || 'Tailor Shop'}</span>
                        )}
                        {typeof place.distance_km === 'number' && (
                          <span className="text-[var(--vk-muted)]">· {place.distance_km} km</span>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[var(--vk-border)] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {place.phone && (
                          <a
                            href={`tel:${place.phone.replace(/\s+/g, '')}`}
                            title={place.phone}
                            className="p-2 rounded-lg border border-[var(--vk-border)] text-[var(--vk-ink)] hover:border-[var(--vk-primary)]"
                          >
                            <Phone className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                          </a>
                        )}
                        {place.directionsUri && (
                          <a
                            href={place.directionsUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={t('shop.directionsBtn')}
                            className="p-2 rounded-lg border border-[var(--vk-border)] text-[var(--vk-ink)] hover:border-[var(--vk-primary)]"
                          >
                            <Navigation className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                          </a>
                        )}
                        {place.googleMapsUri && (
                          <a
                            href={place.googleMapsUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-2 rounded-lg border border-[var(--vk-border)] text-[11px] font-medium text-[var(--vk-ink)] hover:border-[var(--vk-primary)] inline-flex items-center gap-1"
                          >
                            <ExternalLink className="w-3 h-3" /> Maps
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
            )}
          </section>
        )}

        {/* AI Stylist Concierge directly inside Atelier Directory */}
        <div className="pt-4">
          <AIStylistPanel variant="editorial" defaultCategory={category} />
        </div>
      </div>
    </div>
  );
}
