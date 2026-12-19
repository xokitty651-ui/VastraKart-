import { useCallback, useEffect, useState } from 'react';
import type { RealTailorPlace } from '../types';

interface UseRealTailorsParams {
  city?: string;
  state?: string;
  userCoords?: { lat: number; lng: number } | null;
  search?: string;
  openNow?: boolean;
  lang?: string;
  mapsApiKey?: string;
  enabled?: boolean;
}

interface UseRealTailorsResult {
  realPlaces: RealTailorPlace[];
  loadingReal: boolean;
  realError: string;
  realSource: 'google_places_new' | 'client_places' | 'unconfigured' | 'unavailable';
  searchQuery: string;
  refetchReal: () => void;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const dist = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(dist * 10) / 10;
}

let googleScriptPromise: Promise<void> | null = null;

function ensureGooglePlacesLoaded(apiKey: string, language = 'en'): Promise<void> {
  const w = window as unknown as {
    google?: {
      maps?: {
        importLibrary?: (name: string) => Promise<unknown>;
        places?: { Place?: unknown };
      };
    };
  };
  if (w.google?.maps?.importLibrary) {
    return Promise.resolve();
  }
  if (googleScriptPromise) return googleScriptPromise;

  googleScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-vk-gmp="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Google Maps JS failed to load')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey
    )}&v=weekly&libraries=places&language=${encodeURIComponent(language)}&region=IN`;
    script.async = true;
    script.defer = true;
    script.dataset.vkGmp = '1';
    script.onload = () => resolve();
    script.onerror = () => {
      googleScriptPromise = null;
      reject(new Error('Google Maps JS failed to load'));
    };
    document.head.appendChild(script);
  });

  return googleScriptPromise;
}

async function runClientPlacesSearch(params: {
  apiKey: string;
  textQuery: string;
  center: { lat: number; lng: number };
  city: string;
  state: string;
  openNow?: boolean;
  lang: string;
}): Promise<RealTailorPlace[]> {
  await ensureGooglePlacesLoaded(params.apiKey, params.lang);
  const w = window as unknown as {
    google?: {
      maps?: {
        importLibrary?: (name: string) => Promise<{
          Place?: {
            searchByText: (req: Record<string, unknown>) => Promise<{
              places?: Array<{
                id?: string;
                displayName?: string;
                formattedAddress?: string;
                location?: { lat: () => number; lng: () => number };
                rating?: number | null;
                userRatingCount?: number | null;
                googleMapsURI?: string;
                nationalPhoneNumber?: string;
                regularOpeningHours?: { periods?: unknown[] };
                businessStatus?: string;
              }>;
            }>;
          };
        }>;
      };
    };
  };
  if (!w.google?.maps?.importLibrary) {
    return [];
  }
  const placesLib = await w.google.maps.importLibrary('places');
  if (!placesLib?.Place?.searchByText) {
    return [];
  }

  const request: Record<string, unknown> = {
    textQuery: params.textQuery,
    fields: [
      'id',
      'displayName',
      'formattedAddress',
      'location',
      'rating',
      'userRatingCount',
      'googleMapsURI',
      'nationalPhoneNumber',
    ],
    locationBias: {
      center: params.center,
      radius: 25000,
    },
    region: 'IN',
    maxResultCount: 12,
  };
  if (params.openNow) {
    request.isOpenNow = true;
  }

  const response = await placesLib.Place.searchByText(request);
  const rawPlaces = response?.places || [];

  return rawPlaces
    .filter((p) => p.id && p.displayName && p.location)
    .map((p) => {
      const pLat = p.location!.lat();
      const pLng = p.location!.lng();
      return {
        placeId: String(p.id),
        name: String(p.displayName),
        address: String(p.formattedAddress || ''),
        shortAddress: String(p.formattedAddress || ''),
        city: params.city,
        state: params.state,
        lat: pLat,
        lng: pLng,
        rating: typeof p.rating === 'number' ? p.rating : null,
        userRatingCount: Number(p.userRatingCount || 0),
        phone: p.nationalPhoneNumber || '',
        openNow: null,
        businessStatus: p.businessStatus || 'OPERATIONAL',
        primaryType: 'Tailor Shop',
        googleMapsUri: p.googleMapsURI || `https://www.google.com/maps/place/?q=place_id:${p.id}`,
        directionsUri: `https://www.google.com/maps/dir/?api=1&destination=${pLat},${pLng}&destination_place_id=${p.id}`,
        distance_km: haversineKm(params.center.lat, params.center.lng, pLat, pLng),
        source: 'google_places' as const,
      };
    })
    .sort((a, b) => (a.distance_km ?? 999) - (b.distance_km ?? 999));
}

export function useRealTailors({
  city = 'All',
  state = 'All',
  userCoords = null,
  search = '',
  openNow = false,
  lang = 'en',
  mapsApiKey = '',
  enabled = true,
}: UseRealTailorsParams): UseRealTailorsResult {
  const [realPlaces, setRealPlaces] = useState<RealTailorPlace[]>([]);
  const [loadingReal, setLoadingReal] = useState(false);
  const [realError, setRealError] = useState('');
  const [realSource, setRealSource] = useState<UseRealTailorsResult['realSource']>('unavailable');
  const [searchQuery, setSearchQuery] = useState('');
  const [nonce, setNonce] = useState(0);

  const refetchReal = useCallback(() => {
    setNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    const timer = setTimeout(async () => {
      setLoadingReal(true);
      setRealError('');
      try {
        const qs = new URLSearchParams();
        if (userCoords) {
          qs.set('lat', String(userCoords.lat));
          qs.set('lng', String(userCoords.lng));
        }
        if (city && city !== 'All') qs.set('city', city);
        if (state && state !== 'All') qs.set('state', state);
        if (search.trim()) qs.set('query', search.trim());
        if (openNow) qs.set('openNow', '1');
        if (lang) qs.set('lang', lang);

        const res = await fetch(`/api/shops/nearby-real?${qs.toString()}`);
        if (res.status === 429) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          if (!cancelled) {
            setRealPlaces([]);
            setRealSource('unavailable');
          }
          return;
        }

        const data = (await res.json()) as {
          places?: RealTailorPlace[];
          source?: string;
          center?: { lat: number; lng: number };
          city?: string;
          state?: string;
          query?: string;
          error?: string;
        };

        if (cancelled) return;
        setSearchQuery(data.query || '');

        if (data.source === 'google_places_new') {
          setRealPlaces(Array.isArray(data.places) ? data.places : []);
          setRealSource('google_places_new');
        } else if (data.source === 'client_fallback_needed' && mapsApiKey && data.center) {
          try {
            const clientResults = await runClientPlacesSearch({
              apiKey: mapsApiKey,
              textQuery: data.query || `tailor boutique near ${data.city || 'India'}`,
              center: data.center,
              city: data.city || 'India',
              state: data.state || 'India',
              openNow,
              lang,
            });
            if (!cancelled) {
              setRealPlaces(clientResults);
              setRealSource('client_places');
            }
          } catch {
            if (!cancelled) {
              setRealPlaces([]);
              setRealSource('unavailable');
            }
          }
        } else if (data.source === 'unconfigured') {
          setRealPlaces([]);
          setRealSource('unconfigured');
        } else {
          setRealPlaces(Array.isArray(data.places) ? data.places : []);
          setRealSource('unavailable');
          if (data.error) setRealError(data.error);
        }
      } catch (err) {
        if (!cancelled) {
          setRealPlaces([]);
          setRealSource('unavailable');
          setRealError(err instanceof Error ? err.message : 'Unable to fetch nearby tailoring shops.');
        }
      } finally {
        if (!cancelled) setLoadingReal(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [city, state, userCoords, search, openNow, lang, mapsApiKey, enabled, nonce]);

  return {
    realPlaces,
    loadingReal,
    realError,
    realSource,
    searchQuery,
    refetchReal,
  };
}
