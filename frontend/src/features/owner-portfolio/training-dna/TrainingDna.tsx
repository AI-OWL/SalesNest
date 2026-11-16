'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BookOpen, Dna, Target } from 'lucide-react';
import {
  fetchDnaDiff,
  fetchTrainingDna,
  ownerTrainingDnaQueryKey,
  restoreDnaVersion,
  type DnaDiff,
} from './api';
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
import { useOwnerKpiDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
import { TrainingDnaKpiDrawer } from './TrainingDnaKpiDrawer';
import { computeTrainingDnaKpiTotals, type TrainingDnaKpiKind } from './trainingDnaKpi';
import { ViewMotion } from '@/components/analytics/analyticsUi';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import { OwnerPageLoadingShell } from '@/features/owner-portfolio/OwnerPageLoading';
import { formatPct, TRAINING_DNA_KPI_EMPTY } from './shared';
import { DnaManagerTab } from './dna/DnaManagerTab';
import { ModuleLibraryTab } from './modules/ModuleLibraryTab';
import { normalizeOwnerTrainingView } from '@/lib/owner/ownerTrainingUrlState';

type TabId = 'dna' | 'modules';

const SECTION_TABS_EMBEDDED = [
  { id: 'dna' as const, label: 'Store alignment', icon: Dna },
  { id: 'modules' as const, label: 'Module adoption', icon: BookOpen },
] as const;

const SECTION_TABS_STANDALONE = [
  { id: 'dna' as const, label: 'Company DNA', icon: Dna },
  { id: 'modules' as const, label: 'Modules', icon: BookOpen },
] as const;

export type TrainingDnaProps = {
  embedded?: boolean;
  onOpenDnaEditor?: () => void;
  onOpenCourseLibrary?: () => void;
};

/**
 * Owner Training & Company Information (same chrome as Benchmarking / Agent Briefing).
 */
function parseViewParam(raw: string | null): TabId {
  const v = normalizeOwnerTrainingView(raw);
  return v;
}

export function TrainingDna({
  embedded = false,
  onOpenDnaEditor,
  onOpenCourseLibrary,
}: TrainingDnaProps = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const sectionTabs = embedded ? SECTION_TABS_EMBEDDED : SECTION_TABS_STANDALONE;

  const tabFromUrl = useMemo(() => {
    if (!embedded) return null;
    return parseViewParam(searchParams.get('view'));
  }, [embedded, searchParams]);

  const [tab, setTab] = useState<TabId>(() => tabFromUrl ?? 'modules');

  useEffect(() => {
    if (!embedded || tabFromUrl == null) return;
    setTab((prev) => (prev === tabFromUrl ? prev : tabFromUrl));
  }, [embedded, tabFromUrl]);

  useEffect(() => {
    if (!embedded) return;
    if (searchParams.get('view') !== 'objections') return;
    const params = new URLSearchParams(searchParams.toString());
    params.set('view', 'modules');
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }, [embedded, pathname, router, searchParams]);

  const handleTabChange = useCallback(
    (next: TabId) => {
      setTab(next);
      if (!embedded) return;
      const params = new URLSearchParams(searchParams.toString());
      params.set('area', 'portfolio');
      params.set('view', next);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [embedded, pathname, router, searchParams],
  );
  const [diff, setDiff] = useState<DnaDiff | null>(null);
  const kpi = useOwnerKpiDrawer<TrainingDnaKpiKind>();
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

  if ((training.isPending || training.isFetching) && !training.data) {
    return (
      <OwnerPageLoadingShell
        embedded={embedded}
        eyebrow="Training"
        title="Training & Company Information"
        subtitle="Loading DNA and adoption…"
        kpiCount={3}
      />
    );
  }

  if (training.error) {
    return (
      <div className={cn(!embedded && ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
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

  if (!training.data) {
    return (
      <OwnerPageLoadingShell
        embedded={embedded}
        eyebrow="Training"
        title="Training & Company Information"
        subtitle="Loading DNA and adoption…"
        kpiCount={3}
      />
    );
  }

  const data = training.data;
  const totals = computeTrainingDnaKpiTotals(data);

  const openKpi = (kind: TrainingDnaKpiKind) => {
    kpi.toggle(kind);
  };

  const dnaCaptionParts = [
    totals.storesBehindMaster > 0
      ? `${totals.storesBehindMaster} store${totals.storesBehindMaster === 1 ? '' : 's'} off master`
      : null,
    totals.pendingDnaApprovals > 0
      ? `${totals.pendingDnaApprovals} pending approval`
      : null,
  ].filter(Boolean);

  const riskCaptionParts = [
    totals.stale > 0 ? `${totals.stale} stale` : null,
    totals.gaps > 0 ? `${totals.gaps} empty` : null,
    totals.pendingDnaApprovals > 0 ? `${totals.pendingDnaApprovals} approval` : null,
  ].filter(Boolean);

  const objectionCaptionParts = [
    totals.weakStores > 0
      ? `${totals.weakStores} weak store${totals.weakStores === 1 ? '' : 's'}`
      : null,
    totals.portfolioObjectionPass != null
      ? `${formatPct(totals.portfolioObjectionPass)} portfolio avg`
      : null,
    totals.practiceGapPts != null && totals.practiceGapPts > 0
      ? `${totals.practiceGapPts} pt gap`
      : null,
  ].filter(Boolean);

  return (
    <div className={cn(!embedded && ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      {embedded ? null : (
        <OwnerPageHeader
          eyebrow="Executive Suite"
          title="Training & Company Information"
          subtitle={`DNA and module adoption for ${data.group_name}.`}
        />
      )}

      <ViewMotion>
        <OwnerPageStack
          tabBarClassName="border-0"
          kpis={
            <PeopleKpiRow
              singleRow
              metrics={[
                {
                  title: 'DNA current',
                  value:
                    totals.dnaTracked === 0 ? '0%' : `${Math.round(totals.dnaFreshPct)}%`,
                  caption:
                    totals.dnaTracked === 0
                      ? totals.gaps > 0
                        ? `${totals.gaps} empty section${totals.gaps === 1 ? '' : 's'}`
                        : 'No sections yet'
                      : dnaCaptionParts.join(' · ') || 'All stores aligned',
                  icon: Dna,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
                  onClick: () => openKpi('dna'),
                  selected: kpi.kind === 'dna',
                },
                {
                  title: 'Content at risk',
                  value: String(totals.needsUpdate),
                  caption:
                    totals.needsUpdate > 0
                      ? riskCaptionParts.join(' · ') || 'Sections need refresh'
                      : 'DNA and modules aligned',
                  icon: AlertTriangle,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
                  onClick: () => openKpi('needs_update'),
                  selected: kpi.kind === 'needs_update',
                },
                {
                  title: 'Adoption',
                  value:
                    totals.modulesTotal === 0
                      ? TRAINING_DNA_KPI_EMPTY
                      : formatPct(totals.avgCompletion),
                  caption:
                    totals.modulesTotal === 0
                      ? 'No modules in scope'
                      : [
                          totals.modulesFlagged > 0
                            ? `${totals.modulesFlagged} need review`
                            : null,
                          totals.avgRoleplayPass > 0
                            ? `${formatPct(totals.avgRoleplayPass)} roleplay`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || `${totals.modulesTotal} in library`,
                  icon: BookOpen,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
                  onClick: () => openKpi('modules'),
                  selected: kpi.kind === 'modules',
                },
                {
                  title: 'Practice gap',
                  value:
                    totals.weakestPassPct != null
                      ? formatPct(totals.weakestPassPct)
                      : TRAINING_DNA_KPI_EMPTY,
                  caption:
                    objectionCaptionParts.length > 0
                      ? objectionCaptionParts.join(' · ')
                      : totals.objectionCategories > 0
                        ? `${totals.objectionCategories} categories`
                        : 'Add objections in DNA',
                  icon: Target,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
                  onClick: () => openKpi('objections'),
                  selected: kpi.kind === 'objections',
                },
              ]}
            />
          }
          tabs={
            <PageSectionTabBar
              tabs={sectionTabs}
              active={tab}
              onChange={handleTabChange}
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
              onOpenDnaEditor={onOpenDnaEditor}
            />
          ) : null}
          {tab === 'modules' ? (
            <ModuleLibraryTab
              summary={data.modules.summary}
              items={data.modules.items}
              filterOptions={data.modules.filter_options}
              onOpenCourseLibrary={onOpenCourseLibrary}
            />
          ) : null}
        </OwnerPageStack>
      </ViewMotion>

      <TrainingDnaKpiDrawer kind={kpi.kind} data={data} onClose={kpi.clear} />
    </div>
  );
}
