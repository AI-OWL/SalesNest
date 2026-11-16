'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchCoachingActions } from '@/features/owner-portfolio/api';
import { mapCoachingActions } from '@/features/owner-portfolio/coaching-actions/model';
import { ManagerEngagementTab } from '@/features/owner-portfolio/coaching-actions/ManagerEngagementTab';
import { SuggestedInterventionsTab } from '@/features/owner-portfolio/coaching-actions/SuggestedInterventionsTab';
import { WhatIfSimulatorTab } from '@/features/owner-portfolio/coaching-actions/WhatIfSimulatorTab';
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
import { OwnerDeliveryPatterns } from '@/features/delivery-coaching/OwnerDeliveryPatterns';
import { useOwnerKpiDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import { ClipboardList, Lightbulb, UserCog } from 'lucide-react';
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { OwnerPageLoadingShell } from '@/features/owner-portfolio/OwnerPageLoading';
import { ViewMotion } from '@/components/analytics/analyticsUi';
import {
  computeCoachingActionsKpiTotals,
  type CoachingActionsKpiKind,
} from '@/features/owner-portfolio/coaching-actions/coachingActionsKpi';
import { CoachingActionsKpiDrawer } from '@/features/owner-portfolio/coaching-actions/CoachingActionsKpiDrawer';
import {
  CoachingActionReportDrawer,
  type CoachingActionSelection,
} from '@/features/owner-portfolio/coaching-actions/CoachingActionReportDrawer';

const SECTION_TABS = [
  { id: 'managers' as const, label: 'Manager Engagement' },
  { id: 'interventions' as const, label: 'Suggested Interventions' },
  { id: 'what-if' as const, label: 'What If Simulator' },
] as const;

type SectionId = (typeof SECTION_TABS)[number]['id'];

function parseSection(raw: string | null): SectionId {
  if (raw === 'flagged') return 'managers';
  if (raw && SECTION_TABS.some((t) => t.id === raw)) return raw as SectionId;
  return 'managers';
}

type OwnerCoachingActionsPageProps = {
  embedded?: boolean;
};

export function OwnerCoachingActionsPage({ embedded = false }: OwnerCoachingActionsPageProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const section = parseSection(searchParams.get('section'));
  const kpi = useOwnerKpiDrawer<CoachingActionsKpiKind>();
  const [selection, setSelection] = useState<CoachingActionSelection | null>(null);
  const { activeId, active } = useOwnerActiveBranch();

  const coaching = useQuery({
    queryKey: ['owner-coaching-actions', activeId ?? 'all'],
    queryFn: async () => {
      const res = await fetchCoachingActions();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load coaching actions');
      return res.data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const model = useMemo(() => {
    if (!coaching.data) return null;
    return mapCoachingActions(coaching.data);
  }, [coaching.data]);

  const scope = useMemo(
    () => ({ branchName: active?.name ?? null }),
    [active?.name],
  );

  useEffect(() => {
    const param = searchParams.get('section');
    if (!param) return;
    const parsed = parseSection(param);
    if (param !== parsed) {
      const params = new URLSearchParams(searchParams.toString());
      params.set('section', parsed);
      router.replace(`?${params.toString()}`, { scroll: false });
    }
  }, [searchParams, router]);

  const handleSectionChange = useCallback(
    (next: SectionId) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('section', next);
      router.replace(`?${params.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

  if (coaching.isError) {
    return (
      <div className={cn(!embedded && ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-sn-base font-semibold text-[color:var(--t1)]">
            Could not load Coaching & Actions
          </p>
          <p className="mt-1.5 text-sn-sm text-[color:var(--t2)]">
            {(coaching.error as Error)?.message ?? 'Please try again.'}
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
        title="Coaching actions"
        subtitle="Loading manager follow-through…"
      />
    );
  }

  const totals = computeCoachingActionsKpiTotals(model, scope);
  const openKpi = (kind: CoachingActionsKpiKind) => kpi.toggle(kind);

  const pendingCaptionParts = [
    totals.disengagedPending > 0 ? `${totals.disengagedPending} on disengaged managers` : null,
    totals.avgResponseHours != null ? `${totals.avgResponseHours}h avg response` : null,
  ].filter(Boolean);

  const managersCaptionParts = [
    totals.pendingReviews > 0 ? `${totals.pendingReviews} pending reviews` : null,
    totals.disengagedPending > 0 ? `${totals.disengagedPending} on disengaged` : null,
    totals.avgResponseHours != null ? `${totals.avgResponseHours}h avg response` : null,
  ].filter(Boolean);

  const suggestionsCaptionParts = [
    totals.scheduledSuggestions > 0 ? `${totals.scheduledSuggestions} scheduled` : null,
    totals.suggestionFlaggedReps > 0 ? `${totals.suggestionFlaggedReps} flagged reps` : null,
  ].filter(Boolean);

  return (
    <div className={cn(!embedded && ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      {embedded ? null : (
        <OwnerPageHeader
          eyebrow="Executive Suite"
          title="Coaching & Actions"
          subtitle={
            active?.name
              ? `Manager follow-through and store interventions at ${active.name}.`
              : `Manager engagement, interventions, and what-if scenarios for ${model.groupName}.`
          }
        />
      )}

      <OwnerDeliveryPatterns />

      <ViewMotion>
        <OwnerPageStack
          tabBarClassName="border-0"
          kpis={
            <PeopleKpiRow
              singleRow
              metrics={[
                {
                  title: 'Pending reviews',
                  value: String(totals.pendingReviews),
                  caption:
                    totals.pendingReviews === 0
                      ? 'Queues are clear'
                      : pendingCaptionParts.join(' · ') || `${totals.managerCount} managers`,
                  icon: ClipboardList,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
                  onClick: () => openKpi('pending'),
                  selected: kpi.kind === 'pending',
                },
                {
                  title: 'Disengaged',
                  value: String(totals.disengagedManagers),
                  caption:
                    totals.disengagedManagers === 0
                      ? `${totals.managerCount} managers tracked`
                      : managersCaptionParts.join(' · ') || 'Manager friction',
                  icon: UserCog,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
                  onClick: () => openKpi('managers'),
                  selected: kpi.kind === 'managers',
                },
                {
                  title: 'Suggestions',
                  value: String(totals.openSuggestions),
                  caption:
                    totals.openSuggestions === 0
                      ? 'All interventions scheduled'
                      : suggestionsCaptionParts.join(' · ') || 'Store recommendations',
                  icon: Lightbulb,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
                  onClick: () => openKpi('suggestions'),
                  selected: kpi.kind === 'suggestions',
                },
              ]}
            />
          }
          tabs={
            <PageSectionTabBar
              tabs={SECTION_TABS}
              active={section}
              onChange={handleSectionChange}
              ariaLabel="Coaching and actions sections"
              className="overflow-x-auto"
            />
          }
        >
          {section === 'managers' ? (
            <ManagerEngagementTab model={model} onSelect={setSelection} />
          ) : null}
          {section === 'interventions' ? (
            <SuggestedInterventionsTab model={model} onSelect={setSelection} />
          ) : null}
          {section === 'what-if' ? <WhatIfSimulatorTab model={model} /> : null}
        </OwnerPageStack>
      </ViewMotion>

      <CoachingActionsKpiDrawer
        kind={kpi.kind}
        model={model}
        scope={scope}
        onClose={kpi.clear}
      />

      <CoachingActionReportDrawer selection={selection} onClose={() => setSelection(null)} />
    </div>
  );
}
