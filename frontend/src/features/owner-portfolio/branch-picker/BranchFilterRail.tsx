'use client';

import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  BAND_SECTION_ORDER,
  ONBOARDING_ORDER,
  bandLabel,
  onboardingLabel,
  type OnboardingStage,
  type PriorityBand,
} from './priority';

export type BranchFilters = {
  bands: PriorityBand[];
  onboarding: OnboardingStage[];
  brands: string[];
  regions: string[];
  cities: string[];
};

export const EMPTY_FILTERS: BranchFilters = {
  bands: [],
  onboarding: [],
  brands: [],
  regions: [],
  cities: [],
};

export function countActiveBranchFilters(filters: BranchFilters): number {
  return (
    filters.bands.length +
    filters.onboarding.length +
    filters.brands.length +
    filters.regions.length +
    filters.cities.length
  );
}

function toggleValue<T extends string>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
        {title}
      </p>
      {children}
    </div>
  );
}

function FilterPill({
  label,
  count,
  checked,
  onToggle,
}: {
  label: string;
  count?: number;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={checked}
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-[12.5px] font-medium tracking-[-0.01em] transition-colors',
        checked
          ? 'border-[color:var(--blue)] bg-[color:var(--blue)] text-white'
          : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] hover:border-[color:color-mix(in_oklab,var(--blue)_40%,var(--line2))] hover:bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s1))]',
      )}
    >
      <span className="truncate">{label}</span>
      {typeof count === 'number' ? (
        <span
          className={cn(
            'shrink-0 tabular-nums text-[11px]',
            checked ? 'text-white/80' : 'text-[color:var(--t3)]',
          )}
        >
          {count}
        </span>
      ) : null}
    </button>
  );
}

/** Compact filter body for popover / sheet — no sidebar chrome. */
export function BranchFiltersPanel({
  filters,
  onChange,
  bandCounts,
  onboardingCounts,
  brandOptions,
  regionOptions,
  cityOptions,
  citiesDisabledReason,
  className,
}: {
  filters: BranchFilters;
  onChange: (next: BranchFilters) => void;
  bandCounts: Record<PriorityBand, number>;
  onboardingCounts: Record<OnboardingStage, number>;
  brandOptions: string[];
  regionOptions: string[];
  cityOptions: string[];
  citiesDisabledReason?: string | null;
  className?: string;
}) {
  const activeCount = countActiveBranchFilters(filters);

  return (
    <div className={cn('flex flex-col gap-5', className)} aria-label="Store filters">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[14px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            Filters
          </p>
          <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
            {activeCount > 0
              ? `${activeCount} active`
              : 'Status, onboarding, and location'}
          </p>
        </div>
        {activeCount > 0 ? (
          <button
            type="button"
            className="shrink-0 text-[12.5px] font-semibold text-[color:var(--blue)] hover:underline"
            onClick={() => onChange(EMPTY_FILTERS)}
          >
            Clear all
          </button>
        ) : null}
      </div>

      <Section title="Status">
        <div className="flex flex-wrap gap-1.5">
          {BAND_SECTION_ORDER.map((band) => (
            <FilterPill
              key={band}
              label={bandLabel(band)}
              count={bandCounts[band] ?? 0}
              checked={filters.bands.includes(band)}
              onToggle={() =>
                onChange({ ...filters, bands: toggleValue(filters.bands, band) })
              }
            />
          ))}
        </div>
      </Section>

      <Section title="Onboarding">
        <div className="flex flex-wrap gap-1.5">
          {ONBOARDING_ORDER.map((stage) => (
            <FilterPill
              key={stage}
              label={onboardingLabel(stage)}
              count={onboardingCounts[stage] ?? 0}
              checked={filters.onboarding.includes(stage)}
              onToggle={() =>
                onChange({
                  ...filters,
                  onboarding: toggleValue(filters.onboarding, stage),
                })
              }
            />
          ))}
        </div>
      </Section>

      {brandOptions.length > 0 ? (
        <Section title="Brand">
          <div className="flex flex-wrap gap-1.5">
            {brandOptions.map((brand) => (
              <FilterPill
                key={brand}
                label={brand}
                checked={filters.brands.includes(brand)}
                onToggle={() =>
                  onChange({ ...filters, brands: toggleValue(filters.brands, brand) })
                }
              />
            ))}
          </div>
        </Section>
      ) : null}

      {regionOptions.length > 0 ? (
        <Section title="State / region">
          <div className="flex flex-wrap gap-1.5">
            {regionOptions.map((region) => (
              <FilterPill
                key={region}
                label={region}
                checked={filters.regions.includes(region)}
                onToggle={() => {
                  const next = toggleValue(filters.regions, region);
                  onChange({
                    ...filters,
                    regions: next,
                    cities: next.length === 0 ? [] : filters.cities,
                  });
                }}
              />
            ))}
          </div>
        </Section>
      ) : null}

      <Section title="City">
        {filters.regions.length === 0 ? (
          <p className="text-[12.5px] leading-snug text-[color:var(--t2)]">
            {citiesDisabledReason ?? 'Select a state to filter by city.'}
          </p>
        ) : cityOptions.length === 0 ? (
          <p className="text-[12.5px] leading-snug text-[color:var(--t2)]">
            No cities for the selected state.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {cityOptions.map((city) => (
              <FilterPill
                key={city}
                label={city}
                checked={filters.cities.includes(city)}
                onToggle={() =>
                  onChange({ ...filters, cities: toggleValue(filters.cities, city) })
                }
              />
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}

/** @deprecated Prefer BranchFiltersPanel — kept for existing imports. */
export const BranchFilterRail = BranchFiltersPanel;

type Chip = { key: string; label: string; onRemove: () => void };

export function BranchFilterChips({
  filters,
  onChange,
  className,
}: {
  filters: BranchFilters;
  onChange: (next: BranchFilters) => void;
  className?: string;
}) {
  const chips: Chip[] = [
    ...filters.bands.map((band) => ({
      key: `band:${band}`,
      label: bandLabel(band),
      onRemove: () =>
        onChange({ ...filters, bands: filters.bands.filter((b) => b !== band) }),
    })),
    ...filters.onboarding.map((stage) => ({
      key: `onboarding:${stage}`,
      label: onboardingLabel(stage),
      onRemove: () =>
        onChange({
          ...filters,
          onboarding: filters.onboarding.filter((s) => s !== stage),
        }),
    })),
    ...filters.brands.map((brand) => ({
      key: `brand:${brand}`,
      label: brand,
      onRemove: () =>
        onChange({ ...filters, brands: filters.brands.filter((b) => b !== brand) }),
    })),
    ...filters.regions.map((region) => ({
      key: `region:${region}`,
      label: region,
      onRemove: () => {
        const regions = filters.regions.filter((r) => r !== region);
        onChange({
          ...filters,
          regions,
          cities: regions.length === 0 ? [] : filters.cities,
        });
      },
    })),
    ...filters.cities.map((city) => ({
      key: `city:${city}`,
      label: city,
      onRemove: () =>
        onChange({ ...filters, cities: filters.cities.filter((c) => c !== city) }),
    })),
  ];

  if (chips.length === 0) return null;

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={chip.onRemove}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] px-2.5 py-1 text-[12.5px] font-medium text-[color:var(--blue)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s2))]"
          title={`Remove ${chip.label}`}
        >
          {chip.label}
          <X className="size-3 opacity-70" aria-hidden />
        </button>
      ))}
      <button
        type="button"
        className="text-[12.5px] font-semibold text-[color:var(--t2)] hover:text-[color:var(--t1)]"
        onClick={() => onChange(EMPTY_FILTERS)}
      >
        Clear
      </button>
    </div>
  );
}
