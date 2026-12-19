import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  APIProvider,
  Map as GoogleMapView,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { Navigation, Star, MapPin, Globe2, Clock, Scissors, ArrowRight, Compass, ExternalLink } from 'lucide-react';
import { translateIndiaState } from '../i18n';
import { IndiaCityCombobox } from './IndiaCityCombobox';
import { CITY_TO_STATE, type RealTailorPlace, type Shop } from '../types';
import { INDIA_STATES_META, MAJOR_INDIA_HUB_LOCATIONS, normalizeIndiaStateName } from '../data/indiaLocations';

interface AtelierMapProps {
  shops: Shop[];
  realPlaces?: RealTailorPlace[];
  mapsApiKey: string;
  center: { lat: number; lng: number };
  userCoords?: { lat: number; lng: number } | null;
  selectedState?: string;
  selectedCity?: string;
  onSelectCity?: (city: string) => void;
  onSelectState?: (state: string) => void;
  onSelectRealPlace?: (place: RealTailorPlace) => void;
}

// Geo-projection across India bounds: lng [67.0 .. 98.0], lat [6.8 .. 36.8]
const MAP_BOUNDS = {
  minLng: 67.0,
  maxLng: 98.0,
  minLat: 6.8,
  maxLat: 36.8,
  width: 720,
  height: 700,
};

function projectIndiaPoint(lat: number, lng: number): { x: number; y: number } {
  const x = ((lng - MAP_BOUNDS.minLng) / (MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng)) * (MAP_BOUNDS.width - 80) + 40;
  const y = ((MAP_BOUNDS.maxLat - lat) / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat)) * (MAP_BOUNDS.height - 70) + 35;
  return { x, y };
}

// Accurate India geographical boundary coordinates (lat, lng) for clean cartographic outline
const INDIA_OUTLINE_COORDS: Array<[number, number]> = [
  [35.6, 74.5],
  [35.9, 77.2],
  [34.5, 79.1],
  [32.6, 78.6],
  [31.1, 79.2],
  [30.0, 80.9],
  [28.5, 81.2],
  [27.4, 84.5],
  [26.7, 88.1],
  [27.8, 88.7],
  [27.2, 89.0],
  [26.8, 91.8],
  [27.9, 94.5],
  [28.1, 96.9],
  [26.8, 95.6],
  [25.1, 94.6],
  [23.7, 93.3],
  [22.9, 92.8],
  [24.0, 92.1],
  [25.2, 89.9],
  [24.4, 88.7],
  [21.7, 88.9],
  [21.6, 87.3],
  [20.2, 86.6],
  [19.1, 84.9],
  [17.6, 83.3],
  [15.8, 81.0],
  [13.8, 80.3],
  [11.5, 79.8],
  [9.3, 79.3],
  [8.1, 77.5],
  [9.8, 76.2],
  [12.4, 75.0],
  [15.4, 73.8],
  [18.9, 72.8],
  [20.6, 72.9],
  [21.7, 72.1],
  [20.8, 70.4],
  [22.4, 68.9],
  [23.7, 68.5],
  [24.5, 70.9],
  [26.8, 70.1],
  [28.8, 72.7],
  [31.2, 74.5],
  [32.9, 74.1],
  [34.3, 73.6],
  [35.6, 74.5],
];

// Pan-India express fabric pickup & atelier corridor links
const PAN_INDIA_CORRIDORS: Array<[[number, number], [number, number]]> = [
  [[30.7333, 76.7794], [28.5494, 77.2001]], // Chandigarh - Delhi
  [[28.5494, 77.2001], [26.9124, 75.7873]], // Delhi - Jaipur
  [[28.5494, 77.2001], [26.8467, 80.9462]], // Delhi - Lucknow
  [[26.8467, 80.9462], [25.3176, 82.9739]], // Lucknow - Varanasi
  [[25.3176, 82.9739], [22.5179, 88.3647]], // Varanasi - Kolkata
  [[22.5179, 88.3647], [26.1445, 91.7362]], // Kolkata - Guwahati
  [[22.5179, 88.3647], [20.2961, 85.8245]], // Kolkata - Bhubaneswar
  [[26.9124, 75.7873], [23.0300, 72.5493]], // Jaipur - Ahmedabad
  [[23.0300, 72.5493], [21.1702, 72.8311]], // Ahmedabad - Surat
  [[21.1702, 72.8311], [19.0607, 72.8300]], // Surat - Mumbai
  [[26.9124, 75.7873], [22.7196, 75.8577]], // Jaipur - Indore
  [[22.7196, 75.8577], [18.5196, 73.8415]], // Indore - Pune
  [[19.0607, 72.8300], [18.5196, 73.8415]], // Mumbai - Pune
  [[18.5196, 73.8415], [17.4319, 78.4071]], // Pune - Hyderabad
  [[20.2961, 85.8245], [17.4319, 78.4071]], // Bhubaneswar - Hyderabad
  [[17.4319, 78.4071], [12.9716, 77.6412]], // Hyderabad - Bengaluru
  [[17.4319, 78.4071], [13.0418, 80.2341]], // Hyderabad - Chennai
  [[12.9716, 77.6412], [13.0418, 80.2341]], // Bengaluru - Chennai
  [[12.9716, 77.6412], [9.9674, 76.2873]],  // Bengaluru - Kochi
];

function ShopMarker({
  shop,
  selectedId,
  onSelect,
}: {
  shop: Shop;
  selectedId: number | null;
  onSelect: (id: number | null) => void;
}) {
  const { t } = useTranslation();
  const [markerRef, marker] = useAdvancedMarkerRef();
  const isOpen = selectedId === shop.id;

  const handleClick = useCallback(() => {
    onSelect(isOpen ? null : shop.id);
  }, [isOpen, onSelect, shop.id]);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: shop.lat, lng: shop.lng }}
        title={shop.name}
        onClick={handleClick}
      >
        <Pin
          background={isOpen ? '#A97E32' : '#141B29'}
          borderColor="#F6F5F0"
          glyphColor="#F6F5F0"
          scale={isOpen ? 1.25 : 1.05}
        />
      </AdvancedMarker>

      {isOpen && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => onSelect(null)} maxWidth={270}>
          <div className="p-1.5 space-y-2 text-[#12151C]">
            <p className="text-[11px] font-medium text-[#A97E32]">
              {shop.neighborhood}, {shop.city}
              {shop.state ? ` · ${translateIndiaState(shop.state, t)}` : ''}
              {typeof shop.distance_km === 'number' ? ` · ${shop.distance_km} km` : ''}
            </p>
            <h4 className="font-serif text-lg font-semibold leading-tight text-[#12151C]">{shop.name}</h4>
            <p className="text-xs text-[#12151C]/75 flex items-center gap-1 tabular-nums">
              <Star className="w-3 h-3 fill-[#A97E32] text-[#A97E32]" />
              {shop.review_count > 0 ? shop.rating_avg.toFixed(1) : t('explore.newAtelier')} · {t('common.startingFrom')} ₹
              {shop.starting_price}
            </p>
            <div className="pt-1 flex items-center gap-2">
              <Link
                to={`/tailors/${shop.id}`}
                className="px-2.5 py-1.5 bg-[#141B29] text-[#F8F7F2] text-[11px] font-medium rounded hover:bg-[#222F47] transition-colors whitespace-nowrap"
              >
                {t('maps.viewAtelier')}
              </Link>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 border border-[#141B29]/25 text-[#141B29] text-[11px] font-medium rounded inline-flex items-center gap-1 hover:bg-[#ECEAE2] whitespace-nowrap"
              >
                <Navigation className="w-3 h-3" /> {t('maps.directions')}
              </a>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function RealPlaceMarker({
  place,
  selectedPlaceId,
  onSelect,
  onCommission,
}: {
  place: RealTailorPlace;
  selectedPlaceId: string | null;
  onSelect: (id: string | null) => void;
  onCommission?: (place: RealTailorPlace) => void;
}) {
  const { t } = useTranslation();
  const [markerRef, marker] = useAdvancedMarkerRef();
  const isOpen = selectedPlaceId === place.placeId;

  const handleClick = useCallback(() => {
    onSelect(isOpen ? null : place.placeId);
  }, [isOpen, onSelect, place.placeId]);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: place.lat, lng: place.lng }}
        title={place.name}
        onClick={handleClick}
      >
        <Pin
          background={isOpen ? '#7F4F24' : '#B85335'}
          borderColor="#FFFDF8"
          glyphColor="#FFFDF8"
          scale={isOpen ? 1.22 : 0.96}
        />
      </AdvancedMarker>

      {isOpen && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => onSelect(null)} maxWidth={290}>
          <div className="p-1.5 space-y-2 text-[#12151C]">
            <p className="text-[11px] font-semibold text-[#B85335] flex items-center justify-between gap-2">
              <span>{t('explore.liveShopBadge', 'Google Maps Shop')}</span>
              {place.openNow !== null && place.openNow !== undefined && (
                <span className={place.openNow ? 'text-emerald-700' : 'text-red-700'}>
                  {place.openNow ? t('explore.openNowBadge', 'Open Now') : t('explore.closedNowBadge', 'Closed')}
                </span>
              )}
            </p>
            <h4 className="font-serif text-lg font-semibold leading-tight text-[#12151C]">{place.name}</h4>
            <p className="text-[11px] text-[#12151C]/75 leading-snug">{place.shortAddress || place.address}</p>
            <p className="text-xs text-[#12151C]/80 flex items-center gap-1.5 tabular-nums">
              {place.rating ? (
                <>
                  <Star className="w-3 h-3 fill-[#A97E32] text-[#A97E32]" />
                  <span>
                    {place.rating.toFixed(1)} ({place.userRatingCount})
                  </span>
                </>
              ) : (
                <span>{place.primaryType || 'Tailor Shop'}</span>
              )}
              {typeof place.distance_km === 'number' && <span>· {place.distance_km} km</span>}
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-1.5">
              {onCommission ? (
                <button
                  type="button"
                  onClick={() => onCommission(place)}
                  className="px-2.5 py-1.5 bg-[#141B29] text-[#F8F7F2] text-[11px] font-medium rounded hover:bg-[#222F47] transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t('explore.commissionPlaceBtn', 'Commission Stitching')}
                </button>
              ) : (
                <Link
                  to={`/order?placeId=${encodeURIComponent(place.placeId)}&placeName=${encodeURIComponent(place.name)}`}
                  className="px-2.5 py-1.5 bg-[#141B29] text-[#F8F7F2] text-[11px] font-medium rounded hover:bg-[#222F47] transition-colors whitespace-nowrap"
                >
                  {t('explore.commissionPlaceBtn', 'Commission Stitching')}
                </Link>
              )}
              {place.directionsUri && (
                <a
                  href={place.directionsUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 border border-[#141B29]/25 text-[#141B29] text-[11px] font-medium rounded inline-flex items-center gap-1 hover:bg-[#ECEAE2] whitespace-nowrap"
                >
                  <Navigation className="w-3 h-3" /> {t('maps.directions')}
                </a>
              )}
              {place.googleMapsUri && (
                <a
                  href={place.googleMapsUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2 py-1.5 border border-[#141B29]/25 text-[#141B29] text-[11px] font-medium rounded inline-flex items-center gap-1 hover:bg-[#ECEAE2] whitespace-nowrap"
                >
                  <ExternalLink className="w-3 h-3" /> Maps
                </a>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function AtelierMap({
  shops,
  realPlaces = [],
  mapsApiKey,
  center,
  userCoords,
  selectedState = 'All',
  selectedCity = 'All',
  onSelectCity,
  onSelectState,
  onSelectRealPlace,
}: AtelierMapProps) {
  const { t, i18n } = useTranslation();
  const [selectedShopId, setSelectedShopId] = useState<number | null>(shops[0]?.id ?? null);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [mapViewType, setMapViewType] = useState<'india' | 'google'>(mapsApiKey ? 'google' : 'india');

  useEffect(() => {
    if (shops.length > 0 && !shops.some((s) => s.id === selectedShopId)) {
      setSelectedShopId(shops[0].id);
    }
  }, [shops, selectedShopId]);

  const selectedShop = useMemo(
    () => shops.find((s) => s.id === selectedShopId) || shops[0] || null,
    [shops, selectedShopId]
  );

  const selectedRealPlace = useMemo(
    () => realPlaces.find((p) => p.placeId === selectedPlaceId) || null,
    [realPlaces, selectedPlaceId]
  );

  const indiaPathD = useMemo(() => {
    return (
      INDIA_OUTLINE_COORDS.map(([lat, lng], idx) => {
        const pt = projectIndiaPoint(lat, lng);
        return `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
      }).join(' ') + ' Z'
    );
  }, []);

  const corridorLines = useMemo(() => {
    return PAN_INDIA_CORRIDORS.map(([from, to], idx) => {
      const a = projectIndiaPoint(from[0], from[1]);
      const b = projectIndiaPoint(to[0], to[1]);
      return { id: idx, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
    });
  }, []);

  const plottedShops = useMemo(() => {
    const cityCounts: Record<string, number> = {};
    return shops.map((shop) => {
      const seen = cityCounts[shop.city] || 0;
      cityCounts[shop.city] = seen + 1;
      const basePt = projectIndiaPoint(shop.lat, shop.lng);
      const offsetX = seen === 0 ? 0 : seen % 2 === 1 ? 11 : -11;
      const offsetY = seen === 0 ? 0 : -8;
      return {
        shop,
        x: basePt.x + offsetX,
        y: basePt.y + offsetY,
      };
    });
  }, [shops]);

  const plottedRealPlaces = useMemo(() => {
    return realPlaces.map((place, idx) => {
      const basePt = projectIndiaPoint(place.lat, place.lng);
      return {
        place,
        x: basePt.x + ((idx % 3) - 1) * 4,
        y: basePt.y + (idx % 2 === 0 ? -4 : 4),
      };
    });
  }, [realPlaces]);

  const googleCenter = useMemo(() => {
    if (userCoords) return userCoords;
    if (realPlaces.length > 0 && shops.length === 0) {
      return { lat: realPlaces[0].lat, lng: realPlaces[0].lng };
    }
    if (selectedCity === 'All' && selectedState === 'All') {
      return { lat: 21.8, lng: 79.0 };
    }
    if (shops.length > 0) return { lat: shops[0].lat, lng: shops[0].lng };
    return center;
  }, [userCoords, realPlaces, selectedCity, selectedState, shops, center]);

  const googleZoom = useMemo(() => {
    if (userCoords) return 12;
    if (selectedCity && selectedCity !== 'All') return 11;
    if (selectedState && selectedState !== 'All') return 7;
    return 5;
  }, [userCoords, selectedCity, selectedState]);

  const stateCitiesCount = INDIA_STATES_META.length;

  return (
    <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl overflow-hidden shadow-sm">
      {/* Map Header Bar */}
      <div className="px-5 py-3.5 bg-[var(--vk-bg)] border-b border-[var(--vk-border)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Globe2 className="w-4 h-4 text-[var(--vk-gold)]" />
          <div>
            <p className="text-xs font-semibold text-[var(--vk-ink)]">
              {t('maps.panIndiaNetwork')}
            </p>
            <p className="text-[11px] text-[var(--vk-muted)] tabular-nums">
              {t('maps.networkSummary', { count: shops.length, states: stateCitiesCount })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-[var(--vk-border)] bg-[var(--vk-surface)] p-0.5">
            <button
              type="button"
              onClick={() => setMapViewType('india')}
              className={`px-3 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                mapViewType === 'india' ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)]' : 'text-[var(--vk-muted)] hover:text-[var(--vk-ink)]'
              }`}
            >
              {t('maps.indiaHubMap')}
            </button>
            {mapsApiKey && (
              <button
                type="button"
                onClick={() => setMapViewType('google')}
                className={`px-3 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  mapViewType === 'google' ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)]' : 'text-[var(--vk-muted)] hover:text-[var(--vk-ink)]'
                }`}
              >
                {t('maps.googleMapsLive')}
              </button>
            )}
          </div>
        </div>
      </div>

      {mapViewType === 'google' && mapsApiKey ? (
        <div className="relative h-[520px] w-full">
          <APIProvider apiKey={mapsApiKey} language={i18n.language || 'en'} region="IN">
            <GoogleMapView
              defaultCenter={googleCenter}
              center={googleCenter}
              zoom={googleZoom}
              defaultZoom={googleZoom}
              mapId="DEMO_MAP_ID"
              gestureHandling="greedy"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              {userCoords && (
                <AdvancedMarker position={userCoords} title={t('maps.yourLocation')}>
                  <Pin background="#A97E32" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={0.95} />
                </AdvancedMarker>
              )}
              {shops.map((shop) => (
                <ShopMarker
                  key={shop.id}
                  shop={shop}
                  selectedId={selectedShopId}
                  onSelect={(id) => {
                    setSelectedShopId(id);
                    if (id !== null) setSelectedPlaceId(null);
                  }}
                />
              ))}
              {realPlaces.map((place) => (
                <RealPlaceMarker
                  key={place.placeId}
                  place={place}
                  selectedPlaceId={selectedPlaceId}
                  onSelect={(pid) => {
                    setSelectedPlaceId(pid);
                    if (pid !== null) setSelectedShopId(null);
                  }}
                  onCommission={onSelectRealPlace}
                />
              ))}
            </GoogleMapView>
          </APIProvider>
          {realPlaces.length > 0 && (
            <div className="absolute bottom-2 left-2 bg-[var(--vk-surface)]/92 border border-[var(--vk-border)] px-2.5 py-1 rounded text-[10px] text-[var(--vk-muted)] pointer-events-none">
              Powered by Google · {realPlaces.length} live shops
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Interactive Pan-India Geo Canvas */}
          <div className="lg:col-span-7 bg-[var(--vk-beige)] relative p-4 sm:p-6 flex items-center justify-center border-b lg:border-b-0 lg:border-r border-[var(--vk-border)]">
            <svg
              viewBox={`0 0 ${MAP_BOUNDS.width} ${MAP_BOUNDS.height}`}
              className="w-full max-h-[520px] h-auto select-none"
              role="img"
              aria-label="Pan-India VastraKart Tailoring Network Map"
            >
              {/* Subtle cartographic latitude/longitude grid */}
              {[10, 15, 20, 25, 30, 35].map((lat) => {
                const { y } = projectIndiaPoint(lat, 70);
                return (
                  <g key={`lat-${lat}`}>
                    <line x1={30} y1={y} x2={MAP_BOUNDS.width - 25} y2={y} stroke="var(--vk-ink)" strokeOpacity={0.08} strokeDasharray="3 5" />
                    <text x={8} y={y + 3} fontSize="9" fill="var(--vk-muted)" fontFamily="monospace">
                      {lat}°N
                    </text>
                  </g>
                );
              })}
              {[70, 75, 80, 85, 90, 95].map((lng) => {
                const { x } = projectIndiaPoint(20, lng);
                return (
                  <g key={`lng-${lng}`}>
                    <line x1={x} y1={22} x2={x} y2={MAP_BOUNDS.height - 25} stroke="var(--vk-ink)" strokeOpacity={0.08} strokeDasharray="3 5" />
                    <text x={x - 10} y={MAP_BOUNDS.height - 10} fontSize="9" fill="var(--vk-muted)" fontFamily="monospace">
                      {lng}°E
                    </text>
                  </g>
                );
              })}

              {/* India Landmass Silhouette */}
              <path
                d={indiaPathD}
                fill="var(--vk-surface)"
                fillOpacity={0.85}
                stroke="var(--vk-gold)"
                strokeOpacity={0.48}
                strokeWidth={2}
                strokeLinejoin="round"
              />

              {/* Express Courier & Stitching Corridor Links */}
              {corridorLines.map((line) => (
                <line
                  key={line.id}
                  x1={line.x1}
                  y1={line.y1}
                  x2={line.x2}
                  y2={line.y2}
                  stroke="var(--vk-gold)"
                  strokeOpacity={0.42}
                  strokeWidth={1.4}
                  strokeDasharray="4 4"
                />
              ))}

              {/* User live GPS marker if available inside India */}
              {userCoords && (() => {
                const userPt = projectIndiaPoint(userCoords.lat, userCoords.lng);
                return (
                  <g transform={`translate(${userPt.x}, ${userPt.y})`}>
                    <circle r={12} fill="var(--vk-emerald)" fillOpacity={0.22} />
                    <circle r={5} fill="var(--vk-emerald)" stroke="var(--vk-surface)" strokeWidth={2} />
                    <text x={9} y={4} fontSize="10" fontWeight="600" fill="var(--vk-emerald)">
                      {t('maps.youLabel')}
                    </text>
                  </g>
                );
              })()}

              {/* Atelier City Nodes */}
              {plottedShops.map(({ shop, x, y }) => {
                const active = !selectedRealPlace && selectedShop?.id === shop.id;
                return (
                  <g
                    key={shop.id}
                    transform={`translate(${x}, ${y})`}
                    onClick={() => {
                      setSelectedPlaceId(null);
                      setSelectedShopId(shop.id);
                    }}
                    className="cursor-pointer group"
                  >
                    {active && (
                      <circle r={15} fill="var(--vk-gold)" fillOpacity={0.24} stroke="var(--vk-gold)" strokeOpacity={0.6} strokeWidth={1} />
                    )}
                    <circle
                      r={active ? 8 : 5.5}
                      fill={active ? 'var(--vk-gold)' : 'var(--vk-primary)'}
                      stroke="var(--vk-surface)"
                      strokeWidth={2}
                    />
                    <text
                      x={x > 520 ? -10 : 10}
                      y={4}
                      textAnchor={x > 520 ? 'end' : 'start'}
                      fontSize={active ? '11.5' : '10'}
                      fontWeight={active ? '700' : '600'}
                      fill="var(--vk-ink)"
                      stroke="var(--vk-surface)"
                      strokeWidth={3}
                      paintOrder="stroke"
                    >
                      {shop.city}
                    </text>
                  </g>
                );
              })}

              {/* Real Google Places Tailoring Shops Markers */}
              {plottedRealPlaces.map(({ place, x, y }) => {
                const active = selectedRealPlace?.placeId === place.placeId;
                return (
                  <g
                    key={place.placeId}
                    transform={`translate(${x}, ${y})`}
                    onClick={() => setSelectedPlaceId(place.placeId)}
                    className="cursor-pointer"
                  >
                    <circle
                      r={active ? 7 : 4.5}
                      fill="#B85335"
                      stroke="var(--vk-surface)"
                      strokeWidth={1.6}
                    />
                  </g>
                );
              })}
            </svg>

            {/* Legend */}
            <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 bg-[var(--vk-surface)]/95 border border-[var(--vk-border)] rounded-lg px-3 py-2 text-[10px] text-[var(--vk-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--vk-primary)] inline-block" /> {t('maps.legendVerified')}
              </span>
              {realPlaces.length > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#B85335] inline-block" /> {t('explore.liveShopBadge', 'Google Maps Shop')}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--vk-gold)] inline-block" /> {t('maps.legendSelected')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-5 border-t-2 border-dashed border-[var(--vk-gold)] inline-block" /> {t('maps.legendCorridor')}
              </span>
            </div>
          </div>

          {/* Selected Atelier Details + Quick State/City Hub Switcher */}
          <div className="lg:col-span-5 p-6 flex flex-col justify-between gap-5 bg-[var(--vk-surface)]">
            {selectedRealPlace ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold tracking-wider text-[#B85335]">
                      {t('explore.liveShopBadge', 'Google Maps Shop')} · {selectedRealPlace.city}
                    </p>
                    <h3 className="font-serif text-2xl font-medium text-[var(--vk-ink)] mt-0.5">
                      {selectedRealPlace.name}
                    </h3>
                    <p className="text-xs text-[var(--vk-muted)] flex items-center gap-1 mt-1">
                      <MapPin className="w-3.5 h-3.5 text-[var(--vk-gold)] shrink-0" />
                      {selectedRealPlace.address}
                    </p>
                  </div>
                  {selectedRealPlace.rating && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--vk-ink)] shrink-0 tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-[var(--vk-gold)] text-[var(--vk-gold)]" />
                      {selectedRealPlace.rating.toFixed(1)} ({selectedRealPlace.userRatingCount})
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Link
                    to={`/order?placeId=${encodeURIComponent(selectedRealPlace.placeId)}&placeName=${encodeURIComponent(selectedRealPlace.name)}`}
                    className="px-3 py-2 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-md hover:bg-[var(--vk-primary-hover)] transition-colors inline-flex items-center justify-center gap-1"
                  >
                    {t('explore.commissionPlaceBtn', 'Commission Stitching')} <ArrowRight className="w-3 h-3" />
                  </Link>
                  {selectedRealPlace.directionsUri && (
                    <a
                      href={selectedRealPlace.directionsUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 border border-[var(--vk-border)] text-[var(--vk-ink)] text-xs font-medium rounded-md hover:border-[var(--vk-gold)] transition-colors inline-flex items-center justify-center gap-1"
                    >
                      <Navigation className="w-3 h-3 text-[var(--vk-gold)]" /> {t('maps.routeBtn')}
                    </a>
                  )}
                </div>
                <p className="text-[10px] text-[var(--vk-muted)]">Powered by Google</p>
              </div>
            ) : selectedShop ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold tracking-wider text-[var(--vk-gold)]">
                      {translateIndiaState(normalizeIndiaStateName(selectedShop.state) || CITY_TO_STATE[selectedShop.city] || 'India', t)} · {selectedShop.city}
                    </p>
                    <h3 className="font-serif text-2xl font-medium text-[var(--vk-ink)] mt-0.5">{selectedShop.name}</h3>
                    <p className="text-xs text-[var(--vk-muted)] flex items-center gap-1 mt-1">
                      <MapPin className="w-3.5 h-3.5 text-[var(--vk-gold)] shrink-0" />
                      {selectedShop.neighborhood} ({selectedShop.pincode || 'India'})
                      {typeof selectedShop.distance_km === 'number' ? ` · ${selectedShop.distance_km} km` : ''}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--vk-ink)] shrink-0 tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-[var(--vk-gold)] text-[var(--vk-gold)]" />
                    {selectedShop.review_count > 0 ? selectedShop.rating_avg.toFixed(1) : t('explore.newAtelier')}
                  </span>
                </div>

                {selectedShop.cover_image && (
                  <div className="aspect-[16/9] rounded-lg overflow-hidden bg-[var(--vk-beige)] border border-[var(--vk-border)]">
                    <img
                      src={selectedShop.cover_image}
                      alt={selectedShop.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <p className="text-xs text-[var(--vk-muted)] leading-relaxed">{selectedShop.tagline}</p>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-md p-2.5">
                    <p className="text-[10px] tracking-wider text-[var(--vk-muted)]">{t('maps.startingCraft')}</p>
                    <p className="font-semibold text-[var(--vk-ink)] mt-0.5 tabular-nums">₹{selectedShop.starting_price}</p>
                  </div>
                  <div className="bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-md p-2.5">
                    <p className="text-[10px] tracking-wider text-[var(--vk-muted)]">{t('maps.turnaround')}</p>
                    <p className="font-semibold text-[var(--vk-ink)] mt-0.5 inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3 text-[var(--vk-gold)]" />{' '}
                      {t('common.perDayAvg', { days: selectedShop.turnaround_days })}
                    </p>
                  </div>
                </div>

                {selectedShop.occasions.length > 0 && (
                  <p className="text-[11px] font-medium text-[var(--vk-emerald)]">
                    {selectedShop.occasions.slice(0, 4).join(' · ')}
                  </p>
                )}

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <Link
                    to={`/order?shopId=${selectedShop.id}`}
                    className="col-span-1 px-3 py-2 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-md hover:bg-[var(--vk-primary-hover)] transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    {t('common.orderNow')} <ArrowRight className="w-3 h-3" />
                  </Link>
                  <Link
                    to={`/tailors/${selectedShop.id}`}
                    className="col-span-1 px-3 py-2 border border-[var(--vk-border)] text-[var(--vk-ink)] text-xs font-medium rounded-md hover:border-[var(--vk-gold)] transition-colors text-center whitespace-nowrap"
                  >
                    {t('maps.atelierBtn')}
                  </Link>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${selectedShop.lat},${selectedShop.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="col-span-1 px-3 py-2 border border-[var(--vk-border)] text-[var(--vk-ink)] text-xs font-medium rounded-md hover:border-[var(--vk-gold)] transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    <Navigation className="w-3 h-3 text-[var(--vk-gold)]" /> {t('maps.routeBtn')}
                  </a>
                </div>
              </div>
            ) : (
              <div className="text-center py-8 space-y-2">
                <Compass className="w-6 h-6 text-[var(--vk-gold)] mx-auto" />
                <p className="text-xs text-[var(--vk-muted)]">
                  {shops.length === 0 ? t('maps.noRegionalAteliers') : t('maps.selectHubHint')}
                </p>
              </div>
            )}

            {/* Pan-India 4,243 City & State Jump Controls */}
            {(onSelectState || onSelectCity) && (
              <div className="pt-4 border-t border-[var(--vk-border)] space-y-2.5">
                <p className="text-[11px] font-semibold text-[var(--vk-ink)] inline-flex items-center gap-1.5">
                  <Scissors className="w-3 h-3 text-[var(--vk-gold)]" /> {t('maps.jumpToHub')}
                </p>
                <IndiaCityCombobox
                  variant="compact"
                  includeAllOption
                  allLabel={t('nav.allIndia')}
                  value={selectedCity || 'All'}
                  onSelect={(nextCity, cityMeta) => {
                    if (nextCity === 'All') {
                      onSelectState?.('All');
                      onSelectCity?.('All');
                    } else {
                      if (cityMeta?.state) onSelectState?.(cityMeta.state);
                      onSelectCity?.(nextCity);
                    }
                  }}
                  ariaLabel={t('maps.jumpToHub')}
                />
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectState?.('All');
                      onSelectCity?.('All');
                    }}
                    className={`px-2 py-1 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                      selectedState === 'All' && selectedCity === 'All'
                        ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)]'
                        : 'bg-[var(--vk-bg)] text-[var(--vk-muted)] border border-[var(--vk-border)] hover:border-[var(--vk-gold)] hover:text-[var(--vk-ink)]'
                    }`}
                  >
                    {t('nav.allIndia')}
                  </button>
                  {MAJOR_INDIA_HUB_LOCATIONS.slice(0, 22).map((hub) => {
                    const isCityActive = selectedCity?.toLowerCase() === hub.name.toLowerCase();
                    return (
                      <button
                        key={`${hub.stateCode}-${hub.name}`}
                        type="button"
                        onClick={() => {
                          onSelectState?.(hub.state);
                          onSelectCity?.(hub.name);
                        }}
                        className={`px-2 py-1 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                          isCityActive
                            ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)]'
                            : 'bg-[var(--vk-bg)] text-[var(--vk-muted)] border border-[var(--vk-border)] hover:border-[var(--vk-gold)] hover:text-[var(--vk-ink)]'
                        }`}
                      >
                        {hub.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
