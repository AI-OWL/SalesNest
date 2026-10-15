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
import { OwnerPageLoading } from '@/features/owner-portfolio/OwnerPageLoading';
import { uiTextPlaceholder } from '@/lib/ui/uiEmptyDash';
import { FRESHNESS_META, formatPct, moduleNeedsReview, moduleReviewDetail } from './shared';
import { DnaManagerTab } from './dna/DnaManagerTab';
import { ModuleLibraryTab } from './modules/ModuleLibraryTab';
import { ObjectionBankTab } from './objections/ObjectionBankTab';

type TabId = 'dna' | 'modules' | 'objections';

const SECTION_TABS = [
  { id: 'dna' as const, label: 'Company Information Manager', icon: Dna },
  { id: 'modules' as const, label: 'Hatch Module Library', icon: BookOpen },
  { id: 'objections' as const, label: 'Objection Bank', icon: ClipboardCheck },
];

/**
 * Owner Training & Company Information — same chrome as Benchmarking / Agent Briefing.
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

  if ((training.isPending || training.isFetching) && !training.data) return <OwnerPageLoading />;

  if (training.error) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-sn-base font-semibold text-[color:var(--t1)]">
            Could not load Training & Company Information
          </p>
          <p className="mt-1.5 text-sn-sm text-[color:var(--t2)]">
            {(training.error as Error)?.message ?? 'Please try again.'}
          </p>
        </div>
      </div>
    );
  }

  if (!training.data) return <OwnerPageLoading />;

  const data = training.data;
  const openKpi = (kind: TabId) => {
    if (kpi.kind !== kind) setTab(kind);
    kpi.toggle(kind);
  };
  const dnaByStatus = (status: string) =>
    data.dna.items
      .filter((i) => i.freshness_status === status)
      .map((i) => ({
        id: i.id,
        title: i.title,
        detail: `${i.modules_referencing} modules still reference this`,
        trailing: FRESHNESS_META[i.freshness_status]?.label ?? String(i.freshness_status),
      }));
  const flaggedModules = data.modules.items
    .filter(moduleNeedsReview)
    .slice()
    .sort((a, b) => (a.completion_rate ?? 101) - (b.completion_rate ?? 101));
  const modulesSummary = data.modules.summary;
  const objectionCats = [...data.objections.categories].sort(
    (a, b) => a.portfolio_avg_pass_rate - b.portfolio_avg_pass_rate,
  );

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow="Executive Suite"
        title="Training & Company Information"
        subtitle={`DNA, modules, and objections for ${data.group_name}.`}
      />

      <OwnerPageStack
        kpis={
          <PeopleKpiRow
            metrics={[
              {
                title: 'DNA current',
                value:
                  data.dna.summary.tracked_count === 0
                    ? '0%'
                    : `${data.dna.summary.freshness_pct}%`,
                caption:
                  data.dna.summary.tracked_count === 0
                    ? data.dna.summary.gap_count > 0
                      ? `${data.dna.summary.gap_count} section${data.dna.summary.gap_count === 1 ? '' : 's'} missing DNA`
                      : 'No DNA sections yet'
                    : `${data.dna.summary.stale_count + data.dna.summary.aging_count} aging or stale`,
                icon: Dna,
                iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
                onClick: () => openKpi('dna'),
                selected: kpi.kind === 'dna',
              },
              {
                title: 'Modules',
                value: String(
                  modulesSummary.flagged_count > 0
                    ? modulesSummary.flagged_count
                    : modulesSummary.total_modules,
                ),
                caption:
                  modulesSummary.total_modules === 0
                    ? 'No Hatch modules in this scope'
                    : modulesSummary.flagged_count > 0
                      ? `${modulesSummary.flagged_count} need review · ${modulesSummary.total_modules} in library`
                      : `${modulesSummary.total_modules} in library`,
                icon: BookOpen,
                iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
                onClick: () => openKpi('modules'),
                selected: kpi.kind === 'modules',
              },
              {
                title: 'Weakest objection',
                value: uiTextPlaceholder(data.objections.summary.weakest_name ?? '') || '—',
                caption: data.objections.summary.weakest_name
                  ? data.objections.summary.weakest_avg != null
                    ? `${formatPct(data.objections.summary.weakest_avg)} pass rate`
                    : 'Not enough attempt data'
                  : data.objections.summary.category_count === 0
                    ? 'Add objections in Company Information'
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
            ariaLabel="Training & Company Information sections"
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
        value={
          kpi.kind === 'dna'
            ? data.dna.summary.tracked_count === 0
              ? '0%'
              : `${data.dna.summary.freshness_pct}%`
            : kpi.kind === 'modules'
              ? String(modulesSummary.flagged_count)
              : kpi.kind === 'objections'
                ? uiTextPlaceholder(data.objections.summary.weakest_name ?? '') || '—'
                : undefined
        }
        title={
          kpi.kind === 'dna'
            ? 'DNA that is not current'
            : kpi.kind === 'modules'
              ? 'Modules flagged for review'
              : 'Objections, weakest first'
        }
        subtitle={data.group_name}
        why={
          kpi.kind === 'dna'
            ? 'Stale or empty DNA is what Hatch trains against. Modules that still reference it will keep teaching last year’s inventory and talk tracks.'
            : kpi.kind === 'modules'
              ? 'Flagged modules need review: low completion, stale content, or not adopted at any store yet. Lowest completion is listed first.'
              : 'Pass rate is portfolio quiz performance on that objection. Weak stores are rooftops below the bank threshold. Fix talk tracks there first.'
        }
        stats={
          kpi.kind === 'dna'
            ? [
                { label: 'Current', value: `${data.dna.summary.freshness_pct}%` },
                { label: 'Stale', value: String(data.dna.summary.stale_count) },
                { label: 'Gaps', value: String(data.dna.summary.gap_count) },
              ]
            : kpi.kind === 'modules'
              ? [
                  { label: 'Need review', value: String(modulesSummary.flagged_count) },
                  { label: 'In library', value: String(modulesSummary.total_modules) },
                  {
                    label: 'Avg completion',
                    value: formatPct(modulesSummary.avg_completion_rate),
                  },
                ]
              : [
                  { label: 'Categories', value: String(data.objections.summary.category_count) },
                  {
                    label: 'Weakest',
                    value: data.objections.summary.weakest_name ?? '',
                  },
                  {
                    label: 'Pass rate',
                    value:
                      data.objections.summary.weakest_name &&
                      data.objections.summary.weakest_avg != null
                        ? formatPct(data.objections.summary.weakest_avg)
                        : '—',
                  },
                ]
        }
        groups={
          kpi.kind === 'dna'
            ? [
                { title: 'Stale', count: dnaByStatus('stale').length, items: dnaByStatus('stale') },
                { title: 'Aging', count: dnaByStatus('aging').length, items: dnaByStatus('aging') },
                { title: 'No content', count: dnaByStatus('gap').length, items: dnaByStatus('gap') },
              ]
            : undefined
        }
        items={
          kpi.kind === 'modules'
            ? flaggedModules.map((m) => ({
                id: m.id,
                title: m.title,
                detail: moduleReviewDetail(m),
                trailing: m.unadopted ? 'Unadopted' : formatPct(m.completion_rate),
              }))
            : kpi.kind === 'objections'
              ? objectionCats.map((c) => ({
                  id: c.id,
                  title: c.name,
                  detail: `${c.weak_store_count} weak store${c.weak_store_count === 1 ? '' : 's'}`,
                  trailing: formatPct(c.portfolio_avg_pass_rate),
                }))
              : undefined
        }
        empty={
          kpi.kind === 'dna'
            ? 'Every DNA section is current. Modules can keep referencing this bank.'
            : kpi.kind === 'modules'
              ? 'No modules are flagged. Completion and content look healthy.'
              : 'No objection categories yet. Hatch will fill this after quizzes land.'
        }
        footer={
          kpi.kind === 'dna'
            ? 'Next: restore or rewrite stale sections on Company Information Manager so modules stop teaching outdated copy.'
            : kpi.kind === 'modules'
              ? 'Next: open the flagged module in Hatch Module Library and either refresh content or push a cleaner version.'
              : 'Next: jump to the weakest category in Objection Bank and update the talk track for those weak stores.'
        }
      />
    </div>
  );
}
