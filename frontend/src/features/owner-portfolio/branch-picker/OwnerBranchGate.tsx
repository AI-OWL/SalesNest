'use client';

/**
 * Owner branch gate — sidebar-styled filter rail + catalog for large portfolios.
 */

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Filter, LogOut, Plus, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  fetchOwnerDashboard,
  listDealerships,
  listOwnerManagers,
  selectDealership,
  type OwnerManager,
} from '@/features/owner-portfolio/api';
import { writeActiveUnitId } from '@/lib/auth/roles';
import { useAuthStore } from '@/store/authStore';
import { ENTERPRISE_PAGE_TYPOGRAPHY } from '@/components/layout/enterprisePageChrome';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { AddBranchDialog } from './AddBranchDialog';
import { BranchEmptyState } from './BranchEmptyState';
import { BranchInsightPanel } from './BranchInsightPanel';
import { BranchCatalogSection } from './BranchCatalogTable';
import { AnimatedTableSkeleton } from '@/components/ui/animated-table';
import {
  BranchFilterRail,
  EMPTY_FILTERS,
  type BranchFilters,
} from './BranchFilterRail';
import {
  BAND_SECTION_ORDER,
  bandSectionHint,
  bandSectionTitle,
  scoreBranch,
  type BranchCatalogCard,
  type OnboardingStage,
  type PriorityBand,
} from './priority';

type SortMode = 'priority' | 'name' | 'completion';

const LS_FILTERS_COLLAPSED = 'sn-branch-filters-collapsed';
const RAIL_EXPANDED_PX = 248;
const RAIL_COLLAPSED_PX = 72;

function uniqueSorted(values: (string | null | undefined)[]): string[] {
  return Array.from(
    new Set(values.map((v) => (v || '').trim()).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b));
}

function pickManager(
  unitId: string,
  byOrg: Map<string, OwnerManager[]>,
): OwnerManager | null {
  return (byOrg.get(unitId) ?? [])[0] ?? null;
}

export function OwnerBranchGate() {
  const router = useRouter();
  const qc = useQueryClient();
  const signOut = useAuthStore((s) => s.signOut);

  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortMode>('priority');
  const [filters, setFilters] = useState<BranchFilters>(EMPTY_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(LS_FILTERS_COLLAPSED) === 'true';
    } catch {
      return false;
    }
  });
  const [addOpen, setAddOpen] = useState(false);
  const [inviteIntent, setInviteIntent] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const dealerships = useQuery({
    queryKey: ['owner-dealerships'],
    queryFn: async () => {
      const res = await listDealerships();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load branches');
      return res.data;
    },
  });

  const dashboard = useQuery({
    queryKey: ['owner-dashboard'],
    queryFn: async () => {
      const res = await fetchOwnerDashboard();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load portfolio');
      return res.data;
    },
  });

  const managers = useQuery({
    queryKey: ['owner-managers'],
    queryFn: async () => {
      const res = await listOwnerManagers();
      if (res.error || !res.data) return [] as OwnerManager[];
      return res.data;
    },
  });

  const continueBranch = useMutation({
    mutationFn: async (id: string) => {
      const res = await selectDealership(id);
      if (res.error) throw new Error(res.error);
      writeActiveUnitId(id);
      return id;
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['owner-dashboard'] }),
        qc.invalidateQueries({ queryKey: ['owner-dealerships'] }),
      ]);
      router.push('/owner');
      router.refresh();
    },
  });

  const managersByOrg = useMemo(() => {
    const map = new Map<string, OwnerManager[]>();
    for (const m of managers.data ?? []) {
      if (!m.organization_id) continue;
      const list = map.get(m.organization_id) ?? [];
      list.push(m);
      map.set(m.organization_id, list);
    }
    return map;
  }, [managers.data]);

  const allCards = useMemo(() => {
    const rows = dealerships.data ?? [];
    const metricsById = new Map(
      (dashboard.data?.stores ?? []).map((s) => [s.dealership_id, s] as const),
    );
    const lagByName = new Map(
      (dashboard.data?.manager_lag ?? []).map((m) => [m.dealership_name, m.lag_label] as const),
    );

    return rows.map((d) =>
      scoreBranch(
        d,
        metricsById.get(d.id) ?? null,
        lagByName.get(d.name),
        pickManager(d.id, managersByOrg),
      ),
    );
  }, [dealerships.data, dashboard.data, managersByOrg]);

  const bandCounts = useMemo(() => {
    const counts: Record<PriorityBand, number> = {
      critical: 0,
      watch: 0,
      new: 0,
      healthy: 0,
    };
    for (const c of allCards) counts[c.band] += 1;
    return counts;
  }, [allCards]);

  const onboardingCounts = useMemo(() => {
    const counts: Record<OnboardingStage, number> = {
      not_started: 0,
      behind: 0,
      in_progress: 0,
      ready: 0,
    };
    for (const c of allCards) counts[c.onboarding] += 1;
    return counts;
  }, [allCards]);

  const brandOptions = useMemo(
    () => uniqueSorted(allCards.map((c) => c.dealership.brand)),
    [allCards],
  );
  const regionOptions = useMemo(
    () => uniqueSorted(allCards.map((c) => c.dealership.location_region)),
    [allCards],
  );
  const cityOptions = useMemo(() => {
    const pool =
      filters.regions.length === 0
        ? []
        : allCards.filter(
            (c) =>
              c.dealership.location_region &&
              filters.regions.includes(c.dealership.location_region),
          );
    return uniqueSorted(pool.map((c) => c.dealership.location_city));
  }, [allCards, filters.regions]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_FILTERS_COLLAPSED, String(railCollapsed));
    } catch {
      /* ignore */
    }
  }, [railCollapsed]);

  useEffect(() => {
    if (!selectedId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedId]);

  // Drop city filters that no longer match selected states.
  useEffect(() => {
    if (filters.cities.length === 0) return;
    const allowed = new Set(cityOptions);
    const next = filters.cities.filter((c) => allowed.has(c));
    if (next.length !== filters.cities.length) {
      setFilters((prev) => ({ ...prev, cities: next }));
    }
  }, [cityOptions, filters.cities]);

  const filteredCards = useMemo(() => {
    let scored = [...allCards];
    const needle = q.trim().toLowerCase();

    if (needle) {
      scored = scored.filter((c) =>
        [
          c.dealership.name,
          c.dealership.brand,
          c.dealership.location_city,
          c.dealership.location_region,
          c.managerName,
          c.managerEmail,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(needle),
      );
    }

    if (filters.bands.length) {
      scored = scored.filter((c) => filters.bands.includes(c.band));
    }
    if (filters.onboarding.length) {
      scored = scored.filter((c) => filters.onboarding.includes(c.onboarding));
    }
    if (filters.brands.length) {
      scored = scored.filter(
        (c) => c.dealership.brand && filters.brands.includes(c.dealership.brand),
      );
    }
    if (filters.regions.length) {
      scored = scored.filter(
        (c) =>
          c.dealership.location_region &&
          filters.regions.includes(c.dealership.location_region),
      );
    }
    if (filters.cities.length) {
      scored = scored.filter(
        (c) =>
          c.dealership.location_city && filters.cities.includes(c.dealership.location_city),
      );
    }

    if (sort === 'name') {
      scored.sort((a, b) => a.dealership.name.localeCompare(b.dealership.name));
    } else if (sort === 'completion') {
      scored.sort(
        (a, b) =>
          (a.metrics?.module_completion_pct ?? -1) - (b.metrics?.module_completion_pct ?? -1),
      );
    } else {
      scored.sort((a, b) => b.priorityScore - a.priorityScore);
    }

    return scored;
  }, [allCards, q, filters, sort]);

  const sections = useMemo(() => {
    return BAND_SECTION_ORDER.map((band) => ({
      band,
      items: filteredCards.filter((c) => c.band === band),
    })).filter((s) => s.items.length > 0);
  }, [filteredCards]);

  const selected: BranchCatalogCard | null =
    filteredCards.find((c) => c.dealership.id === selectedId) ??
    allCards.find((c) => c.dealership.id === selectedId) ??
    null;

  const attentionCount = allCards.filter(
    (c) => c.band === 'critical' || c.band === 'watch',
  ).length;
  const loading = dealerships.isLoading || dashboard.isLoading;
  const isEmpty = !loading && (dealerships.data?.length ?? 0) === 0;
  const activeFilterCount =
    filters.bands.length +
    filters.onboarding.length +
    filters.brands.length +
    filters.regions.length +
    filters.cities.length;

  function handleCreated(id: string, opts?: { invited?: boolean }) {
    if (opts?.invited) {
      setInviteIntent(false);
      // Stay on catalog after inviting an admin for the new branch.
      return;
    }
    const path = inviteIntent
      ? `/owner/locations/setup?unit=${encodeURIComponent(id)}&intent=invite`
      : `/owner/locations/setup?unit=${encodeURIComponent(id)}`;
    setInviteIntent(false);
    router.push(path);
  }

  async function handleLogout() {
    setSigningOut(true);
    try {
      await signOut('/auth/login');
    } finally {
      setSigningOut(false);
    }
  }

  function handleFiltersChange(next: BranchFilters) {
    // When regions cleared, also clear cities.
    if (next.regions.length === 0 && next.cities.length > 0) {
      setFilters({ ...next, cities: [] });
      return;
    }
    setFilters(next);
  }

  function renderFilterRail(opts?: { showLogout?: boolean; collapsible?: boolean }) {
    const collapsible = opts?.collapsible !== false;
    return (
      <BranchFilterRail
        filters={filters}
        onChange={handleFiltersChange}
        bandCounts={bandCounts}
        onboardingCounts={onboardingCounts}
        brandOptions={brandOptions}
        regionOptions={regionOptions}
        cityOptions={cityOptions}
        citiesDisabledReason="Select a state above to filter by city."
        onLogout={opts?.showLogout === false ? undefined : () => void handleLogout()}
        signingOut={signingOut}
        collapsed={collapsible ? railCollapsed : false}
        onToggleCollapsed={collapsible ? () => setRailCollapsed((c) => !c) : undefined}
        className="h-full w-full max-w-none border-0"
      />
    );
  }

  return (
    <div
      className={cn(
        ENTERPRISE_PAGE_TYPOGRAPHY,
        'sn-branch-picker relative flex min-h-0 flex-1 overflow-hidden bg-[var(--bg)] text-[color:var(--t1)]',
      )}
      style={
        {
          '--sn-branch-rail-width': `${railCollapsed ? RAIL_COLLAPSED_PX : RAIL_EXPANDED_PX}px`,
        } as CSSProperties
      }
    >
      {loading ? (
        <div className="flex min-h-0 flex-1">
          <div className="relative z-[45] hidden shrink-0 lg:block">
            <aside className="sn-sidebar h-full w-full border-0" aria-hidden>
              <div className="sn-sidebar__logo-row">
                <div className="sn-sidebar__logo-full min-w-0">
                  <SalesNestLogo variant="full" className="text-base sm:text-lg max-w-[min(180px,100%)]" />
                </div>
              </div>
            </aside>
          </div>
          <div className="min-w-0 flex-1 px-4 py-8 sm:px-6 lg:px-8">
            <div className="mb-6 h-8 w-48 animate-pulse rounded bg-[color:var(--s3)]" />
            <div className="mb-8 h-4 w-full max-w-xl animate-pulse rounded bg-[color:var(--s3)]" />
            <AnimatedTableSkeleton columns={7} rows={8} />
          </div>
        </div>
      ) : isEmpty ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[color:var(--line2)] bg-[color:var(--sidebar-rail-bg)] px-4 py-3 sm:px-6">
            <SalesNestLogo variant="full" className="text-base sm:text-lg" />
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleLogout()}
              className="inline-flex h-9 items-center gap-1.5 rounded-[9px] px-3 text-[14px] text-[color:var(--t2)] hover:bg-[color:var(--sn-nav-hover-bg)] hover:text-[color:var(--t1)]"
            >
              <LogOut className="size-4" aria-hidden />
              {signingOut ? 'Signing out…' : 'Log out'}
            </button>
          </header>
          <div className="sn-v3-scrollbar flex-1 overflow-y-auto">
            <BranchEmptyState
              onAddBranch={() => {
                setInviteIntent(false);
                setAddOpen(true);
              }}
              onInviteAdmin={() => {
                setInviteIntent(true);
                setAddOpen(true);
              }}
            />
          </div>
        </div>
      ) : (
        <>
          {/* Desktop: real sidebar chrome for filters */}
          <div
            className={cn(
              'relative hidden shrink-0 lg:block',
              selected ? 'sn-branch-catalog--frosted z-0' : 'z-[45]',
            )}
            aria-hidden={selected ? true : undefined}
          >
            {renderFilterRail()}
          </div>

          <main
            className={cn(
              'sn-v3-scrollbar relative min-w-0 flex-1 overflow-y-auto',
              selected && 'sn-branch-catalog--frosted overflow-hidden',
            )}
            aria-hidden={selected ? true : undefined}
          >
            {/* Mobile top bar (logo lives in filter rail on desktop) */}
            <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-[color:var(--line2)] bg-[color:var(--bg)]/95 px-4 py-3 backdrop-blur-sm lg:hidden">
              <SalesNestLogo variant="full" className="text-base" />
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void handleLogout()}
                className="inline-flex h-9 items-center gap-1.5 rounded-[9px] px-2.5 text-[13px] text-[color:var(--t2)] hover:bg-[color:var(--s2)]"
              >
                <LogOut className="size-3.5" aria-hidden />
                Log out
              </button>
            </div>

            <div className="px-4 pb-12 pt-6 sm:px-6 lg:px-8 lg:pt-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0 max-w-2xl">
                  <p className="text-[13px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t1)]/80">
                    Owner · Branches
                  </p>
                  <h1 className="mt-2 text-[32px] font-semibold leading-[1.15] tracking-[-0.03em] text-[color:var(--t1)] sm:text-[36px]">
                    Pick a branch
                  </h1>
                  <p className="mt-3 text-[16px] leading-relaxed text-[color:var(--t1)]/85">
                    Filter by status and onboarding progress, then open a row for insight before
                    continuing into that branch.
                  </p>
                  <p className="mt-3 text-[15px] text-[color:var(--t1)]/85">
                    <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                      {allCards.length}
                    </span>{' '}
                    branches
                    {attentionCount > 0 ? (
                      <>
                        {' '}
                        ·{' '}
                        <span className="font-semibold text-[color:var(--a)]">
                          {attentionCount} need attention
                        </span>
                      </>
                    ) : null}
                    {filteredCards.length !== allCards.length ? (
                      <>
                        {' '}
                        · showing{' '}
                        <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                          {filteredCards.length}
                        </span>
                      </>
                    ) : null}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setInviteIntent(false);
                    setAddOpen(true);
                  }}
                  className={cn(
                    SETTINGS_PRIMARY_BUTTON,
                    'inline-flex h-12 shrink-0 items-center gap-2 px-5 text-[15px]',
                  )}
                >
                  <Plus className="size-5" aria-hidden />
                  Add a branch
                </button>
              </div>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={() => setFiltersOpen(true)}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 text-[15px] font-medium text-[color:var(--t1)] lg:hidden"
                >
                  <Filter className="size-5 opacity-80" aria-hidden />
                  Filters
                  {activeFilterCount > 0 ? (
                    <span className="rounded-[6px] bg-[color:var(--bt)] px-2 py-0.5 text-[13px] font-semibold text-[color:var(--blue)]">
                      {activeFilterCount}
                    </span>
                  ) : null}
                </button>

                <label
                  className={cn(
                    'flex min-w-0 flex-1 items-center gap-3 rounded-[10px] border border-[color:var(--line2)]',
                    'bg-[color:var(--s2)] px-4 py-3',
                    'focus-within:border-[color:var(--blue)]/50',
                  )}
                >
                  <Search className="size-5 shrink-0 text-[color:var(--t1)]/55" aria-hidden />
                  <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Search branch, city, manager, or email…"
                    className="w-full bg-transparent text-[16px] tracking-[-0.01em] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t1)]/45"
                  />
                  {q ? (
                    <button
                      type="button"
                      onClick={() => setQ('')}
                      className="text-[color:var(--t1)]/55 hover:text-[color:var(--t1)]"
                    >
                      <X className="size-5" aria-hidden />
                    </button>
                  ) : null}
                </label>

                <div className="flex shrink-0 gap-1 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-1.5">
                  {(
                    [
                      ['priority', 'Priority'],
                      ['completion', 'Completion'],
                      ['name', 'A–Z'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSort(id)}
                      className={cn(
                        'rounded-[8px] px-3.5 py-2 text-[14px] font-medium tracking-[-0.01em] transition-colors',
                        sort === id
                          ? 'bg-[color:var(--sn-nav-active-bg)] text-[color:var(--sn-nav-active-fg)]'
                          : 'text-[color:var(--t1)]/80 hover:text-[color:var(--t1)]',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredCards.length === 0 ? (
                <p className="mt-12 text-center text-[16px] text-[color:var(--t1)]/85">
                  No branches match these filters.{' '}
                  <button
                    type="button"
                    className="font-semibold text-[color:var(--blue)] hover:underline"
                    onClick={() => {
                      setFilters(EMPTY_FILTERS);
                      setQ('');
                    }}
                  >
                    Clear filters
                  </button>
                </p>
              ) : (
                <div className="mt-8 space-y-10">
                  {sections.map((section) => (
                    <BranchCatalogSection
                      key={section.band}
                      band={section.band}
                      title={bandSectionTitle(section.band)}
                      hint={bandSectionHint(section.band)}
                      items={section.items}
                      selectedId={selectedId}
                      onSelect={setSelectedId}
                    />
                  ))}
                </div>
              )}
            </div>
          </main>
        </>
      )}

      <AnimatePresence>
        {filtersOpen ? (
          <>
            <motion.button
              type="button"
              aria-label="Close filters"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/50 lg:hidden"
              onClick={() => setFiltersOpen(false)}
            />
            <motion.div
              initial={{ x: -20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -20, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-y-0 left-0 z-50 flex w-[min(100%,228px)] flex-col shadow-xl lg:hidden"
            >
              {renderFilterRail({ showLogout: false, collapsible: false })}
              <div className="border-t border-[color:var(--sidebar-rail-border)] bg-[color:var(--sidebar-rail-bg)] p-3">
                <button
                  type="button"
                  onClick={() => setFiltersOpen(false)}
                  className={cn(SETTINGS_PRIMARY_BUTTON, 'w-full')}
                >
                  Show {filteredCards.length} branches
                </button>
              </div>
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {selected ? (
          <BranchInsightPanel
            key={selected.dealership.id}
            card={selected}
            continuing={continueBranch.isPending}
            onClose={() => setSelectedId(null)}
            onContinue={() => continueBranch.mutate(selected.dealership.id)}
            onSetup={() =>
              router.push(
                `/owner/locations/setup?unit=${encodeURIComponent(selected.dealership.id)}`,
              )
            }
          />
        ) : null}
      </AnimatePresence>

      <AddBranchDialog
        open={addOpen}
        defaultInvite={inviteIntent}
        onOpenChange={(v) => {
          setAddOpen(v);
          if (!v) setInviteIntent(false);
        }}
        onCreated={handleCreated}
      />
    </div>
  );
}
