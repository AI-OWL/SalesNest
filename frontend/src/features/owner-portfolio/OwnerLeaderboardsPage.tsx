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
  { id: 'branches' as const, label: 'Branches', icon: Building2 },
  { id: 'managers' as const, label: 'Managers', icon: UserCog },
  { id: 'salesreps' as const, label: 'Sales Reps', icon: Users },
  { id: 'users' as const, label: 'Users', icon: Trophy },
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

  const dash = useQuery({
    queryKey: ['owner-dashboard', 'leaderboards'],
    queryFn: async () => {
      const res = await fetchOwnerDashboard({ portfolio: true });
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load portfolio');
      return res.data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const people = useQuery({
    queryKey: ['owner-people-readiness', 'leaderboards'],
    queryFn: async () => {
      const res = await fetchPeopleReadiness();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load people');
      return res.data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const coaching = useQuery({
    queryKey: ['owner-coaching-actions', 'leaderboards'],
    queryFn: async () => {
      const res = await fetchCoachingActions();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load coaching');
      return res.data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const training = useQuery({
    queryKey: ['owner-training-dna', 'leaderboards'],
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
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">
            Could not load Leaderboards
          </p>
          <p className="mt-1.5 text-[13px] text-[color:var(--t2)]">
            {(dash.error as Error)?.message ??
              (people.error as Error)?.message ??
              'Please try again.'}
          </p>
        </div>
      </div>
    );
  }

  if (!model) return null;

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
                    : '—',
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
            className="overflow-x-auto"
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
        title={
          kpi.kind === 'rooftops'
            ? 'Rooftops'
            : kpi.kind === 'salesreps'
              ? 'Sales reps'
              : kpi.kind === 'managers'
                ? 'Managers'
                : 'Users by score'
        }
        subtitle={`Across ${model.groupName}`}
        items={
          kpi.kind === 'rooftops'
            ? model.rooftops.map((r) => ({
                id: r.id,
                title: r.store,
                detail: r.brand,
                trailing: r.readinessAvg != null ? String(r.readinessAvg) : `#${r.rank}`,
                onSelect: () => {
                  setSelection({ kind: 'rooftop', row: r });
                  kpi.clear();
                },
              }))
            : kpi.kind === 'salesreps'
              ? model.salesReps.map((r) => ({
                  id: r.id,
                  title: r.name,
                  detail: r.store,
                  trailing: `#${r.rank}`,
                  onSelect: () => {
                    setSelection({ kind: 'salesrep', row: r });
                    kpi.clear();
                  },
                }))
              : kpi.kind === 'managers'
                ? model.managers.map((r) => ({
                    id: r.id,
                    title: r.name,
                    detail: r.store,
                    trailing: `#${r.rank}`,
                    onSelect: () => {
                      setSelection({ kind: 'manager', row: r });
                      kpi.clear();
                    },
                  }))
                : model.users.map((r) => ({
                    id: r.id,
                    title: r.name,
                    detail: `${r.store} · ${r.role}`,
                    trailing: r.score != null ? String(r.score) : `#${r.rank}`,
                    onSelect: () => {
                      setSelection({ kind: 'user', row: r });
                      kpi.clear();
                    },
                  }))
        }
      />

      <LeaderboardReportDrawer selection={selection} onClose={() => setSelection(null)} />
    </div>
  );
}
