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
import { OwnerPageHeader } from '@/features/owner-portfolio/OwnerPageHeader';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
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

  const loading =
    (dash.isLoading && !dash.data) || (people.isLoading && !people.data);

  if (loading) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <RouteMorphLoading label="Loading leaderboards" variant="embedded" />
      </div>
    );
  }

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
        meta={`${model.storeCount} rooftop${model.storeCount === 1 ? '' : 's'} · ${model.salesReps.length} sales reps · ${model.managers.length} managers`}
      />

      <div className="mt-5 border-b border-[color:var(--line2)]">
        <PageSectionTabBar
          tabs={AUDIENCE_TABS}
          active={audience}
          onChange={handleAudienceChange}
          ariaLabel="Leaderboard audiences"
          className="overflow-x-auto"
        />
      </div>

      <div className="mt-5 space-y-5 sm:space-y-6">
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
      </div>

      <LeaderboardReportDrawer selection={selection} onClose={() => setSelection(null)} />
    </div>
  );
}
