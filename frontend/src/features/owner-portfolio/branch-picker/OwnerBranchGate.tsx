'use client';

/**
 * Owner stores / locations catalog — filter rail + grouped store list.
 */

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Building2, CheckCircle2, Plus, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  fetchOwnerDashboard,
  listDealerships,
  listOwnerManagers,
  type OwnerManager,
} from '@/features/owner-portfolio/api';
import { persistOwnerBranchSelection } from '@/features/owner-portfolio/branch/useOwnerBranch';
import { api } from '@/lib/api/authFetch';
import {
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import { AddBranchDialog } from '@/features/owner-portfolio/AddBranchDialog';
import { OwnerPageHeader } from '@/features/owner-portfolio/OwnerPageHeader';
import {
  OwnerKpiBreakdownDrawer,
  useOwnerKpiDrawer,
} from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { BranchEmptyState } from './BranchEmptyState';
import { BranchInsightPanel } from './BranchInsightPanel';
import { BranchCatalogSection } from './BranchCatalogTable';
import { BranchFiltersBar } from './BranchFiltersBar';
import {
  EMPTY_FILTERS,
  type BranchFilters,
} from './BranchFilterRail';
import {
  BAND_SECTION_ORDER,
  bandLabel,
  bandSectionHint,
  bandSectionTitle,
  onboardingLabel,
  scoreBranch,
  type BranchCatalogCard,
  type OnboardingStage,
  type PriorityBand,
} from './priority';

type SortMode = 'priority' | 'name' | 'completion';
type CatalogKpiKind = 'stores' | 'attention' | 'ready';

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

export function OwnerStoreCatalog() {
  const router = useRouter();
  const qc = useQueryClient();

  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortMode>('priority');
  const [filters, setFilters] = useState<BranchFilters>(EMPTY_FILTERS);
  const [addOpen, setAddOpen] = useState(false);
  const [inviteIntent, setInviteIntent] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const kpi = useOwnerKpiDrawer<CatalogKpiKind>();

  const dealerships = useQuery({
    queryKey: ['owner-dealerships'],
    queryFn: async () => {
      const res = await listDealerships();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load stores');
      return res.data;
    },
  });

  const dashboard = useQuery({
    queryKey: ['owner-dashboard', 'portfolio'],
    queryFn: async () => {
      const res = await fetchOwnerDashboard({ portfolio: true });
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load portfolio');
      return res.data;
    },
  });

  const managers = useQuery({
    queryKey: ['owner-managers', 'portfolio'],
    queryFn: async () => {
      const res = await listOwnerManagers({ portfolio: true });
      if (res.error || !res.data) return [] as OwnerManager[];
      return res.data;
    },
  });

  const invitations = useQuery({
    queryKey: ['owner-invitations'],
    queryFn: async () => {
      const res = await api.get<{
        invitations: Array<{
          organization_id: string;
          email: string;
          role: string;
          status: string;
        }>;
      }>('/api/owner/invitations');
      if (res.error || !res.data) return { invitations: [] };
      return res.data;
    },
  });

  const continueBranch = useMutation({
    mutationFn: (id: string) => persistOwnerBranchSelection(qc, id),
    onSuccess: () => {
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

  const pendingInviteByOrg = useMemo(() => {
    const map = new Map<string, string>();
    const storeIds = new Set((dealerships.data ?? []).map((d) => d.id));
    const rows = Array.isArray(invitations.data)
      ? invitations.data
      : invitations.data &&
          typeof invitations.data === 'object' &&
          Array.isArray((invitations.data as { invitations?: unknown }).invitations)
        ? (invitations.data as { invitations: Array<{
            organization_id: string;
            email: string;
            role: string;
            status: string;
          }> }).invitations
        : [];
    for (const inv of rows) {
      const role = (inv.role || '').toLowerCase();
      if (inv.status !== 'pending') continue;
      if (role !== 'admin' && role !== 'manager') continue;
      if (!inv.email) continue;
      if (inv.organization_id && storeIds.has(inv.organization_id)) {
        map.set(inv.organization_id, inv.email);
      } else if (storeIds.size === 1) {
        map.set([...storeIds][0]!, inv.email);
      }
    }
    return map;
  }, [invitations.data, dealerships.data]);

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
        pendingInviteByOrg.get(d.id) ?? null,
      ),
    );
  }, [dealerships.data, dashboard.data, managersByOrg, pendingInviteByOrg]);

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
  const loading =
    ((dealerships.isPending || dealerships.isFetching) && dealerships.data === undefined) ||
    ((dashboard.isPending || dashboard.isFetching) && dashboard.data === undefined);
  const isEmpty = !loading && (dealerships.data?.length ?? 0) === 0;

  function handleCreated(id: string, opts?: { invited?: boolean; setupSelf?: boolean }) {
    setInviteIntent(false);
    if (opts?.setupSelf) {
      router.push(`/onboarding/owner/dna?units=${encodeURIComponent(id)}`);
      return;
    }
    if (opts?.invited) {
      return;
    }
    router.push('/owner/locations');
  }

  function handleFiltersChange(next: BranchFilters) {
    if (next.regions.length === 0 && next.cities.length > 0) {
      setFilters({ ...next, cities: [] });
      return;
    }
    setFilters(next);
  }

  if (loading) return null;

  return (
    <div className={cn(ENTERPRISE_PAGE_TYPOGRAPHY, 'relative px-5 pb-12 pt-7 sm:px-7 sm:pt-8')}>
      {isEmpty ? (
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
      ) : (
        <div className="min-w-0">
          <OwnerPageHeader
            eyebrow="Stores"
            title="Stores & locations"
            subtitle="Find stores by status, then open one to dig in."
            meta={
              <>
                <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                  {allCards.length}
                </span>{' '}
                store{allCards.length !== 1 ? 's' : ''}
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
              </>
            }
            action={
              <button
                type="button"
                onClick={() => {
                  setInviteIntent(false);
                  setAddOpen(true);
                }}
                className={cn(SETTINGS_PRIMARY_BUTTON, 'inline-flex shrink-0 items-center gap-2')}
              >
                <Plus className="size-4" aria-hidden />
                Add a store
              </button>
            }
          />

          <div className="mt-5">
            <PeopleKpiRow
              metrics={[
                {
                  title: 'Stores',
                  value: String(allCards.length),
                  caption:
                    filteredCards.length !== allCards.length
                      ? `Showing ${filteredCards.length}`
                      : 'In your group',
                  icon: Building2,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
                  onClick: () => kpi.toggle('stores'),
                  selected: kpi.kind === 'stores',
                },
                {
                  title: 'Need attention',
                  value: String(attentionCount),
                  caption: 'Critical or watch',
                  icon: AlertTriangle,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
                  onClick: () => {
                    setFilters((prev) => ({
                      ...prev,
                      bands:
                        kpi.kind === 'attention'
                          ? []
                          : (['critical', 'watch'] as const).slice(),
                    }));
                    kpi.toggle('attention');
                  },
                  selected: kpi.kind === 'attention',
                },
                {
                  title: 'Ready',
                  value: String(onboardingCounts.ready),
                  caption: 'Onboarding complete',
                  icon: CheckCircle2,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
                  onClick: () => {
                    setFilters((prev) => ({
                      ...prev,
                      onboarding: kpi.kind === 'ready' ? [] : ['ready'],
                    }));
                    kpi.toggle('ready');
                  },
                  selected: kpi.kind === 'ready',
                },
              ]}
            />
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
            <BranchFiltersBar
              filters={filters}
              onChange={handleFiltersChange}
              bandCounts={bandCounts}
              onboardingCounts={onboardingCounts}
              brandOptions={brandOptions}
              regionOptions={regionOptions}
              cityOptions={cityOptions}
              className="min-w-0 shrink-0"
            />

            <label
              className={cn(
                'flex min-w-0 flex-1 items-center gap-2.5 rounded-[10px] border border-[color:var(--line2)]',
                'bg-[color:var(--s2)] px-3.5 py-2.5',
                'focus-within:border-[color:var(--blue)]/50',
              )}
            >
              <Search className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search store, city, manager, or email…"
                className="w-full bg-transparent text-sn-base text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]"
              />
              {q ? (
                <button
                  type="button"
                  onClick={() => setQ('')}
                  className="text-[color:var(--t3)] hover:text-[color:var(--t1)]"
                >
                  <X className="size-4" aria-hidden />
                </button>
              ) : null}
            </label>

            <div className="flex shrink-0 gap-1 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-1">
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
                    'rounded-[8px] px-3 py-1.5 text-sn-sm font-medium transition-colors',
                    sort === id
                      ? 'bg-[color:var(--sn-nav-active-bg)] text-[color:var(--sn-nav-active-fg)]'
                      : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredCards.length === 0 ? (
            <p className="mt-12 text-center text-sn-base text-[color:var(--t2)]">
              No stores match these filters.{' '}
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
            <div className="mt-6 space-y-8">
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
        </div>
      )}

      <OwnerKpiBreakdownDrawer
        open={kpi.kind != null}
        value={
          kpi.kind === 'stores'
            ? String(allCards.length)
            : kpi.kind === 'attention'
              ? String(attentionCount)
              : kpi.kind === 'ready'
                ? String(onboardingCounts.ready)
                : undefined
        }
        onClose={() => {
          if (kpi.kind === 'attention') {
            setFilters((prev) => ({ ...prev, bands: [] }));
          }
          if (kpi.kind === 'ready') {
            setFilters((prev) => ({ ...prev, onboarding: [] }));
          }
          kpi.clear();
        }}
        title={
          kpi.kind === 'attention'
            ? 'Stores that need you this week'
            : kpi.kind === 'ready'
              ? 'Onboarding complete'
              : 'Portfolio of stores'
        }
        why={
          kpi.kind === 'attention'
            ? 'Critical and watch bands come from training telemetry: stalled hires, low completion, or a manager backlog. Tap a store to open its report.'
            : kpi.kind === 'ready'
              ? 'Ready means Hatch onboarding finished. These rooftops can take traffic on the current DNA and modules.'
              : 'Every rooftop you own. Band is live health; onboarding is setup progress. Tap a store to inspect it.'
        }
        stats={
          kpi.kind === 'attention'
            ? [
                {
                  label: 'Needs attention',
                  value: String(allCards.filter((c) => c.band === 'critical').length),
                },
                {
                  label: 'Warning',
                  value: String(allCards.filter((c) => c.band === 'watch').length),
                },
                { label: 'All stores', value: String(allCards.length) },
              ]
            : kpi.kind === 'ready'
              ? [
                  { label: 'Ready', value: String(onboardingCounts.ready) },
                  { label: 'In progress', value: String(onboardingCounts.in_progress) },
                  { label: 'Behind', value: String(onboardingCounts.behind) },
                ]
              : BAND_SECTION_ORDER.slice(0, 3).map((band) => ({
                  label: bandLabel(band),
                  value: String(allCards.filter((c) => c.band === band).length),
                }))
        }
        groups={
          kpi.kind === 'stores'
            ? BAND_SECTION_ORDER.map((band) => {
                const rows = allCards.filter((c) => c.band === band);
                return {
                  title: bandSectionTitle(band),
                  count: rows.length,
                  hint: bandSectionHint(band),
                  items: rows.map((c) => ({
                    id: c.dealership.id,
                    title: c.dealership.name,
                    detail: [
                      c.dealership.brand,
                      onboardingLabel(c.onboarding),
                      c.highlights[0]?.label,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                    trailing: bandLabel(c.band),
                    onSelect: () => {
                      setSelectedId(c.dealership.id);
                      kpi.clear();
                    },
                  })),
                };
              })
            : undefined
        }
        items={
          kpi.kind === 'attention' || kpi.kind === 'ready'
            ? (kpi.kind === 'attention'
                ? allCards.filter((c) => c.band === 'critical' || c.band === 'watch')
                : allCards.filter((c) => c.onboarding === 'ready')
              ).map((c) => ({
                id: c.dealership.id,
                title: c.dealership.name,
                detail: [
                  c.dealership.brand,
                  c.dealership.location_city,
                  c.highlights[0]?.detail || c.reasons[0],
                ]
                  .filter(Boolean)
                  .join(' · '),
                trailing: kpi.kind === 'ready' ? onboardingLabel(c.onboarding) : bandLabel(c.band),
                onSelect: () => {
                  setSelectedId(c.dealership.id);
                  kpi.clear();
                },
              }))
            : undefined
        }
        empty={
          kpi.kind === 'attention'
            ? 'No critical or watch stores. The catalog is healthy or still gathering data.'
            : kpi.kind === 'ready'
              ? 'No store has finished Hatch onboarding yet.'
              : 'No stores in this catalog.'
        }
        footer={
          kpi.kind === 'attention'
            ? 'Next: open the store and finish DNA, invite a manager, or clear the coaching backlog.'
            : kpi.kind === 'ready'
              ? 'Next: compare these rooftops on Benchmarking. They are the ones ready to copy playbooks from.'
              : 'Next: start with Needs attention, then Needs setup stores that have no telemetry yet.'
        }
      />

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
