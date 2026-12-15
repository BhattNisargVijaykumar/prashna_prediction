import { estimateTimezoneFromLongitude } from '../astro/timezone';
import type { LocationInfo } from '../astro/types';
import { BUILTIN_LOCATIONS, searchBuiltinLocations } from '../data/locations';

interface OpenMeteoResult {
  name: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  admin1?: string;
  country?: string;
}

interface NominatimResult {
  display_name: string;
  lat: string;
  lon: string;
  name?: string;
  address?: {
    suburb?: string;
    neighbourhood?: string;
    city?: string;
    town?: string;
    state?: string;
    country?: string;
  };
}

function deduplicateLocations(items: LocationInfo[]): LocationInfo[] {
  const seen: LocationInfo[] = [];
  for (const item of items) {
    const isDuplicate = seen.some(
      (existing) =>
        Math.abs(existing.latitude - item.latitude) < 0.03 &&
        Math.abs(existing.longitude - item.longitude) < 0.03 &&
        existing.name.toLowerCase() === item.name.toLowerCase()
    );
    if (!isDuplicate) seen.push(item);
  }
  return seen;
}

export async function searchLocations(
  query: string,
  signal?: AbortSignal
): Promise<LocationInfo[]> {
  const localHits = searchBuiltinLocations(query);
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return localHits;
  }

  const remoteHits: LocationInfo[] = [];

  try {
    // Open-Meteo works best with the primary locality/city name before commas
    const primaryTerm = trimmed.split(',')[0].trim() || trimmed;
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      primaryTerm
    )}&count=6&language=en&format=json`;
    const res = await fetch(url, { signal });
    if (res.ok) {
      const data = (await res.json()) as { results?: OpenMeteoResult[] };
      if (data.results) {
        const filterTokens = trimmed
          .toLowerCase()
          .split(/[\s,]+/)
          .filter(Boolean);
        for (const r of data.results) {
          const labelParts = [r.name, r.admin1, r.country].filter(Boolean);
          const displayName = labelParts.join(', ');
          const haystack = displayName.toLowerCase();
          if (filterTokens.length <= 1 || filterTokens.every((t) => haystack.includes(t))) {
            remoteHits.push({
              name: r.admin1 ? `${r.name}, ${r.admin1}` : r.name,
              displayName,
              latitude: Number(r.latitude.toFixed(4)),
              longitude: Number(r.longitude.toFixed(4)),
              timezone: r.timezone || estimateTimezoneFromLongitude(r.longitude),
              source: 'search',
            });
          }
        }
      }
    }
  } catch {
    // Fallback gracefully to Nominatim / local gazetteer
  }

  // If Open-Meteo didn't return anything for a multi-part neighborhood query (like "Naroda, Ahmedabad")
  if (localHits.length === 0 && remoteHits.length === 0) {
    try {
      const nomUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(
        trimmed
      )}`;
      const res = await fetch(nomUrl, {
        signal,
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const items = (await res.json()) as NominatimResult[];
        for (const item of items) {
          const lat = Number(item.lat);
          const lon = Number(item.lon);
          const shortParts = item.display_name
            .split(',')
            .map((s) => s.trim())
            .slice(0, 2);
          remoteHits.push({
            name: shortParts.join(', ') || item.name || trimmed,
            displayName: item.display_name,
            latitude: Number(lat.toFixed(4)),
            longitude: Number(lon.toFixed(4)),
            timezone: estimateTimezoneFromLongitude(lon),
            source: 'search',
          });
        }
      }
    } catch {
      // Offline or blocked; return local hits only
    }
  }

  return deduplicateLocations([...localHits, ...remoteHits]).slice(0, 8);
}

/**
 * Resolves a plain text location input synchronously from the built-in gazetteer
 * or coordinates if the user didn't pick from dropdown yet, else tries remote search.
 */
export async function resolveLocationText(query: string): Promise<LocationInfo | null> {
  const local = searchBuiltinLocations(query);
  if (local.length > 0) return local[0];
  const remote = await searchLocations(query);
  return remote.length > 0 ? remote[0] : null;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function detectCurrentLocation(): Promise<LocationInfo> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Geolocation is not supported in this browser.');
  }

  const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    });
  });

  const latitude = Number(pos.coords.latitude.toFixed(4));
  const longitude = Number(pos.coords.longitude.toFixed(4));
  const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const timezone = browserTz || estimateTimezoneFromLongitude(longitude);

  // Try reverse geocoding for a friendly place name
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`,
      { headers: { Accept: 'application/json' } }
    );
    if (res.ok) {
      const data = (await res.json()) as NominatimResult;
      const addr = data.address;
      const area = addr?.suburb || addr?.neighbourhood || addr?.town || addr?.city;
      const city = addr?.city || addr?.state || addr?.country;
      const name =
        area && city && area !== city
          ? `${area}, ${city}`
          : area || city || `${latitude}° N, ${longitude}° E`;
      return {
        name,
        displayName: data.display_name || name,
        latitude,
        longitude,
        timezone,
        source: 'gps',
      };
    }
  } catch {
    // Fallback to nearest built-in location or raw coordinates
  }

  let nearest = BUILTIN_LOCATIONS[0];
  let bestDist = Infinity;
  for (const loc of BUILTIN_LOCATIONS) {
    const d = haversineKm(latitude, longitude, loc.latitude, loc.longitude);
    if (d < bestDist) {
      bestDist = d;
      nearest = loc;
    }
  }

  const fallbackName =
    bestDist < 25 ? `Near ${nearest.name}` : `Current GPS (${latitude}, ${longitude})`;

  return {
    name: fallbackName,
    displayName: `${fallbackName} (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`,
    latitude,
    longitude,
    timezone,
    source: 'gps',
  };
}
