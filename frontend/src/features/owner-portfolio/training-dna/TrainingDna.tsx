'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, ClipboardCheck, Dna } from 'lucide-react';
import {
  fetchDnaDiff,
  fetchTrainingDna,
  ownerTrainingDnaQueryKey,
  restoreDnaVersion,
  type DnaDiff,
} from './api';
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
import {
  OwnerKpiBreakdownDrawer,
  useOwnerKpiDrawer,
} from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import { formatPct } from './shared';
import { DnaManagerTab } from './dna/DnaManagerTab';
import { ModuleLibraryTab } from './modules/ModuleLibraryTab';
import { ObjectionBankTab } from './objections/ObjectionBankTab';

type TabId = 'dna' | 'modules' | 'objections';

const SECTION_TABS = [
  { id: 'dna' as const, label: 'Company DNA Manager', icon: Dna },
  { id: 'modules' as const, label: 'Hatch Module Library', icon: BookOpen },
  { id: 'objections' as const, label: 'Objection Bank', icon: ClipboardCheck },
];

/**
 * Owner Training & Company DNA — same chrome as Benchmarking / Agent Briefing.
 */
export function TrainingDna() {
  const [tab, setTab] = useState<TabId>('dna');
  const [diff, setDiff] = useState<DnaDiff | null>(null);
  const kpi = useOwnerKpiDrawer<TabId>();
  const qc = useQueryClient();
  const { activeId } = useOwnerActiveBranch();
  const trainingKey = [...ownerTrainingDnaQueryKey, activeId ?? 'none'] as const;

  const training = useQuery({
    queryKey: trainingKey,
    queryFn: async () => {
      const res = await fetchTrainingDna();
      if (res.error || !res.data) throw new Error(res.error || 'Could not load Training & DNA');
      return res.data;
    },
  });

  const restore = useMutation({
    mutationFn: async ({ itemId, versionId }: { itemId: string; versionId: string }) => {
      const res = await restoreDnaVersion(itemId, versionId, true);
      if (res.error || !res.data) throw new Error(res.error || 'Restore failed');
      return res.data;
    },
    onSuccess: (data) => {
      qc.setQueryData(trainingKey, data);
    },
  });

  const loadDiff = async (itemId: string, fromId: string, toId: string) => {
    const res = await fetchDnaDiff(itemId, fromId, toId);
    if (res.error || !res.data) return;
    setDiff(res.data);
  };

  if (training.isLoading && !training.data) return null;

  if (training.error) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">
            Could not load Training & Company DNA
          </p>
          <p className="mt-1.5 text-[13px] text-[color:var(--t2)]">
            {(training.error as Error)?.message ?? 'Please try again.'}
          </p>
        </div>
      </div>
    );
  }

  if (!training.data) return null;

  const data = training.data;
  const openKpi = (kind: TabId) => {
    if (kpi.kind !== kind) setTab(kind);
    kpi.toggle(kind);
  };
  const drawerItems =
    kpi.kind === 'dna'
      ? data.dna.items
          .filter((i) => i.freshness_status !== 'current')
          .map((i) => ({
            id: i.id,
            title: i.title,
            detail: String(i.freshness_status),
            trailing: `${i.modules_referencing} modules`,
          }))
      : kpi.kind === 'modules'
        ? data.modules.items
            .filter((m) => m.flagged_for_review)
            .map((m) => ({
              id: m.id,
              title: m.title,
              detail: m.flag_reason ?? 'Flagged for review',
              trailing: formatPct(m.completion_rate),
            }))
        : data.objections.categories.map((c) => ({
            id: c.id,
            title: c.name,
            detail: `${c.weak_store_count} weak stores`,
            trailing: formatPct(c.portfolio_avg_pass_rate),
          }));

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow="Executive Suite"
        title="Training & Company DNA"
        subtitle={`DNA, modules, and objections for ${data.group_name}.`}
      />

      <OwnerPageStack
        kpis={
          <PeopleKpiRow
            metrics={[
              {
                title: 'DNA current',
                value: `${data.dna.summary.freshness_pct}%`,
                caption: `${data.dna.summary.stale_count + data.dna.summary.aging_count} aging or stale`,
                icon: Dna,
                iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
                onClick: () => openKpi('dna'),
                selected: kpi.kind === 'dna',
              },
              {
                title: 'Modules',
                value: String(data.modules.summary.total_modules),
                caption: `${data.modules.summary.flagged_count} flagged`,
                icon: BookOpen,
                iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
                onClick: () => openKpi('modules'),
                selected: kpi.kind === 'modules',
              },
              {
                title: 'Weakest objection',
                value: data.objections.summary.weakest_name ?? '—',
                caption: data.objections.summary.weakest_name
                  ? `${formatPct(data.objections.summary.weakest_avg)} pass rate`
                  : `${data.objections.summary.category_count} categories`,
                icon: ClipboardCheck,
                iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
                onClick: () => openKpi('objections'),
                selected: kpi.kind === 'objections',
              },
            ]}
          />
        }
        tabs={
          <PageSectionTabBar
            tabs={SECTION_TABS}
            active={tab}
            onChange={setTab}
            ariaLabel="Training & Company DNA sections"
            className="overflow-x-auto"
          />
        }
      >
        {tab === 'dna' ? (
          <DnaManagerTab
            summary={data.dna.summary}
            items={data.dna.items}
            restoring={restore.isPending}
            diff={diff}
            onRestore={(itemId, versionId) => restore.mutate({ itemId, versionId })}
            onDiff={(itemId, fromId, toId) => {
              void loadDiff(itemId, fromId, toId);
            }}
          />
        ) : null}
        {tab === 'modules' ? (
          <ModuleLibraryTab
            summary={data.modules.summary}
            items={data.modules.items}
            filterOptions={data.modules.filter_options}
            onJumpObjection={() => setTab('objections')}
          />
        ) : null}
        {tab === 'objections' ? (
          <ObjectionBankTab
            summary={data.objections.summary}
            categories={data.objections.categories}
            heatmap={data.objections.heatmap}
            onJumpModule={() => setTab('modules')}
          />
        ) : null}
      </OwnerPageStack>
      <OwnerKpiBreakdownDrawer
        open={kpi.kind != null}
        onClose={kpi.clear}
        title={
          kpi.kind === 'dna'
            ? 'Aging or stale DNA'
            : kpi.kind === 'modules'
              ? 'Flagged modules'
              : 'Objection categories'
        }
        subtitle={
          kpi.kind === 'dna'
            ? 'Sections that are aging, stale, or gapped.'
            : kpi.kind === 'modules'
              ? 'Hatch modules marked for review.'
              : 'Pass rate by objection category, weakest first.'
        }
        items={drawerItems}
      />
    </div>
  );
}
