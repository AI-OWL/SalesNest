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
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { OwnerPageLoading } from '@/features/owner-portfolio/OwnerPageLoading';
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

export function OwnerLeaderboardsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const audience = parseAudience(searchParams.get('section'));
  const insight = parseInsight(searchParams.get('insight'));
  const [selection, setSelection] = useState<LeaderboardSelection | null>(null);
  const kpi = useOwnerKpiDrawer<'rooftops' | 'salesreps' | 'managers' | 'score'>();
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
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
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

  if (!model) return <OwnerPageLoading />;

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow="Executive Suite"
        title="Leaderboards"
        subtitle={`Rank rooftops and people by training performance across ${model.groupName}. Select anyone for a full report.`}
      />

      <OwnerPageStack
        kpis={
          <PeopleKpiRow
            metrics={[
              {
                title: 'Rooftops',
                value: String(model.storeCount),
                caption: 'Ranked branches',
                icon: Building2,
                iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
                onClick: () => {
                  if (kpi.kind !== 'rooftops') handleAudienceChange('branches');
                  kpi.toggle('rooftops');
                },
                selected: kpi.kind === 'rooftops',
              },
              {
                title: 'Sales reps',
                value: String(model.salesReps.length),
                caption: 'On the people board',
                icon: Users,
                iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
                onClick: () => {
                  if (kpi.kind !== 'salesreps') handleAudienceChange('salesreps');
                  kpi.toggle('salesreps');
                },
                selected: kpi.kind === 'salesreps',
              },
              {
                title: 'Managers',
                value: String(model.managers.length),
                caption: 'Store admins ranked',
                icon: UserCog,
                iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
                onClick: () => {
                  if (kpi.kind !== 'managers') handleAudienceChange('managers');
                  kpi.toggle('managers');
                },
                selected: kpi.kind === 'managers',
              },
              {
                title: 'Avg score',
                value:
                  model.portfolio.avgRepScore != null
                    ? String(model.portfolio.avgRepScore)
                    : '0',
                caption: 'Portfolio session quality',
                icon: Trophy,
                iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
                onClick: () => {
                  if (kpi.kind !== 'score') handleAudienceChange('users');
                  kpi.toggle('score');
                },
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
            className="min-w-max gap-6 sm:gap-7"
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
      <OwnerKpiBreakdownDrawer
        open={kpi.kind != null}
        onClose={kpi.clear}
        value={
          kpi.kind === 'rooftops'
            ? String(model.storeCount)
            : kpi.kind === 'salesreps'
              ? String(model.salesReps.length)
              : kpi.kind === 'managers'
                ? String(model.managers.length)
                : kpi.kind === 'score'
                  ? model.portfolio.avgRepScore != null
                    ? String(model.portfolio.avgRepScore)
                    : '0'
                  : undefined
        }
        title={
          kpi.kind === 'rooftops'
            ? 'Rooftops by rank'
            : kpi.kind === 'salesreps'
              ? 'Sales reps by rank'
              : kpi.kind === 'managers'
                ? 'Managers by rank'
                : 'Users by composite score'
        }
        subtitle={`${model.groupName} · tap a row for the full report`}
        why={
          kpi.kind === 'rooftops'
            ? 'Rank uses live LMS readiness, not invented close rate. Click a rooftop for the same report you get from the table.'
            : kpi.kind === 'salesreps'
              ? 'Rank follows quiz and band. Weak skills and pinpointer tell you what to coach before you open the report.'
              : kpi.kind === 'managers'
                ? 'Engagement rank is review lag and pending queue, not a personality score. Disengaged managers are the ones blocking coaching hours.'
                : 'Score is the Hatch composite when both role and activity exist. Missing scores mean that person is not ranked on training yet.'
        }
        stats={
          kpi.kind === 'rooftops'
            ? [
                { label: 'Rooftops', value: String(model.rooftops.length) },
                {
                  label: 'Top readiness',
                  value:
                    model.rooftops[0]?.readinessAvg != null
                      ? String(model.rooftops[0].readinessAvg)
                      : '0',
                },
                {
                  label: 'Below 40',
                  value: String(
                    model.rooftops.filter((r) => r.readinessAvg != null && r.readinessAvg < 40)
                      .length,
                  ),
                },
              ]
            : kpi.kind === 'salesreps'
              ? [
                  { label: 'Reps', value: String(model.salesReps.length) },
                  { label: 'Ready', value: String(model.salesReps.filter((r) => r.band === 'green').length) },
                  { label: 'At risk', value: String(model.salesReps.filter((r) => r.band === 'red').length) },
                ]
              : kpi.kind === 'managers'
                ? [
                    { label: 'Managers', value: String(model.managers.length) },
                    {
                      label: 'Disengaged',
                      value: String(model.managers.filter((m) => m.disengaged).length),
                    },
                    {
                      label: 'Pending reviews',
                      value: String(model.managers.reduce((n, m) => n + m.pendingReviews, 0)),
                    },
                  ]
                : [
                    { label: 'Users', value: String(model.users.length) },
                    {
                      label: 'With score',
                      value: String(model.users.filter((u) => u.score != null).length),
                    },
                    {
                      label: 'Top score',
                      value: model.users[0]?.score != null ? String(model.users[0].score) : '0',
                    },
                  ]
        }
        items={
          kpi.kind === 'rooftops'
            ? model.rooftops.map((r) => ({
                id: r.id,
                title: r.store,
                detail: [r.brand, r.risk].filter(Boolean).join(' · '),
                trailing: r.readinessAvg != null ? `#${r.rank} · ${r.readinessAvg}` : `#${r.rank}`,
                onSelect: () => {
                  setSelection({ kind: 'rooftop', row: r });
                  kpi.clear();
                },
              }))
            : kpi.kind === 'salesreps'
              ? model.salesReps.map((r) => ({
                  id: r.id,
                  title: r.name,
                  detail: [r.store, r.pinpointer || r.weakSkills.slice(0, 2).join(', ')].filter(Boolean).join(' · '),
                  trailing: r.quizScore != null ? `#${r.rank} · ${r.quizScore}` : `#${r.rank}`,
                  onSelect: () => {
                    setSelection({ kind: 'salesrep', row: r });
                    kpi.clear();
                  },
                }))
              : kpi.kind === 'managers'
                ? model.managers.map((r) => ({
                    id: r.id,
                    title: r.name,
                    detail: [r.store, r.lagLabel, r.disengaged ? 'Disengaged' : null]
                      .filter(Boolean)
                      .join(' · '),
                    trailing: `${r.pendingReviews} pending`,
                    onSelect: () => {
                      setSelection({ kind: 'manager', row: r });
                      kpi.clear();
                    },
                  }))
                : model.users.map((r) => ({
                    id: r.id,
                    title: r.name,
                    detail: `${r.store} · ${r.role}${r.detail ? ` · ${r.detail}` : ''}`,
                    trailing: r.score != null ? `#${r.rank} · ${r.score}` : `#${r.rank}`,
                    onSelect: () => {
                      setSelection({ kind: 'user', row: r });
                      kpi.clear();
                    },
                  }))
        }
        empty="No ranked rows yet. Hatch needs quizzes or reviews before a board can sort."
        footer="Next: tap a name to open the report, then assign coaching from that rooftop."
      />

      <LeaderboardReportDrawer selection={selection} onClose={() => setSelection(null)} />
    </div>
  );
}
