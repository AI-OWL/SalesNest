'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Building2, Trophy, UserCog, Users } from 'lucide-react';
import {
  fetchCoachingActions,
  fetchOwnerDashboard,
  fetchPeopleReadiness,
} from '@/features/owner-portfolio/api';
import { mapCoachingActions } from '@/features/owner-portfolio/coaching-actions/model';
import { mapPeopleReadiness } from '@/features/owner-portfolio/people-readiness/model';
import { fetchTrainingDna } from '@/features/owner-portfolio/training-dna/api';
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
import { useOwnerKpiDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
import { ViewMotion } from '@/components/analytics/analyticsUi';
import {
  computeLeaderboardsKpiTotals,
  type LeaderboardsKpiKind,
} from './leaderboards/leaderboardsKpi';
import { LeaderboardsKpiDrawer } from './leaderboards/LeaderboardsKpiDrawer';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { OWNER_EMPTY } from '@/features/owner-portfolio/ownerKpiDisplay';
import { cn } from '@/lib/utils';
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { OwnerPageLoadingShell } from '@/features/owner-portfolio/OwnerPageLoading';
import { BranchesLeaderboardTab } from './leaderboards/BranchesLeaderboardTab';
import {
  LeaderboardReportDrawer,
  type LeaderboardSelection,
} from './leaderboards/LeaderboardReportDrawer';
import {
  ManagersLeaderboardTab,
  SalesRepsLeaderboardTab,
  UsersLeaderboardTab,
} from './leaderboards/PeopleLeaderboardTabs';
import {
  buildLeaderboardsModel,
  type AudienceTab,
  type BranchInsightId,
} from './leaderboards/model';

const AUDIENCE_TABS = [
  { id: 'branches' as const, label: 'Branches' },
  { id: 'managers' as const, label: 'Managers' },
  { id: 'salesreps' as const, label: 'Sales reps' },
  { id: 'users' as const, label: 'Users' },
] as const;

const INSIGHT_IDS: BranchInsightId[] = ['rooftops', 'skill-gaps', 'ramp', 'training-roi'];

function parseAudience(raw: string | null): AudienceTab {
  if (raw && AUDIENCE_TABS.some((t) => t.id === raw)) return raw as AudienceTab;
  return 'branches';
}

function parseInsight(raw: string | null): BranchInsightId {
  if (raw && INSIGHT_IDS.includes(raw as BranchInsightId)) return raw as BranchInsightId;
  return 'rooftops';
}

type OwnerLeaderboardsPageProps = {
  embedded?: boolean;
};

export function OwnerLeaderboardsPage({ embedded = false }: OwnerLeaderboardsPageProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const audience = parseAudience(searchParams.get('section'));
  const insight = parseInsight(searchParams.get('insight'));
  const [selection, setSelection] = useState<LeaderboardSelection | null>(null);
  const kpi = useOwnerKpiDrawer<LeaderboardsKpiKind>();
  const { activeId } = useOwnerActiveBranch();
  const scopeKey = activeId ?? 'all';

  const dash = useQuery({
    queryKey: ['owner-dashboard', 'leaderboards', scopeKey],
    queryFn: async () => {
      const res = await fetchOwnerDashboard({ portfolio: true });
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load portfolio');
      return res.data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const people = useQuery({
    queryKey: ['owner-people-readiness', 'leaderboards', scopeKey],
    queryFn: async () => {
      const res = await fetchPeopleReadiness();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load people');
      return res.data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const coaching = useQuery({
    queryKey: ['owner-coaching-actions', 'leaderboards', scopeKey],
    queryFn: async () => {
      const res = await fetchCoachingActions();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load coaching');
      return res.data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const training = useQuery({
    queryKey: ['owner-training-dna', 'leaderboards', scopeKey],
    queryFn: async () => {
      const res = await fetchTrainingDna();
      if (res.error || !res.data) return null;
      return res.data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const model = useMemo(() => {
    if (!dash.data || !people.data) return null;
    return buildLeaderboardsModel({
      dashboard: dash.data,
      people: mapPeopleReadiness(people.data),
      coaching: coaching.data ? mapCoachingActions(coaching.data) : null,
      trainingDna: training.data ?? null,
    });
  }, [dash.data, people.data, coaching.data, training.data]);

  useEffect(() => {
    const sectionParam = searchParams.get('section');
    const insightParam = searchParams.get('insight');
    const parsedSection = parseAudience(sectionParam);
    const parsedInsight = parseInsight(insightParam);
    const needsSection = sectionParam != null && sectionParam !== parsedSection;
    const needsInsight =
      audience === 'branches' && insightParam != null && insightParam !== parsedInsight;
    if (!needsSection && !needsInsight) return;
    const params = new URLSearchParams(searchParams.toString());
    if (needsSection) params.set('section', parsedSection);
    if (needsInsight) params.set('insight', parsedInsight);
    router.replace(`?${params.toString()}`, { scroll: false });
  }, [searchParams, router, audience]);

  const handleAudienceChange = useCallback(
    (next: AudienceTab) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('section', next);
      if (next !== 'branches') params.delete('insight');
      else if (!params.get('insight')) params.set('insight', 'rooftops');
      router.replace(`?${params.toString()}`, { scroll: false });
      setSelection(null);
    },
    [router, searchParams],
  );

  const handleInsightChange = useCallback(
    (next: BranchInsightId) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('section', 'branches');
      params.set('insight', next);
      router.replace(`?${params.toString()}`, { scroll: false });
      setSelection(null);
    },
    [router, searchParams],
  );

  if (dash.isError || people.isError) {
    return (
      <div className={cn(!embedded && ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-sn-base font-semibold text-[color:var(--t1)]">
            Could not load Leaderboards
          </p>
          <p className="mt-1.5 text-sn-sm text-[color:var(--t2)]">
            {(dash.error as Error)?.message ??
              (people.error as Error)?.message ??
              'Please try again.'}
          </p>
        </div>
      </div>
    );
  }

  if (!model) {
    return (
      <OwnerPageLoadingShell
        embedded={embedded}
        eyebrow="Executive Suite"
        title="Leaderboards"
        subtitle="Loading rankings…"
      />
    );
  }

  const totals = computeLeaderboardsKpiTotals(model);
  const openKpi = (kind: LeaderboardsKpiKind) => kpi.toggle(kind);

  const rooftopCaptionParts = [
    totals.topStoreName && totals.topReadiness != null
      ? `${totals.topStoreName} ${totals.topReadiness}`
      : null,
    totals.belowFloorStores > 0 ? `${totals.belowFloorStores} below 40` : null,
    totals.avgCompletion != null ? `${totals.avgCompletion}% avg modules` : null,
  ].filter(Boolean);

  const repsCaptionParts = [
    totals.repsReady > 0 ? `${totals.repsReady} ready` : null,
    totals.repsAtRisk > 0 ? `${totals.repsAtRisk} at risk` : null,
    totals.topRepQuiz != null ? `top quiz ${totals.topRepQuiz}` : null,
  ].filter(Boolean);

  const managersCaptionParts = [
    totals.managersDisengaged > 0 ? `${totals.managersDisengaged} disengaged` : null,
    totals.pendingReviews > 0 ? `${totals.pendingReviews} pending reviews` : null,
    totals.managerCount > 0 ? `${totals.managerCount} ranked` : null,
  ].filter(Boolean);

  const scoreCaptionParts = [
    totals.usersWithScore > 0 ? `${totals.usersWithScore} scored` : null,
    totals.practiceHoursTotal != null ? `${totals.practiceHoursTotal}h practice` : null,
    totals.skillGapStores > 0 ? `${totals.skillGapStores} skill gaps` : null,
  ].filter(Boolean);

  return (
    <div className={cn(!embedded && ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      {embedded ? null : (
        <OwnerPageHeader
          eyebrow="Executive Suite"
          title="Leaderboards"
          subtitle={`Rank rooftops and people by training performance across ${model.groupName}. Select anyone for a full report.`}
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
                  title: 'Rooftops',
                  value: String(totals.storeCount),
                  caption: rooftopCaptionParts.join(' · ') || 'Ranked by LMS signal',
                  icon: Building2,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
                  onClick: () => openKpi('rooftops'),
                  selected: kpi.kind === 'rooftops',
                },
                {
                  title: 'Sales reps',
                  value: String(totals.salesRepCount),
                  caption: repsCaptionParts.join(' · ') || 'Quiz and readiness band',
                  icon: Users,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
                  onClick: () => openKpi('salesreps'),
                  selected: kpi.kind === 'salesreps',
                },
                {
                  title: 'Managers',
                  value: String(totals.managerCount),
                  caption: managersCaptionParts.join(' · ') || 'Engagement and review queue',
                  icon: UserCog,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
                  onClick: () => openKpi('managers'),
                  selected: kpi.kind === 'managers',
                },
                {
                  title: 'Session quality',
                  value: totals.avgRepScore != null ? String(totals.avgRepScore) : OWNER_EMPTY,
                  caption: scoreCaptionParts.join(' · ') || 'Portfolio composite',
                  icon: Trophy,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
                  onClick: () => openKpi('score'),
                  selected: kpi.kind === 'score',
                },
              ]}
            />
          }
          tabs={
            <PageSectionTabBar
              tabs={AUDIENCE_TABS}
              active={audience}
              onChange={handleAudienceChange}
              ariaLabel="Leaderboard audiences"
              className="min-w-max gap-6 sm:gap-7 overflow-x-auto"
            />
          }
        >
        {audience === 'branches' ? (
          <BranchesLeaderboardTab
            model={model}
            insight={insight}
            onInsightChange={handleInsightChange}
            onSelect={setSelection}
          />
        ) : null}
        {audience === 'managers' ? (
          <ManagersLeaderboardTab model={model} onSelect={setSelection} />
        ) : null}
        {audience === 'salesreps' ? (
          <SalesRepsLeaderboardTab model={model} onSelect={setSelection} />
        ) : null}
        {audience === 'users' ? (
          <UsersLeaderboardTab model={model} onSelect={setSelection} />
        ) : null}
        </OwnerPageStack>
      </ViewMotion>

      <LeaderboardsKpiDrawer kind={kpi.kind} model={model} onClose={kpi.clear} />

      <LeaderboardReportDrawer selection={selection} onClose={() => setSelection(null)} />
    </div>
  );
}
