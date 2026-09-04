'use client';

import { ChevronLeft, ChevronRight, Filter, LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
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

function toggleValue<T extends string>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function FilterNavItem({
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
      className={cn(
        'flex w-full items-center gap-3 rounded-[10px] border-0 bg-transparent px-2.5 py-2.5 text-left',
        'text-[15px] font-medium tracking-[-0.01em] transition-colors',
        checked
          ? 'bg-[color:var(--sn-nav-active-bg)] text-[color:var(--sn-nav-active-fg)]'
          : 'text-[color:var(--t1)] hover:bg-[color:var(--sn-nav-hover-bg)]',
      )}
    >
      <span
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-[5px] border text-[11px]',
          checked
            ? 'border-[color:var(--blue)] bg-[color:var(--blue)] text-white'
            : 'border-[color:color-mix(in_oklab,var(--t1)_35%,transparent)] text-transparent',
        )}
        aria-hidden
      >
        {checked ? '✓' : null}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {typeof count === 'number' ? (
        <span className="shrink-0 rounded-[6px] bg-[color:var(--bt)] px-2 py-0.5 text-[13px] font-semibold tabular-nums text-[color:var(--blue)]">
          {count}
        </span>
      ) : null}
    </button>
  );
}

export function BranchFilterRail({
  filters,
  onChange,
  bandCounts,
  onboardingCounts,
  brandOptions,
  regionOptions,
  cityOptions,
  citiesDisabledReason,
  onLogout,
  signingOut,
  className,
  collapsed = false,
  onToggleCollapsed,
}: {
  filters: BranchFilters;
  onChange: (next: BranchFilters) => void;
  bandCounts: Record<PriorityBand, number>;
  onboardingCounts: Record<OnboardingStage, number>;
  brandOptions: string[];
  regionOptions: string[];
  cityOptions: string[];
  /** Shown when no state is selected so cities stay hidden / gated. */
  citiesDisabledReason?: string | null;
  onLogout?: () => void;
  signingOut?: boolean;
  className?: string;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
}) {
  const activeCount =
    filters.bands.length +
    filters.onboarding.length +
    filters.brands.length +
    filters.regions.length +
    filters.cities.length;
  const collapsible = typeof onToggleCollapsed === 'function';

  return (
    <aside
      className={cn(
        'sn-sidebar sn-branch-filters',
        collapsed && 'sn-sidebar--collapsed',
        className,
      )}
      aria-label="Branch filters"
    >
      <div className="sn-sidebar__logo-row">
        <div className={collapsed ? 'sn-sidebar__logo-mark' : 'sn-sidebar__logo-full min-w-0'}>
          {collapsed ? (
            <SalesNestLogo variant="mark" className="h-8 w-8" />
          ) : (
            <SalesNestLogo variant="full" className="text-lg sm:text-xl max-w-[min(200px,100%)]" />
          )}
        </div>
        {collapsible ? (
          <button
            type="button"
            className="sn-sidebar__collapse-btn hidden lg:flex"
            aria-label={collapsed ? 'Expand filters' : 'Collapse filters'}
            aria-expanded={!collapsed}
            onClick={onToggleCollapsed}
          >
            {collapsed ? (
              <ChevronRight strokeWidth={1.4} className="shrink-0" aria-hidden />
            ) : (
              <ChevronLeft strokeWidth={1.4} className="shrink-0" aria-hidden />
            )}
          </button>
        ) : null}
      </div>

      {collapsed ? (
        <nav className="sn-sidebar__nav-wrap !px-1.5" aria-label="Filters">
          <button
            type="button"
            onClick={onToggleCollapsed}
            title="Expand filters"
            aria-label={
              activeCount > 0 ? `Expand filters, ${activeCount} active` : 'Expand filters'
            }
            className="relative mx-auto flex size-10 items-center justify-center rounded-[10px] text-[color:var(--t1)] hover:bg-[color:var(--sn-nav-hover-bg)]"
          >
            <Filter className="size-4" aria-hidden />
            {activeCount > 0 ? (
              <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-[color:var(--blue)] text-[10px] font-semibold text-white">
                {activeCount > 9 ? '9+' : activeCount}
              </span>
            ) : null}
          </button>
        </nav>
      ) : (
        <nav className="sn-sidebar__nav-wrap sn-v3-scrollbar !px-2" aria-label="Filters">
        <p className="mb-1 mt-3 px-2.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t1)]">
          Status
        </p>
        {BAND_SECTION_ORDER.map((band) => (
          <FilterNavItem
            key={band}
            label={bandLabel(band)}
            count={bandCounts[band] ?? 0}
            checked={filters.bands.includes(band)}
            onToggle={() =>
              onChange({ ...filters, bands: toggleValue(filters.bands, band) })
            }
          />
        ))}

        <p className="mb-1 mt-5 px-2.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t1)]">
          Onboarding
        </p>
        {ONBOARDING_ORDER.map((stage) => (
          <FilterNavItem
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

        {brandOptions.length > 0 ? (
          <>
            <p className="mb-1 mt-5 px-2.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t1)]">
              Brand
            </p>
            {brandOptions.map((brand) => (
              <FilterNavItem
                key={brand}
                label={brand}
                checked={filters.brands.includes(brand)}
                onToggle={() =>
                  onChange({ ...filters, brands: toggleValue(filters.brands, brand) })
                }
              />
            ))}
          </>
        ) : null}

        {regionOptions.length > 0 ? (
          <>
            <p className="mb-1 mt-5 px-2.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t1)]">
              State / region
            </p>
            {regionOptions.map((region) => (
              <FilterNavItem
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
          </>
        ) : null}

        <p className="mb-1 mt-5 px-2.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t1)]">
          City
        </p>
        {filters.regions.length === 0 ? (
          <p className="px-2.5 py-2 text-[14px] leading-snug text-[color:var(--t1)]/80">
            {citiesDisabledReason ?? 'Select a state to see cities.'}
          </p>
        ) : cityOptions.length === 0 ? (
          <p className="px-2.5 py-2 text-[14px] leading-snug text-[color:var(--t1)]/80">
            No cities for the selected state.
          </p>
        ) : (
          cityOptions.map((city) => (
            <FilterNavItem
              key={city}
              label={city}
              checked={filters.cities.includes(city)}
              onToggle={() =>
                onChange({ ...filters, cities: toggleValue(filters.cities, city) })
              }
            />
          ))
        )}

        {activeCount > 0 ? (
          <>
            <div className="sn-sidebar__divider" />
            <button
              type="button"
              className="w-full rounded-[10px] px-2.5 py-2.5 text-left text-[15px] font-medium text-[color:var(--blue)] hover:bg-[color:var(--sn-nav-hover-bg)]"
              onClick={() => onChange(EMPTY_FILTERS)}
            >
              Clear filters
            </button>
          </>
        ) : null}
      </nav>
      )}

      {onLogout ? (
        <div
          className={cn(
            'shrink-0 border-t border-[color:var(--sidebar-rail-border)] bg-[color:var(--sidebar-rail-bg)]',
            collapsed ? 'px-1.5 py-3' : 'px-3 py-3',
          )}
        >
          <button
            type="button"
            disabled={signingOut}
            onClick={onLogout}
            title={collapsed ? (signingOut ? 'Signing out…' : 'Log out') : undefined}
            aria-label={signingOut ? 'Signing out' : 'Log out'}
            className={cn(
              'flex items-center rounded-[10px] text-left text-[15px] font-semibold text-[color:var(--t1)] hover:bg-[color:var(--sn-nav-hover-bg)] disabled:opacity-60',
              collapsed ? 'mx-auto size-10 justify-center' : 'w-full gap-3 px-3 py-3',
            )}
          >
            {collapsed ? (
              <LogOut className="size-4" aria-hidden />
            ) : (
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s3)]">
                <LogOut className="size-4" aria-hidden />
              </span>
            )}
            <span className={cn(collapsed ? 'sr-only' : 'min-w-0 flex-1')}>
              {signingOut ? 'Signing out…' : 'Log out'}
            </span>
          </button>
        </div>
      ) : null}
    </aside>
  );
}
