'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ClipboardList } from 'lucide-react';
import {
  fetchOwnerDashboard,
  listOwnerManagers,
} from '@/features/owner-portfolio/api';
import { buildCoachingActionsModel } from '@/features/owner-portfolio/coaching-actions/model';
import { FlaggedRepsTab } from '@/features/owner-portfolio/coaching-actions/FlaggedRepsTab';
import { ManagerEngagementTab } from '@/features/owner-portfolio/coaching-actions/ManagerEngagementTab';
import { SuggestedInterventionsTab } from '@/features/owner-portfolio/coaching-actions/SuggestedInterventionsTab';
import { WhatIfSimulatorTab } from '@/features/owner-portfolio/coaching-actions/WhatIfSimulatorTab';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { cn } from '@/lib/utils';

const SECTION_TABS = [
  { id: 'flagged' as const, label: 'Flagged Reps' },
  { id: 'managers' as const, label: 'Manager Engagement' },
  { id: 'interventions' as const, label: 'Suggested Interventions' },
  { id: 'what-if' as const, label: 'What-If Simulator' },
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

  const dash = useQuery({
    queryKey: ['owner-dashboard'],
    queryFn: async () => {
      const res = await fetchOwnerDashboard();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load portfolio');
      return res.data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const managers = useQuery({
    queryKey: ['owner-managers'],
    queryFn: async () => {
      const res = await listOwnerManagers();
      if (res.error) return [];
      return res.data ?? [];
    },
    staleTime: 60_000,
  });

  const model = useMemo(() => {
    if (!dash.data) return null;
    return buildCoachingActionsModel(
      dash.data,
      managers.data ?? [],
      dash.data.fingerprints,
    );
  }, [dash.data, managers.data]);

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

  if (dash.isLoading && !dash.data) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <RouteMorphLoading label="Loading coaching & actions" variant="embedded" />
      </div>
    );
  }

  if (dash.isError) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">
            Could not load Coaching & Actions
          </p>
          <p className="mt-1.5 text-[13px] text-[color:var(--t2)]">
            {(dash.error as Error)?.message ?? 'Please try again.'}
          </p>
        </div>
      </div>
    );
  }

  if (!model) return null;

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
            Owner · Executive Suite
          </p>
          <h1 className="mt-1 flex items-center gap-2.5 text-[28px] font-bold leading-[1.08] tracking-[-0.04em] text-[color:var(--t1)]">
            <ClipboardList className="size-7 text-[color:var(--blue)]" aria-hidden />
            Coaching & Actions
          </h1>
          <p className="mt-1 max-w-2xl text-[13px] text-[color:var(--t2)]">
            Where insight becomes work for {model.groupName} — flagged coaching queues, manager
            engagement, store interventions, and what-if scenarios before you spend the hours.
          </p>
        </div>
      </header>

      <div className="mt-5 border-b border-[color:var(--line2)]">
        <PageSectionTabBar
          tabs={SECTION_TABS}
          active={section}
          onChange={handleSectionChange}
          ariaLabel="Coaching and actions sections"
          className="overflow-x-auto"
        />
      </div>

      <div className="mt-5 space-y-5 sm:space-y-6">
        {section === 'flagged' ? <FlaggedRepsTab model={model} /> : null}
        {section === 'managers' ? <ManagerEngagementTab model={model} /> : null}
        {section === 'interventions' ? <SuggestedInterventionsTab model={model} /> : null}
        {section === 'what-if' ? <WhatIfSimulatorTab model={model} /> : null}
      </div>
    </div>
  );
}
