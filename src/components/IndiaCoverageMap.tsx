import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Globe2, MapPin, Navigation, Scissors } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { translateIndiaState } from '../i18n';
import { IndiaCityCombobox } from './IndiaCityCombobox';
import {
  ALL_INDIA_CITIES,
  findIndiaCity,
  INDIA_STATES_META,
  INDIA_STATE_CITIES_MAP,
  MAJOR_INDIA_HUB_LOCATIONS,
  normalizeIndiaStateName,
} from '../data/indiaLocations';
import type { CoverageCity, CoverageResponse, CoverageState } from '../types';

const MAP_WIDTH = 720;
const MAP_HEIGHT = 700;
const BOUNDS = { minLng: 67.0, maxLng: 98.0, minLat: 6.8, maxLat: 36.8 };

function projectPoint(lat: number, lng: number): { x: number; y: number } {
  const x = ((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * (MAP_WIDTH - 80) + 40;
  const y = ((BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat)) * (MAP_HEIGHT - 70) + 35;
  return { x, y };
}

const INDIA_OUTLINE_COORDS: Array<[number, number]> = [
  [35.6, 74.5], [35.9, 77.2], [34.5, 79.1], [32.6, 78.6], [31.1, 79.2],
  [30.0, 80.9], [28.5, 81.2], [27.4, 84.5], [26.7, 88.1], [27.8, 88.7],
  [27.2, 89.0], [26.8, 91.8], [27.9, 94.5], [28.1, 96.9], [26.8, 95.6],
  [25.1, 94.6], [23.7, 93.3], [22.9, 92.8], [24.0, 92.1], [25.2, 89.9],
  [24.4, 88.7], [21.7, 88.9], [21.6, 87.3], [20.2, 86.6], [19.1, 84.9],
  [17.6, 83.3], [15.8, 81.0], [13.8, 80.3], [11.5, 79.8], [9.3, 79.3],
  [8.1, 77.5], [9.8, 76.2], [12.4, 75.0], [15.4, 73.8], [18.9, 72.8],
  [20.6, 72.9], [21.7, 72.1], [20.8, 70.4], [22.4, 68.9], [23.7, 68.5],
  [24.5, 70.9], [26.8, 70.1], [28.8, 72.7], [31.2, 74.5], [32.9, 74.1],
  [34.3, 73.6], [35.6, 74.5],
];

// Pan-India regional polygons using GeoNames official Indian state & UT names
const INDIA_STATE_REGIONS: Array<{
  state: string;
  labelLat: number;
  labelLng: number;
  points: Array<[number, number]>;
}> = [
  { state: 'Jammu and Kashmir', labelLat: 33.8, labelLng: 74.9, points: [[35.4, 73.8], [34.9, 76.1], [32.8, 75.8], [32.9, 74.1]] },
  { state: 'Ladakh', labelLat: 34.4, labelLng: 77.6, points: [[35.9, 75.9], [34.5, 79.1], [32.9, 78.6], [33.5, 76.0]] },
  { state: 'Himachal Pradesh', labelLat: 31.9, labelLng: 77.2, points: [[33.0, 75.8], [32.5, 78.6], [30.9, 78.2], [31.1, 76.0]] },
  { state: 'Uttarakhand', labelLat: 30.1, labelLng: 79.1, points: [[31.2, 77.9], [30.1, 80.9], [28.8, 80.1], [29.7, 77.8]] },
  { state: 'Punjab', labelLat: 31.0, labelLng: 75.4, points: [[32.4, 74.6], [31.5, 76.6], [29.8, 76.1], [30.1, 74.0]] },
  { state: 'Haryana', labelLat: 29.1, labelLng: 76.3, points: [[30.6, 76.3], [29.9, 77.6], [27.9, 77.4], [28.4, 75.1]] },
  { state: 'Delhi', labelLat: 28.65, labelLng: 77.2, points: [[28.9, 76.8], [28.9, 77.4], [28.4, 77.4], [28.4, 76.8]] },
  { state: 'Rajasthan', labelLat: 26.8, labelLng: 73.6, points: [[29.8, 73.8], [29.1, 76.4], [26.8, 77.6], [23.8, 74.7], [24.6, 70.9], [26.9, 70.2]] },
  { state: 'Uttar Pradesh', labelLat: 26.9, labelLng: 80.8, points: [[29.8, 77.7], [28.4, 81.2], [27.4, 84.1], [24.5, 83.4], [24.8, 78.2], [27.2, 77.6]] },
  { state: 'Bihar', labelLat: 25.6, labelLng: 85.6, points: [[27.4, 84.1], [26.7, 87.9], [24.4, 87.5], [24.5, 83.5]] },
  { state: 'Jharkhand', labelLat: 23.6, labelLng: 85.4, points: [[24.5, 83.6], [24.5, 87.3], [22.2, 86.7], [22.3, 83.8]] },
  { state: 'West Bengal', labelLat: 23.3, labelLng: 87.8, points: [[27.1, 88.0], [26.6, 89.8], [24.4, 88.8], [21.7, 88.9], [21.8, 87.2], [23.7, 86.4]] },
  { state: 'Sikkim', labelLat: 27.5, labelLng: 88.5, points: [[28.0, 88.1], [28.0, 88.9], [27.1, 88.9], [27.1, 88.1]] },
  { state: 'Arunachal Pradesh', labelLat: 28.1, labelLng: 94.5, points: [[28.9, 91.6], [28.2, 97.1], [26.9, 95.6], [27.3, 91.8]] },
  { state: 'Assam', labelLat: 26.2, labelLng: 92.6, points: [[27.1, 89.9], [27.5, 95.7], [25.6, 94.6], [24.9, 92.4], [26.0, 89.9]] },
  { state: 'Meghalaya', labelLat: 25.5, labelLng: 91.3, points: [[26.0, 90.0], [25.9, 92.5], [25.1, 92.4], [25.2, 90.0]] },
  { state: 'Nagaland', labelLat: 26.0, labelLng: 94.6, points: [[26.8, 94.0], [26.8, 95.3], [25.4, 94.9], [25.5, 93.7]] },
  { state: 'Manipur', labelLat: 24.7, labelLng: 93.9, points: [[25.5, 93.4], [25.5, 94.7], [23.9, 94.3], [24.1, 93.1]] },
  { state: 'Mizoram', labelLat: 23.3, labelLng: 92.9, points: [[24.4, 92.3], [24.2, 93.4], [22.1, 93.1], [22.3, 92.4]] },
  { state: 'Tripura', labelLat: 23.7, labelLng: 91.7, points: [[24.4, 91.3], [24.4, 92.3], [23.0, 92.0], [23.1, 91.2]] },
  { state: 'Gujarat', labelLat: 22.6, labelLng: 71.5, points: [[24.5, 70.9], [24.2, 74.4], [21.0, 73.5], [20.7, 72.7], [21.5, 72.0], [20.8, 70.4], [22.4, 68.9], [23.7, 68.6]] },
  { state: 'Madhya Pradesh', labelLat: 23.3, labelLng: 77.6, points: [[26.5, 77.6], [24.6, 82.4], [21.9, 80.5], [21.4, 74.5], [24.2, 74.6]] },
  { state: 'Chhattisgarh', labelLat: 21.4, labelLng: 82.1, points: [[24.1, 81.2], [23.6, 84.0], [18.5, 81.9], [20.0, 80.5], [22.0, 80.8]] },
  { state: 'Odisha', labelLat: 20.4, labelLng: 84.6, points: [[22.2, 83.6], [21.7, 87.2], [19.2, 85.0], [18.0, 82.0], [20.2, 82.4]] },
  { state: 'Maharashtra', labelLat: 19.3, labelLng: 75.8, points: [[21.4, 73.0], [21.6, 80.5], [18.5, 80.2], [16.2, 74.2], [16.0, 73.5], [19.0, 72.8]] },
  { state: 'Goa', labelLat: 15.3, labelLng: 74.0, points: [[15.8, 73.6], [15.8, 74.4], [14.9, 74.4], [14.9, 73.7]] },
  { state: 'Telangana', labelLat: 17.8, labelLng: 79.0, points: [[19.5, 77.8], [18.6, 80.6], [16.3, 80.0], [16.0, 77.3]] },
  { state: 'Andhra Pradesh', labelLat: 15.6, labelLng: 79.6, points: [[18.5, 83.8], [16.3, 81.6], [13.5, 80.2], [13.9, 77.5], [16.0, 77.3], [16.4, 80.1]] },
  { state: 'Karnataka', labelLat: 14.8, labelLng: 76.2, points: [[17.8, 74.2], [17.4, 77.5], [13.0, 78.2], [11.9, 76.4], [12.7, 74.9], [15.5, 73.9]] },
  { state: 'Tamil Nadu', labelLat: 11.1, labelLng: 78.7, points: [[13.4, 78.2], [13.4, 80.3], [9.4, 79.2], [8.1, 77.5], [11.2, 76.7]] },
  { state: 'Kerala', labelLat: 10.4, labelLng: 76.4, points: [[12.4, 75.0], [11.5, 76.5], [8.2, 77.4], [9.8, 76.2]] },
];

const ALWAYS_LABELED_HUBS = new Set([
  'Mumbai', 'Delhi', 'Bengaluru', 'Hyderabad', 'Chennai', 'Kolkata', 'Jaipur',
  'Ahmedabad', 'Lucknow', 'Kochi', 'Guwahati', 'Chandigarh', 'Bhubaneswar', 'Bhopal', 'Patna',
]);

interface IndiaCoverageMapProps {
  onSelectLocation?: (filter: { state?: string; city?: string }) => void;
  compact?: boolean;
}

export function IndiaCoverageMap({ onSelectLocation, compact = false }: IndiaCoverageMapProps) {
  const { t } = useTranslation();
  const { subscribeShopUpdates } = useAuth();
  const [coverage, setCoverage] = useState<CoverageResponse>({
    totalAteliers: 0,
    statesCovered: 0,
    citiesCovered: 0,
    states: [],
    cities: [],
  });
  const [loading, setLoading] = useState(true);
  const [hoveredState, setHoveredState] = useState<string | null>(null);
  const [hoveredCity, setHoveredCity] = useState<string | null>(null);
  const [selectedState, setSelectedState] = useState<string | null>(null);
  const [selectedCity, setSelectedCity] = useState<string | null>(null);

  const loadCoverage = useCallback(() => {
    fetch('/api/coverage')
      .then((r) => r.json())
      .then((data: CoverageResponse) => {
        setCoverage(data);
        if (data.states?.length > 0 && !selectedState) {
          setSelectedState(normalizeIndiaStateName(data.states[0].state));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [selectedState]);

  useEffect(() => {
    loadCoverage();
    return subscribeShopUpdates(() => loadCoverage());
  }, [loadCoverage, subscribeShopUpdates]);

  const activeStateMap = useMemo(() => {
    const map: Record<string, CoverageState> = {};
    for (const s of coverage.states) {
      const normKey = normalizeIndiaStateName(s.state).toLowerCase();
      map[s.state.toLowerCase()] = s;
      map[normKey] = s;
    }
    return map;
  }, [coverage.states]);

  const activeCityMap = useMemo(() => {
    const map: Record<string, CoverageCity> = {};
    for (const c of coverage.cities) {
      map[c.city.toLowerCase()] = c;
    }
    return map;
  }, [coverage.cities]);

  const outlineD = useMemo(() => {
    return (
      INDIA_OUTLINE_COORDS.map(([lat, lng], idx) => {
        const pt = projectPoint(lat, lng);
        return `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
      }).join(' ') + ' Z'
    );
  }, []);

  const statePolygons = useMemo(() => {
    return INDIA_STATE_REGIONS.map((reg) => {
      const pathD =
        reg.points
          .map(([lat, lng], idx) => {
            const pt = projectPoint(lat, lng);
            return `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
          })
          .join(' ') + ' Z';
      const centerPt = projectPoint(reg.labelLat, reg.labelLng);
      return { ...reg, pathD, centerPt };
    });
  }, []);

  const inspectedStateName = hoveredState || selectedState;
  const inspectedStateStats = inspectedStateName ? activeStateMap[inspectedStateName.toLowerCase()] : undefined;
  const inspectedCityStats = selectedCity ? activeCityMap[selectedCity.toLowerCase()] : undefined;
  const selectedCityGeo = useMemo(
    () => (selectedCity ? findIndiaCity(selectedCity, selectedState) : null),
    [selectedCity, selectedState]
  );
  const inspectedStateDirectoryCities = useMemo(() => {
    if (!inspectedStateName) return [];
    const norm = normalizeIndiaStateName(inspectedStateName);
    return INDIA_STATE_CITIES_MAP[norm] || [];
  }, [inspectedStateName]);

  return (
    <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl overflow-hidden">
      {/* Header Bar */}
      <div className="px-6 py-4 bg-[var(--vk-bg)] border-b border-[var(--vk-border)] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Globe2 className="w-4 h-4 text-[var(--vk-gold)]" />
          <div>
            <p className="text-xs font-semibold tracking-wider text-[var(--vk-ink)]">
              {t('maps.liveCoverageTitle')}
            </p>
            <p className="text-xs text-[var(--vk-muted)] tabular-nums">
              {loading
                ? t('maps.syncingCoverage')
                : `${t('maps.coverageSummary', {
                    ateliers: coverage.totalAteliers,
                    states: coverage.statesCovered,
                    cities: coverage.citiesCovered,
                  })} · ${t('explore.panIndiaIndexedSummary', {
                    cities: ALL_INDIA_CITIES.length,
                    states: INDIA_STATES_META.length,
                  })}`}
            </p>
          </div>
        </div>
        <Link
          to="/explore"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--vk-ink)] hover:text-[var(--vk-gold)] transition-colors whitespace-nowrap"
        >
          {t('maps.openDiscovery')} <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* SVG Map Canvas */}
        <div className="lg:col-span-7 bg-[var(--vk-beige)] relative p-4 sm:p-6 flex items-center justify-center border-b lg:border-b-0 lg:border-r border-[var(--vk-border)]">
          <svg
            viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
            className={`w-full ${compact ? 'max-h-[420px]' : 'max-h-[520px]'} h-auto select-none`}
            role="img"
            aria-label="Interactive India Service Coverage Map"
          >
            {/* Base India Silhouette */}
            <path
              d={outlineD}
              fill="var(--vk-surface)"
              fillOpacity={0.85}
              stroke="var(--vk-gold)"
              strokeOpacity={0.45}
              strokeWidth={2}
              strokeLinejoin="round"
            />

            {/* Interactive State Regions */}
            {statePolygons.map((reg) => {
              const liveState = activeStateMap[reg.state.toLowerCase()];
              const hasService = Boolean(liveState && liveState.shopCount > 0);
              const isSelected = selectedState?.toLowerCase() === reg.state.toLowerCase();
              const isHovered = hoveredState?.toLowerCase() === reg.state.toLowerCase();

              return (
                <g
                  key={reg.state}
                  onMouseEnter={() => setHoveredState(reg.state)}
                  onMouseLeave={() => setHoveredState(null)}
                  onClick={() => {
                    setSelectedState(reg.state);
                    setSelectedCity(null);
                    if (hasService && onSelectLocation) {
                      onSelectLocation({ state: reg.state });
                    }
                  }}
                  className="cursor-pointer transition-all"
                >
                  <path
                    d={reg.pathD}
                    fill={
                      hasService
                        ? 'var(--vk-gold)'
                        : 'var(--vk-beige)'
                    }
                    fillOpacity={hasService ? (isSelected || isHovered ? 0.36 : 0.2) : (isSelected || isHovered ? 0.65 : 0.4)}
                    stroke={hasService ? 'var(--vk-gold)' : 'var(--vk-muted)'}
                    strokeOpacity={hasService ? 0.7 : 0.35}
                    strokeWidth={isSelected || isHovered ? 1.8 : 1}
                    strokeLinejoin="round"
                  />
                  {hasService && (
                    <text
                      x={reg.centerPt.x}
                      y={reg.centerPt.y}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="var(--vk-ink)"
                      stroke="var(--vk-surface)"
                      strokeWidth={2.5}
                      paintOrder="stroke"
                    >
                      {liveState.shopCount}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Pan-India Hub Nodes (Major Capitals + Active Cities + Selected City) */}
            {MAJOR_INDIA_HUB_LOCATIONS.map((hub) => {
              const pt = projectPoint(hub.lat, hub.lng);
              const liveCity = activeCityMap[hub.name.toLowerCase()];
              const isActive = Boolean(liveCity && liveCity.shopCount > 0);
              const isCitySelected = selectedCity?.toLowerCase() === hub.name.toLowerCase();
              const isHovered = hoveredCity?.toLowerCase() === hub.name.toLowerCase();
              const showText = isActive || isCitySelected || isHovered || ALWAYS_LABELED_HUBS.has(hub.name);

              return (
                <g
                  key={`${hub.stateCode}-${hub.name}`}
                  transform={`translate(${pt.x}, ${pt.y})`}
                  onMouseEnter={() => setHoveredCity(hub.name)}
                  onMouseLeave={() => setHoveredCity(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedCity(hub.name);
                    setSelectedState(hub.state);
                    if (isActive && onSelectLocation) {
                      onSelectLocation({ state: hub.state, city: hub.name });
                    }
                  }}
                  className="cursor-pointer"
                >
                  {(isActive || isCitySelected) && (
                    <circle r={isCitySelected ? 13 : 9} fill="var(--vk-gold)" fillOpacity={0.22} />
                  )}
                  <circle
                    r={isCitySelected ? 6.5 : isActive ? 5.2 : 2.8}
                    fill={isCitySelected ? 'var(--vk-gold)' : isActive ? 'var(--vk-primary)' : 'var(--vk-muted)'}
                    fillOpacity={isActive || isCitySelected ? 1 : 0.7}
                    stroke="var(--vk-surface)"
                    strokeWidth={isActive || isCitySelected ? 2 : 1}
                  />
                  {showText && (
                    <text
                      x={pt.x > 520 ? -7 : 7}
                      y={3}
                      textAnchor={pt.x > 520 ? 'end' : 'start'}
                      fontSize={isActive || isCitySelected ? '10' : '8'}
                      fontWeight={isActive || isCitySelected ? '700' : '500'}
                      fill={isActive || isCitySelected ? 'var(--vk-ink)' : 'var(--vk-muted)'}
                      stroke="var(--vk-surface)"
                      strokeWidth={2.5}
                      paintOrder="stroke"
                    >
                      {hub.name}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Selected custom city pin if not already in MAJOR_INDIA_HUB_LOCATIONS */}
            {selectedCityGeo && !selectedCityGeo.isMajorHub && (() => {
              const pt = projectPoint(selectedCityGeo.lat, selectedCityGeo.lng);
              return (
                <g transform={`translate(${pt.x}, ${pt.y})`}>
                  <circle r={12} fill="var(--vk-gold)" fillOpacity={0.25} />
                  <circle r={6} fill="var(--vk-gold)" stroke="var(--vk-surface)" strokeWidth={2} />
                  <text
                    x={pt.x > 520 ? -8 : 8}
                    y={3}
                    textAnchor={pt.x > 520 ? 'end' : 'start'}
                    fontSize="10.5"
                    fontWeight="700"
                    fill="var(--vk-ink)"
                    stroke="var(--vk-surface)"
                    strokeWidth={2.8}
                    paintOrder="stroke"
                  >
                    {selectedCityGeo.name}
                  </text>
                </g>
              );
            })()}
          </svg>

          {/* Map Legend */}
          <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 bg-[var(--vk-surface)]/95 border border-[var(--vk-border)] rounded-lg px-3.5 py-2 text-[11px] text-[var(--vk-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--vk-primary)] inline-block" /> {t('maps.legendLive')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--vk-gold)] inline-block" /> {t('maps.legendSelectedHub')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--vk-muted)] inline-block" /> {t('maps.legendExpanding')}
            </span>
          </div>
        </div>

        {/* Live Inspector Panel + Search Any City Across All 36 States/UTs */}
        <div className="lg:col-span-5 p-6 flex flex-col justify-between gap-5 bg-[var(--vk-surface)]">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold tracking-wider uppercase text-[var(--vk-gold)]">
                {t('maps.inspectAnyCityLabel')}
              </p>
              <IndiaCityCombobox
                variant="compact"
                value={selectedCity || ''}
                placeholder={t('explore.searchCityPlaceholder')}
                onSelect={(nextCity, cityMeta) => {
                  setSelectedCity(nextCity);
                  if (cityMeta?.state) setSelectedState(cityMeta.state);
                }}
              />
            </div>

            {inspectedCityStats ? (
              <div className="space-y-4">
                <div>
                  <p className="text-[11px] font-semibold tracking-wider text-[var(--vk-gold)]">
                    {translateIndiaState(normalizeIndiaStateName(inspectedCityStats.state), t)} · {t('maps.cityHub')}
                  </p>
                  <div className="flex items-baseline justify-between gap-2 mt-0.5">
                    <h3 className="font-serif text-2xl font-medium text-[var(--vk-ink)]">
                      {inspectedCityStats.city}
                    </h3>
                    <span className="text-[11px] font-mono text-[var(--vk-muted)] tabular-nums">
                      {inspectedCityStats.lat.toFixed(4)}°N, {inspectedCityStats.lng.toFixed(4)}°E
                    </span>
                  </div>
                  <p className="text-xs text-[var(--vk-muted)] mt-1 tabular-nums">
                    {t('maps.atelierCount', { count: inspectedCityStats.shopCount })} · {t('common.startingFrom')} ₹
                    {inspectedCityStats.minPrice}
                  </p>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {inspectedCityStats.shops.map((sh) => (
                    <Link
                      key={sh.id}
                      to={`/tailors/${sh.id}`}
                      className="block p-3.5 rounded-lg bg-[var(--vk-bg)] border border-[var(--vk-border)] hover:border-[var(--vk-gold)] transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium text-sm text-[var(--vk-ink)]">{sh.name}</p>
                        <span className="text-xs font-semibold text-[var(--vk-gold)] tabular-nums">
                          ₹{sh.starting_price}+
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--vk-muted)] mt-0.5">{sh.neighborhood}</p>
                    </Link>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/explore?state=${encodeURIComponent(inspectedCityStats.state)}`}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-md hover:bg-[var(--vk-primary-hover)] transition-colors whitespace-nowrap"
                  >
                    {t('maps.exploreCityAteliers', { city: inspectedCityStats.city })} <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${inspectedCityStats.lat},${inspectedCityStats.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-[var(--vk-border)] text-xs font-medium text-[var(--vk-ink)] rounded-md hover:border-[var(--vk-gold)]"
                  >
                    <Navigation className="w-3 h-3 text-[var(--vk-gold)]" /> {t('maps.routeBtn')}
                  </a>
                </div>
              </div>
            ) : selectedCityGeo ? (
              <div className="space-y-4">
                <div>
                  <p className="text-[11px] font-semibold tracking-wider text-[var(--vk-gold)]">
                    {translateIndiaState(selectedCityGeo.state, t)} · {selectedCityGeo.stateCode}
                  </p>
                  <div className="flex items-baseline justify-between gap-2 mt-0.5">
                    <h3 className="font-serif text-2xl font-medium text-[var(--vk-ink)]">
                      {selectedCityGeo.name}
                    </h3>
                    <span className="text-[11px] font-mono text-[var(--vk-muted)] tabular-nums">
                      {selectedCityGeo.lat.toFixed(4)}°N, {selectedCityGeo.lng.toFixed(4)}°E
                    </span>
                  </div>
                  <p className="text-xs text-[var(--vk-muted)] mt-2 leading-relaxed">
                    {t('maps.standbyCityDesc', {
                      city: selectedCityGeo.name,
                      state: translateIndiaState(selectedCityGeo.state, t),
                    })}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/auth?mode=partner`}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-md hover:bg-[var(--vk-primary-hover)] whitespace-nowrap"
                  >
                    {t('maps.registerAtelierHere')}
                  </Link>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${selectedCityGeo.lat},${selectedCityGeo.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-[var(--vk-border)] text-xs font-medium text-[var(--vk-ink)] rounded-md hover:border-[var(--vk-gold)]"
                  >
                    <Navigation className="w-3 h-3 text-[var(--vk-gold)]" /> {t('maps.routeBtn')}
                  </a>
                </div>
              </div>
            ) : inspectedStateStats ? (
              <div className="space-y-4">
                <div>
                  <p className="text-[11px] font-semibold tracking-wider text-[var(--vk-gold)]">
                    {t('maps.stateCoverage')} · {inspectedStateDirectoryCities.length} Cities
                  </p>
                  <h3 className="font-serif text-2xl font-medium text-[var(--vk-ink)] mt-0.5">
                    {translateIndiaState(normalizeIndiaStateName(inspectedStateStats.state), t)}
                  </h3>
                  <p className="text-xs text-[var(--vk-muted)] mt-1 tabular-nums">
                    {t('maps.atelierCount', { count: inspectedStateStats.shopCount })} · {t('common.startingFrom')} ₹
                    {inspectedStateStats.minPrice}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {inspectedStateStats.cities.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSelectedCity(c)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[var(--vk-bg)] border border-[var(--vk-border)] text-xs font-medium text-[var(--vk-ink)] hover:border-[var(--vk-gold)] cursor-pointer transition-colors"
                    >
                      <MapPin className="w-3 h-3 text-[var(--vk-gold)]" /> {c}
                    </button>
                  ))}
                </div>
                <Link
                  to={`/explore?state=${encodeURIComponent(inspectedStateStats.state)}`}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-md hover:bg-[var(--vk-primary-hover)] transition-colors whitespace-nowrap"
                >
                  {t('maps.browseState', { state: translateIndiaState(normalizeIndiaStateName(inspectedStateStats.state), t) })}{' '}
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : (
              <div className="py-4 space-y-3">
                <Scissors className="w-6 h-6 text-[var(--vk-gold)]" />
                <h3 className="font-serif text-xl font-medium text-[var(--vk-ink)]">
                  {inspectedStateName
                    ? t('maps.noStateAteliersYet', { state: translateIndiaState(inspectedStateName, t) })
                    : coverage.totalAteliers === 0
                    ? t('maps.awaitingFirstAteliers')
                    : t('maps.selectActiveStateOrCity')}
                </h3>
                {inspectedStateDirectoryCities.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                    {inspectedStateDirectoryCities.slice(0, 12).map((cityName) => (
                      <button
                        key={cityName}
                        type="button"
                        onClick={() => setSelectedCity(cityName)}
                        className="px-2.5 py-1 rounded bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[11px] text-[var(--vk-ink)] hover:border-[var(--vk-gold)] cursor-pointer"
                      >
                        {cityName}
                      </button>
                    ))}
                  </div>
                )}
                <p className="text-xs text-[var(--vk-muted)] leading-relaxed">
                  {coverage.totalAteliers === 0 ? t('maps.emptyCoverageDesc') : t('maps.inspectCoverageDesc')}
                </p>
                <Link
                  to="/auth?mode=partner"
                  className="inline-flex items-center gap-1.5 px-4 py-2 border border-[var(--vk-border)] text-[var(--vk-ink)] text-xs font-medium rounded-md hover:border-[var(--vk-gold)] transition-colors whitespace-nowrap"
                >
                  {t('maps.registerAtelierHere')}
                </Link>
              </div>
            )}
          </div>

          {/* Active States Summary Grid */}
          {coverage.states.length > 0 && (
            <div className="pt-4 border-t border-[var(--vk-border)] space-y-2">
              <p className="text-[11px] font-semibold tracking-wider text-[var(--vk-gold)]">
                {t('maps.activeStatesHeading')} (<span className="tabular-nums">{coverage.states.length}</span>)
              </p>
              <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
                {coverage.states.map((st) => (
                  <button
                    key={st.state}
                    type="button"
                    onClick={() => {
                      setSelectedState(st.state);
                      setSelectedCity(null);
                    }}
                    className={`p-2.5 rounded-md border text-left text-xs transition-colors cursor-pointer ${
                      selectedState === st.state
                        ? 'bg-[var(--vk-beige)] border-[var(--vk-gold)]'
                        : 'bg-[var(--vk-bg)] border-[var(--vk-border)] hover:border-[var(--vk-gold)]'
                    }`}
                  >
                    <p className="font-medium text-[var(--vk-ink)] truncate">{translateIndiaState(st.state, t)}</p>
                    <p className="text-[11px] text-[var(--vk-gold)] tabular-nums">
                      {t('maps.atelierCount', { count: st.shopCount })}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
