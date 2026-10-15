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
import { OwnerDeliveryPatterns } from '@/features/delivery-coaching/OwnerDeliveryPatterns';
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
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { OwnerPageLoading } from '@/features/owner-portfolio/OwnerPageLoading';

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
  const { activeId } = useOwnerActiveBranch();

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

  if (!model) return <OwnerPageLoading />;

  const flaggedOpenRows = model.flaggedReps.filter((r) => !r.assigned);
  const disengagedRows = model.managerEngagement.filter((m) => m.disengaged);
  const openInterventionRows = model.interventions.filter((i) => !i.scheduled);
  const criticalFlags = flaggedOpenRows.filter((r) => r.urgency === 'critical');
  const highFlags = flaggedOpenRows.filter((r) => r.urgency === 'high');
  const mediumFlags = flaggedOpenRows.filter((r) => r.urgency === 'medium');
  const openKpi = (kind: 'flagged' | 'disengaged' | 'suggestions', tab: SectionId) => {
    if (kpi.kind !== kind) handleSectionChange(tab);
    kpi.toggle(kind);
  };
  const flagItem = (r: (typeof flaggedOpenRows)[number]) => ({
    id: r.id,
    title: r.name,
    detail: [r.store, r.issue, r.suggestedManager ? `Ask ${r.suggestedManager}` : null]
      .filter(Boolean)
      .join(' · '),
    trailing: r.dueDate ?? r.urgency,
  });
  const flaggedGroups = [
    { title: 'Critical', count: criticalFlags.length, hint: 'Owner today', items: criticalFlags.map(flagItem) },
    { title: 'High', count: highFlags.length, hint: 'This week', items: highFlags.map(flagItem) },
    { title: 'Medium', count: mediumFlags.length, items: mediumFlags.map(flagItem) },
  ];

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow="Executive Suite"
        title="Coaching & Actions"
        subtitle={`Flagged reps, manager follow-through, and what-if scenarios for ${model.groupName}.`}
      />

      <OwnerDeliveryPatterns />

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
                onClick: () => openKpi('flagged', 'flagged'),
                selected: kpi.kind === 'flagged',
              },
              {
                title: 'Disengaged managers',
                value: String(disengagedRows.length),
                caption: `${model.managerEngagement.length} managers tracked`,
                icon: UserCog,
                iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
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
        value={
          kpi.kind === 'flagged'
            ? String(flaggedOpenRows.length)
            : kpi.kind === 'disengaged'
              ? String(disengagedRows.length)
              : kpi.kind === 'suggestions'
                ? String(openInterventionRows.length)
                : undefined
        }
        title={
          kpi.kind === 'flagged'
            ? 'Unassigned coaching flags'
            : kpi.kind === 'disengaged'
              ? 'Managers falling behind'
              : 'Suggestions not scheduled'
        }
        subtitle={model.groupName}
        why={
          kpi.kind === 'flagged'
            ? 'These LMS flags have no owner. Until a manager is assigned, the rep stays in the queue and the store keeps the same skill gap.'
            : kpi.kind === 'disengaged'
              ? 'These managers are slow on reviews or showing a friction signal. Coaching hours sit in their queue instead of reaching the floor.'
              : 'These store recommendations are still unscheduled. They stay suggestions until someone books the hours.'
        }
        stats={
          kpi.kind === 'flagged'
            ? [
                { label: 'Unassigned', value: String(flaggedOpenRows.length) },
                { label: 'Critical', value: String(criticalFlags.length) },
                { label: 'In queue', value: String(model.flaggedReps.length), hint: 'Includes assigned' },
              ]
            : kpi.kind === 'disengaged'
              ? [
                  { label: 'Disengaged', value: String(disengagedRows.length) },
                  {
                    label: 'Pending reviews',
                    value: String(disengagedRows.reduce((n, m) => n + m.pendingReviews, 0)),
                  },
                  { label: 'Managers', value: String(model.managerEngagement.length) },
                ]
              : [
                  { label: 'Open', value: String(openInterventionRows.length) },
                  {
                    label: 'Scheduled',
                    value: String(model.interventions.length - openInterventionRows.length),
                  },
                  {
                    label: 'Flagged reps',
                    value: String(openInterventionRows.reduce((n, i) => n + i.flaggedCount, 0)),
                  },
                ]
        }
        groups={kpi.kind === 'flagged' ? flaggedGroups : undefined}
        items={
          kpi.kind === 'disengaged'
            ? disengagedRows.map((m) => ({
                id: m.id,
                title: m.manager,
                detail: [m.store, m.frictionSignalType, m.lagLabel].filter(Boolean).join(' · '),
                trailing: `${m.pendingReviews} pending`,
              }))
            : kpi.kind === 'suggestions'
              ? openInterventionRows.map((i) => ({
                  id: i.id,
                  title: i.store,
                  detail: [i.recommendation, i.impactLabel].filter(Boolean).join(' · '),
                  trailing: `${i.flaggedCount} flagged`,
                }))
              : undefined
        }
        empty={
          kpi.kind === 'flagged'
            ? 'Every LMS flag already has a manager. Watch engagement so reviews do not stall.'
            : kpi.kind === 'disengaged'
              ? 'No disengagement signals. Managers are clearing reviews on time.'
              : 'Every suggestion is scheduled. Track follow-through on Flagged Reps.'
        }
        footer={
          kpi.kind === 'flagged'
            ? 'Next: assign each critical flag on the Flagged Reps tab before the next quiz window.'
            : kpi.kind === 'disengaged'
              ? 'Next: open Manager Engagement and clear the oldest pending reviews first.'
              : 'Next: schedule the highest flagged-count store on Suggested Interventions.'
        }
      />
    </div>
  );
}
