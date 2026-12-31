'use client';

import { useCallback, useMemo, type ComponentType } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { LINK_BTN, useHuddleToast } from '@/components/overview/huddleUi';
import { cn } from '@/lib/utils';
import { AnalyticsHeader } from './AnalyticsHeader';
import { useFilterOptions } from './api';
import { CoursesHatchTab } from './CoursesHatchTab';
import { RealCallsTab } from './RealCallsTab';
import { RepPerformanceTab } from './RepPerformanceTab';
import { RevenueActivationTab } from './RevenueActivationTab';
import { parseView, viewQuery, type ViewState } from './state';
import { TeamsRooftopsTab } from './TeamsRooftopsTab';
import type { AnalyticsFilters, Tab } from './types';
import { HubContext } from './ui';

const VIEWS: Record<Tab, ComponentType> = {
  'revenue-activation': RevenueActivationTab,
  teams: TeamsRooftopsTab,
  reps: RepPerformanceTab,
  'real-calls': RealCallsTab,
  courses: CoursesHatchTab,
};

export function AnalyticsHub() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const qs = params.toString();
  const view = useMemo(() => parseView(new URLSearchParams(qs)), [qs]);
  const { data: options } = useFilterOptions(view.filters.rooftop_id);
  const { show, node } = useHuddleToast();

  const update = useCallback(
    (next: Partial<ViewState>) => {
      const url = `${pathname}?${viewQuery({ ...view, ...next })}`;
      if (next.tab && next.tab !== view.tab) router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    },
    [router, pathname, view],
  );
  const setFilters = useCallback((f: Partial<AnalyticsFilters>) => update({ filters: { ...view.filters, ...f } }), [update, view.filters]);
  const hub = useMemo(() => ({ view, options, update, setFilters, toast: show }), [view, options, update, setFilters, show]);
  const View = VIEWS[view.tab];

  return (
    <HubContext.Provider value={hub}>
      <HatchLearnDashboardShell innerClassName="px-4 sm:px-7">
        <div className="sn-coaching w-full min-w-0">
          <AnalyticsHeader />
          <div role="tabpanel" aria-label="Analytics">
            <View />
          </div>
          {options?.viewer === 'manager' ? (
            <Link href="/analytics/classic" className={cn(LINK_BTN, 'mt-6')}>
              Open classic analytics
            </Link>
          ) : null}
        </div>
      </HatchLearnDashboardShell>
      {node}
    </HubContext.Provider>
  );
}
