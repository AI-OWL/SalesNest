'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchCoachingActions } from '@/features/owner-portfolio/api';
import { mapCoachingActions } from '@/features/owner-portfolio/coaching-actions/model';
import { FlaggedRepsTab } from '@/features/owner-portfolio/coaching-actions/FlaggedRepsTab';
import { ManagerEngagementTab } from '@/features/owner-portfolio/coaching-actions/ManagerEngagementTab';
import { SuggestedInterventionsTab } from '@/features/owner-portfolio/coaching-actions/SuggestedInterventionsTab';
import { WhatIfSimulatorTab } from '@/features/owner-portfolio/coaching-actions/WhatIfSimulatorTab';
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
import { AlertTriangle, Lightbulb, UserCog } from 'lucide-react';

const SECTION_TABS = [
  { id: 'flagged' as const, label: 'Flagged Reps' },
  { id: 'managers' as const, label: 'Manager Engagement' },
  { id: 'interventions' as const, label: 'Suggested Interventions' },
  { id: 'what-if' as const, label: 'What If Simulator' },
] as const;

type SectionId = (typeof SECTION_TABS)[number]['id'];

function parseSection(raw: string | null): SectionId {
  if (raw && SECTION_TABS.some((t) => t.id === raw)) return raw as SectionId;
  return 'flagged';
}

export function OwnerCoachingActionsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const section = parseSection(searchParams.get('section'));
  const kpi = useOwnerKpiDrawer<'flagged' | 'disengaged' | 'suggestions'>();

  const coaching = useQuery({
    queryKey: ['owner-coaching-actions'],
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
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">
            Could not load Coaching & Actions
          </p>
          <p className="mt-1.5 text-[13px] text-[color:var(--t2)]">
            {(coaching.error as Error)?.message ?? 'Please try again.'}
          </p>
        </div>
      </div>
    );
  }

  if (!model) return null;

  const flaggedOpenRows = model.flaggedReps.filter((r) => !r.assigned);
  const disengagedRows = model.managerEngagement.filter((m) => m.disengaged);
  const openInterventionRows = model.interventions.filter((i) => !i.scheduled);
  const openKpi = (kind: 'flagged' | 'disengaged' | 'suggestions', tab: SectionId) => {
    if (kpi.kind !== kind) handleSectionChange(tab);
    kpi.toggle(kind);
  };
  const drawerItems =
    kpi.kind === 'flagged'
      ? flaggedOpenRows.map((r) => ({
          id: r.id,
          title: r.name,
          detail: `${r.store} · ${r.issue}`,
          trailing: r.urgency,
        }))
      : kpi.kind === 'disengaged'
        ? disengagedRows.map((m) => ({
            id: m.id,
            title: m.manager,
            detail: m.store,
            trailing: m.lagLabel ?? `${m.pendingReviews} pending`,
          }))
        : openInterventionRows.map((i) => ({
            id: i.id,
            title: i.store,
            detail: i.recommendation,
            trailing: `${i.flaggedCount} flagged`,
          }));

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow="Executive Suite"
        title="Coaching & Actions"
        subtitle={`Flagged reps, manager follow-through, and what-if scenarios for ${model.groupName}.`}
      />

      <OwnerPageStack
        kpis={
          <PeopleKpiRow
            metrics={[
              {
                title: 'Flagged reps',
                value: String(flaggedOpenRows.length),
                caption: `${model.flaggedReps.length} in the coaching queue`,
                icon: AlertTriangle,
                iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
                valueClassName: flaggedOpenRows.length > 0 ? 'text-[color:var(--r)]' : undefined,
                onClick: () => openKpi('flagged', 'flagged'),
                selected: kpi.kind === 'flagged',
              },
              {
                title: 'Disengaged managers',
                value: String(disengagedRows.length),
                caption: `${model.managerEngagement.length} managers tracked`,
                icon: UserCog,
                iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
                valueClassName: disengagedRows.length > 0 ? 'text-[color:var(--a)]' : undefined,
                onClick: () => openKpi('disengaged', 'managers'),
                selected: kpi.kind === 'disengaged',
              },
              {
                title: 'Open suggestions',
                value: String(openInterventionRows.length),
                caption: `${model.interventions.length - openInterventionRows.length} scheduled`,
                icon: Lightbulb,
                iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
                onClick: () => openKpi('suggestions', 'interventions'),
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
        {section === 'flagged' ? <FlaggedRepsTab model={model} /> : null}
        {section === 'managers' ? <ManagerEngagementTab model={model} /> : null}
        {section === 'interventions' ? <SuggestedInterventionsTab model={model} /> : null}
        {section === 'what-if' ? <WhatIfSimulatorTab model={model} /> : null}
      </OwnerPageStack>
      <OwnerKpiBreakdownDrawer
        open={kpi.kind != null}
        onClose={kpi.clear}
        title={
          kpi.kind === 'flagged'
            ? 'Open coaching queue'
            : kpi.kind === 'disengaged'
              ? 'Disengaged managers'
              : 'Open suggestions'
        }
        subtitle={
          kpi.kind === 'flagged'
            ? 'Unassigned LMS flags waiting on a manager.'
            : kpi.kind === 'disengaged'
              ? 'Slow review or bottleneck signals.'
              : 'Store recommendations not yet scheduled.'
        }
        items={drawerItems}
      />
    </div>
  );
}
