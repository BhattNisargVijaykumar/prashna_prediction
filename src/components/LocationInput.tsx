import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Globe, Loader2, MapPin, Navigation, Search, X } from 'lucide-react';
import { estimateTimezoneFromLongitude, isValidTimeZone } from '../astro/timezone';
import type { LocationInfo } from '../astro/types';
import { BUILTIN_LOCATIONS } from '../data/locations';
import { detectCurrentLocation, searchLocations } from '../services/geocoding';

interface LocationInputProps {
  value: LocationInfo | null;
  queryText: string;
  onQueryTextChange: (text: string) => void;
  onChange: (location: LocationInfo | null) => void;
  error?: string;
}

export const LocationInput: React.FC<LocationInputProps> = ({
  value,
  queryText,
  onQueryTextChange,
  onChange,
  error,
}) => {
  const [suggestions, setSuggestions] = useState<LocationInfo[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [showManualCoords, setShowManualCoords] = useState(false);

  const [manualLat, setManualLat] = useState('');
  const [manualLon, setManualLon] = useState('');
  const [manualTz, setManualTz] = useState('');

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (value) {
      setManualLat(String(value.latitude));
      setManualLon(String(value.longitude));
      setManualTz(value.timezone);
    }
  }, [value]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      try {
        const results = await searchLocations(queryText, controller.signal);
        setSuggestions(results);
      } finally {
        setIsSearching(false);
      }
    }, 180);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [queryText, isOpen]);

  const handleSelectSuggestion = (loc: LocationInfo) => {
    onChange(loc);
    onQueryTextChange(loc.name);
    setGpsError(null);
    setIsOpen(false);
  };

  const handleDetectGps = async () => {
    setGpsError(null);
    setIsDetectingGps(true);
    try {
      const loc = await detectCurrentLocation();
      onChange(loc);
      onQueryTextChange(loc.name);
      setIsOpen(false);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to fetch current GPS location. Please type your city manually.';
      setGpsError(msg);
    } finally {
      setIsDetectingGps(false);
    }
  };

  const handleApplyManualCoords = () => {
    const lat = Number(manualLat);
    const lon = Number(manualLon);
    if (Number.isNaN(lat) || Number.isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      setGpsError('Latitude must be between -90 and 90, Longitude between -180 and 180.');
      return;
    }
    const tz =
      manualTz.trim() && isValidTimeZone(manualTz.trim())
        ? manualTz.trim()
        : estimateTimezoneFromLongitude(lon);
    const name = queryText.trim() || `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
    onChange({
      name,
      displayName: `${name} (${lat.toFixed(4)}°, ${lon.toFixed(4)}°)`,
      latitude: Number(lat.toFixed(4)),
      longitude: Number(lon.toFixed(4)),
      timezone: tz,
      source: 'manual',
    });
    setGpsError(null);
    setShowManualCoords(false);
  };

  return (
    <div ref={containerRef} className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor="prashna-location"
          className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-200/90"
        >
          <MapPin className="h-3.5 w-3.5 text-amber-400" />
          1. Location <span className="text-rose-400">*</span>
        </label>

        <button
          type="button"
          onClick={handleDetectGps}
          disabled={isDetectingGps}
          className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/20 disabled:opacity-60"
        >
          {isDetectingGps ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Navigation className="h-3 w-3" />
          )}
          {isDetectingGps ? 'Locating…' : 'Use Current GPS'}
        </button>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          id="prashna-location"
          type="text"
          value={queryText}
          autoComplete="off"
          placeholder="Search city/area (e.g. Naroda, Ahmedabad)"
          onFocus={() => {
            setIsOpen(true);
            if (suggestions.length === 0) {
              setSuggestions(BUILTIN_LOCATIONS.slice(0, 6));
            }
          }}
          onChange={(e) => {
            const nextText = e.target.value;
            onQueryTextChange(nextText);
            setIsOpen(true);
            if (value && value.name !== nextText) {
              onChange(null);
            }
          }}
          className={`w-full rounded-xl border bg-slate-950/90 py-2.5 pr-9 pl-9 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 ${
            error
              ? 'border-rose-500/70 focus:ring-rose-500/30'
              : 'border-slate-700/80 focus:border-amber-400/70 focus:ring-amber-400/20'
          }`}
        />
        {queryText && (
          <button
            type="button"
            aria-label="Clear location"
            onClick={() => {
              onQueryTextChange('');
              onChange(null);
              setIsOpen(true);
            }}
            className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}

        {isOpen && (
          <div className="absolute z-30 mt-1.5 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 shadow-2xl">
            {isSearching && suggestions.length === 0 ? (
              <div className="flex items-center gap-2 px-3 py-3 text-xs text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                Searching places…
              </div>
            ) : suggestions.length > 0 ? (
              <ul role="listbox" aria-label="Location suggestions" className="divide-y divide-slate-800/70">
                {suggestions.map((item, idx) => (
                  <li key={`${item.name}-${item.latitude}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => handleSelectSuggestion(item)}
                      className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left transition hover:bg-amber-500/10"
                    >
                      <div>
                        <div className="text-xs font-medium text-slate-100">{item.name}</div>
                        <div className="text-[11px] text-slate-400">{item.displayName}</div>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-amber-300/80">
                        {item.latitude.toFixed(2)}°, {item.longitude.toFixed(2)}°
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-3 py-2.5 text-xs text-slate-400">
                No matching city found. Try another spelling or enter coordinates manually below.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Resolved location summary & manual lat/lon toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        {value ? (
          <span className="inline-flex items-center gap-1.5 text-emerald-300/90">
            <Globe className="h-3 w-3" />
            <span>
              {value.latitude.toFixed(4)}° N, {value.longitude.toFixed(4)}° E • {value.timezone}
            </span>
          </span>
        ) : (
          <span className="text-slate-400">
            Select from suggestions, use GPS, or enter coordinates
          </span>
        )}

        <button
          type="button"
          onClick={() => setShowManualCoords((prev) => !prev)}
          className="inline-flex items-center gap-0.5 text-amber-300/80 hover:text-amber-200"
        >
          Custom Lat/Lon
          <ChevronDown
            className={`h-3 w-3 transition-transform ${showManualCoords ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {showManualCoords && (
        <div className="mt-2 grid grid-cols-1 gap-2 rounded-xl border border-slate-700/80 bg-slate-950/80 p-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[10px] font-medium text-slate-400">Latitude</label>
            <input
              type="number"
              step="0.0001"
              value={manualLat}
              onChange={(e) => setManualLat(e.target.value)}
              placeholder="23.0686"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-xs text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-medium text-slate-400">Longitude</label>
            <input
              type="number"
              step="0.0001"
              value={manualLon}
              onChange={(e) => setManualLon(e.target.value)}
              placeholder="72.6536"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-xs text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-medium text-slate-400">Timezone (IANA)</label>
            <input
              type="text"
              value={manualTz}
              onChange={(e) => setManualTz(e.target.value)}
              placeholder="Asia/Kolkata"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-xs text-slate-100"
            />
          </div>
          <div className="sm:col-span-3 flex justify-end">
            <button
              type="button"
              onClick={handleApplyManualCoords}
              className="rounded-lg bg-amber-500/20 px-3 py-1 text-xs font-medium text-amber-200 hover:bg-amber-500/30"
            >
              Apply Coordinates
            </button>
          </div>
        </div>
      )}

      {(error || gpsError) && (
        <p className="text-xs text-rose-400">{error || gpsError}</p>
      )}
    </div>
  );
};
