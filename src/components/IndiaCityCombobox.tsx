import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Globe2, MapPin, Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  ALL_INDIA_CITIES,
  findIndiaCity,
  searchIndiaCities,
  type IndiaCityMeta,
} from '../data/indiaLocations';
import { translateIndiaState } from '../i18n';

interface IndiaCityComboboxProps {
  value: string;
  onSelect: (cityName: string, cityMeta?: IndiaCityMeta | null) => void;
  stateFilter?: string;
  includeAllOption?: boolean;
  allLabel?: string;
  placeholder?: string;
  ariaLabel?: string;
  variant?: 'default' | 'navbar' | 'compact';
  className?: string;
}

export function IndiaCityCombobox({
  value,
  onSelect,
  stateFilter = 'All',
  includeAllOption = false,
  allLabel,
  placeholder,
  ariaLabel,
  variant = 'default',
  className = '',
}: IndiaCityComboboxProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 10);
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const results = useMemo(
    () => searchIndiaCities(query, stateFilter, 60),
    [query, stateFilter]
  );

  const selectedMeta = useMemo(
    () => (value && value !== 'All' ? findIndiaCity(value, stateFilter) : null),
    [value, stateFilter]
  );

  const displayValue =
    value === 'All' || !value
      ? allLabel || t('nav.allIndia')
      : selectedMeta
      ? selectedMeta.name
      : value;

  const handleChoose = (cityName: string, meta: IndiaCityMeta | null) => {
    onSelect(cityName, meta);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {variant === 'navbar' ? (
        <button
          type="button"
          aria-label={ariaLabel || t('nav.switchCity')}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-1.5 text-xs font-medium text-[var(--vk-ink)] hover:text-[var(--vk-gold)] transition-colors cursor-pointer max-w-full"
        >
          <MapPin className="w-3.5 h-3.5 text-[var(--vk-gold)] shrink-0" />
          <span className="truncate">{displayValue}</span>
          <ChevronDown className="w-3 h-3 text-[var(--vk-muted)] shrink-0" />
        </button>
      ) : (
        <button
          type="button"
          aria-label={ariaLabel || t('explore.cityLabel')}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={`w-full flex items-center justify-between gap-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] hover:border-[var(--vk-gold)] focus:outline-none focus:border-[var(--vk-primary)] rounded-lg text-left transition-colors cursor-pointer ${
            variant === 'compact' ? 'px-3.5 py-2 text-xs font-medium' : 'px-3.5 py-2.5 text-sm'
          } text-[var(--vk-ink)]`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <MapPin className="w-3.5 h-3.5 text-[var(--vk-gold)] shrink-0" />
            <span className="truncate">
              {displayValue}
              {selectedMeta && variant !== 'compact' ? (
                <span className="text-[var(--vk-muted)] text-xs ml-1.5">
                  · {translateIndiaState(selectedMeta.state, t)}
                </span>
              ) : null}
            </span>
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-[var(--vk-muted)] shrink-0" />
        </button>
      )}

      {open && (
        <div
          className={`absolute z-50 mt-1.5 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl shadow-xl overflow-hidden ${
            variant === 'navbar'
              ? 'right-0 w-72 sm:w-80 max-w-[calc(100vw-2rem)]'
              : 'left-0 right-0 min-w-0 sm:min-w-[260px] max-w-[calc(100vw-2rem)] sm:max-w-sm'
          }`}
        >
          <div className="p-2.5 border-b border-[var(--vk-border)] bg-[var(--vk-bg)] space-y-1.5">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-[var(--vk-muted)] absolute left-2.5 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={placeholder || t('explore.searchCityPlaceholder')}
                className="w-full pl-8 pr-8 py-2 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-md text-xs text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label={t('common.clearAll')}
                  className="absolute right-2 min-w-[28px] min-h-[28px] inline-flex items-center justify-center text-[var(--vk-muted)] hover:text-[var(--vk-ink)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <p className="text-[10px] text-[var(--vk-muted)] flex items-center justify-between px-0.5 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Globe2 className="w-3 h-3 text-[var(--vk-gold)]" />
                {t('explore.panIndiaDatasetCount', { count: ALL_INDIA_CITIES.length })}
              </span>
              {stateFilter && stateFilter !== 'All' && (
                <span className="text-[var(--vk-gold)] font-medium truncate max-w-[115px]">
                  {translateIndiaState(stateFilter, t)}
                </span>
              )}
            </p>
          </div>

          <div className="max-h-64 overflow-y-auto overscroll-contain divide-y divide-[var(--vk-border)]/40">
            {includeAllOption && !query.trim() && (
              <button
                type="button"
                onClick={() => handleChoose('All', null)}
                className={`w-full px-3.5 py-2.5 min-h-[44px] text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${
                  value === 'All'
                    ? 'bg-[var(--vk-beige)] text-[var(--vk-ink)] font-semibold'
                    : 'text-[var(--vk-ink)] hover:bg-[var(--vk-beige)]/60'
                }`}
              >
                <span>{allLabel || t('nav.allIndia')}</span>
                <span className="text-[10px] text-[var(--vk-gold)] font-medium">36 States/UTs</span>
              </button>
            )}

            {results.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-[var(--vk-muted)]">
                {t('common.noData')}
              </div>
            ) : (
              results.map((city) => {
                const isSelected = value.toLowerCase() === city.name.toLowerCase();
                return (
                  <button
                    key={`${city.stateCode}-${city.name}`}
                    type="button"
                    onClick={() => handleChoose(city.name, city)}
                    className={`w-full px-3.5 py-2.5 min-h-[44px] text-left transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--vk-beige)] text-[var(--vk-ink)] font-semibold'
                        : 'text-[var(--vk-ink)] hover:bg-[var(--vk-beige)]/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs truncate">{city.name}</p>
                      <p className="text-[10px] text-[var(--vk-muted)] truncate">
                        {translateIndiaState(city.state, t)}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono text-[var(--vk-muted)] shrink-0 tabular-nums">
                      {city.lat.toFixed(2)}°, {city.lng.toFixed(2)}°
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
