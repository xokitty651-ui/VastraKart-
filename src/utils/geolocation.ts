import type { DetectedLocation } from '../types';

export interface ResilientPositionResult {
  lat: number;
  lng: number;
  mode: 'gps' | 'network' | 'ip_fallback';
  gpsError?: 'denied' | 'timeout' | 'unavailable';
  preResolved?: DetectedLocation;
}

function getBrowserPosition(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocation unsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

function classifyGeoError(err: unknown): 'denied' | 'timeout' | 'unavailable' {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = Number((err as { code?: number }).code);
    if (code === 1) return 'denied';
    if (code === 3) return 'timeout';
  }
  return 'unavailable';
}

export async function getResilientPosition(lang = 'en'): Promise<ResilientPositionResult | null> {
  let gpsError: 'denied' | 'timeout' | 'unavailable' | undefined;

  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    // Pass 1: High-accuracy GPS (mobile GPS / hardware GNSS)
    try {
      const pos = await getBrowserPosition({
        enableHighAccuracy: true,
        timeout: 7000,
        maximumAge: 60000,
      });
      return {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        mode: 'gps',
      };
    } catch (err1) {
      gpsError = classifyGeoError(err1);
    }

    // Pass 2: Network / Wi-Fi positioning (works on desktops/laptops when high-accuracy times out)
    if (gpsError !== 'denied') {
      try {
        const pos = await getBrowserPosition({
          enableHighAccuracy: false,
          timeout: 8000,
          maximumAge: 300000,
        });
        return {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          mode: 'network',
        };
      } catch (err2) {
        gpsError = classifyGeoError(err2);
      }
    }
  } else {
    gpsError = 'unavailable';
  }

  // Pass 3: Server-side IP geolocation fallback (handles iframe Permission-Policy or headless browsers)
  try {
    const res = await fetch(`/api/location/ip-locate?lang=${encodeURIComponent(lang)}`);
    if (res.ok) {
      const data = (await res.json()) as DetectedLocation;
      if (Number.isFinite(data.lat) && Number.isFinite(data.lng)) {
        return {
          lat: data.lat,
          lng: data.lng,
          mode: 'ip_fallback',
          gpsError,
          preResolved: { ...data, approximate: true },
        };
      }
    }
  } catch {
    // Fall through to client IP lookup
  }

  // Pass 4: Client-side public GeoIP lookup when server ran on private/cloud IP
  try {
    const ipRes = await fetch('https://ipwho.is/');
    if (ipRes.ok) {
      const ipData = (await ipRes.json()) as {
        success?: boolean;
        latitude?: number;
        longitude?: number;
        city?: string;
        region?: string;
        postal?: string;
        country_code?: string;
      };
      if (
        ipData.success !== false &&
        Number.isFinite(ipData.latitude) &&
        Number.isFinite(ipData.longitude)
      ) {
        const lat = Number(ipData.latitude);
        const lng = Number(ipData.longitude);
        return {
          lat,
          lng,
          mode: 'ip_fallback',
          gpsError,
          preResolved: {
            lat,
            lng,
            city: ipData.city || 'Mumbai',
            state: ipData.region || '',
            locality: ipData.city || '',
            formattedAddress: [ipData.city, ipData.region].filter(Boolean).join(', '),
            pincode: ipData.postal || '',
            countryCode: ipData.country_code || '',
            approximate: true,
            source: 'ip_fallback',
          },
        };
      }
    }
  } catch {
    // Exhausted all location providers
  }

  return null;
}
