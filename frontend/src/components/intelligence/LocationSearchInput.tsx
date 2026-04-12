'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Search, MapPin, Loader2, X, Check } from 'lucide-react';
import { authFetch } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';

export interface LocationMatch {
  display_name: string;
  city: string;
  state: string;
  state_code: string;
  metro_area: string;
  lat: number;
  lon: number;
  is_ambiguous: boolean;
  county?: string;
  zip_codes?: string[];
}

interface LocationSearchResponse {
  matches?: LocationMatch[];
  error?: string | null;
}

interface LocationSearchInputProps {
  onLocationConfirmed: (location: LocationMatch) => void;
  placeholder?: string;
}

export function LocationSearchInput({
  onLocationConfirmed,
  placeholder = 'Search city, zip code, or metro area…',
}: LocationSearchInputProps) {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<LocationMatch[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<LocationMatch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleQueryChange = useCallback((value: string) => {
    setQuery(value);
    setSelectedLocation(null);
    setError(null);

    if (value.length < 2) {
      setMatches([]);
      setShowDropdown(false);
      return;
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await authFetch<LocationSearchResponse>(
          `/api/intelligence/location/search?q=${encodeURIComponent(value)}`
        );
        if (res.error) {
          setError(res.error);
          setMatches([]);
        } else {
          const data = res.data;
          if (data?.error) {
            setError(data.error);
            setMatches([]);
          } else {
            setMatches(data?.matches ?? []);
            setError(null);
          }
        }
        setShowDropdown(true);
      } catch {
        setError('Search failed. Please try again.');
      } finally {
        setIsSearching(false);
      }
    }, 400);
  }, []);

  const handleSelect = (location: LocationMatch) => {
    setSelectedLocation(location);
    setQuery(location.display_name);
    setShowDropdown(false);
    setMatches([]);
    onLocationConfirmed(location);
  };

  const handleClear = () => {
    setQuery('');
    setSelectedLocation(null);
    setMatches([]);
    setShowDropdown(false);
    setError(null);
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div
        className={cn(
          'flex items-center gap-3 rounded-xl border px-4 py-3 transition-all',
          selectedLocation
            ? 'border-emerald-500/50 bg-emerald-500/5'
            : 'border-border bg-muted/30 hover:border-border focus-within:border-primary/40'
        )}
      >
        {isSearching ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
        ) : selectedLocation ? (
          <Check className="h-4 w-4 shrink-0 text-emerald-500" />
        ) : (
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
        )}
        <input
          type="text"
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          onFocus={() => matches.length > 0 && setShowDropdown(true)}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          autoComplete="off"
        />
        {query && (
          <button
            type="button"
            onClick={handleClear}
            className="shrink-0 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {error && !showDropdown && <p className="mt-2 text-xs text-destructive">{error}</p>}

      {showDropdown && (matches.length > 0 || error) && (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-72 overflow-auto rounded-xl border border-border bg-popover shadow-lg">
          {matches.length === 0 && error && (
            <div className="px-4 py-3 text-sm text-muted-foreground">{error}</div>
          )}
          {matches.map((match, i) => (
            <button
              key={`${match.city}-${match.state_code}-${i}`}
              type="button"
              onClick={() => handleSelect(match)}
              className="flex w-full items-start gap-3 border-b border-border px-4 py-3.5 text-left transition-colors last:border-0 hover:bg-muted/50"
            >
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">
                  {match.city}, {match.state}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{match.metro_area}</p>
              </div>
              <span className="mt-0.5 shrink-0 text-xs text-muted-foreground">{match.state_code}</span>
            </button>
          ))}
          {matches[0]?.is_ambiguous && (
            <div className="border-t border-amber-500/20 bg-amber-500/10 px-4 py-2">
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Multiple matches found — select the correct one above.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
