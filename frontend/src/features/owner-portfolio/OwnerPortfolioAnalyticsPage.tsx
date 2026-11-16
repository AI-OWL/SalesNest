'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { AnalyticsMotionProvider, TIMELINE } from '@/components/analytics/ui/motion';
import { Reveal } from '@/components/analytics/ui/Reveal';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { DealershipSwitcher } from '@/features/owner-portfolio/branch/DealershipSwitcher';
import { ownerPathShowsPortfolioAll } from '@/features/owner-portfolio/branch/ownerPath';
import { OwnerPeopleReadinessPage } from '@/features/owner-portfolio/OwnerPeopleReadinessPage';
import { OwnerBenchmarkingPage } from '@/features/owner-portfolio/OwnerBenchmarkingPage';
import { OwnerLeaderboardsPage } from '@/features/owner-portfolio/OwnerLeaderboardsPage';
import { OwnerCoachingActionsPage } from '@/features/owner-portfolio/OwnerCoachingActionsPage';
import { OwnerCostAnalysisPage } from '@/features/owner-portfolio/OwnerCostAnalysisPage';
import {
  normalizeOwnerAnalyticsArea,
  OWNER_ANALYTICS_AREAS,
  type OwnerAnalyticsArea,
} from '@/lib/analytics/ownerAnalyticsUrlState';
import {
  OWNER_ANALYTICS_AREA_META,
  OWNER_ANALYTICS_BODY_CLASS,
  OWNER_ANALYTICS_PAGE_CLASS,
  OWNER_ANALYTICS_PRIMARY_TAB_ROW,
  OWNER_ANALYTICS_TAB_BAR_CLASS,
  OWNER_ANALYTICS_TITLE_CLASS,
} from '@/features/owner-portfolio/ownerAnalyticsChrome';
import { cn } from '@/lib/utils';

function AnalyticsAreaPanel({
  areaId,
  active,
  children,
}: {
  areaId: OwnerAnalyticsArea;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <div
      id={`owner-analytics-area-${areaId}`}
      hidden={!active}
      className={cn(!active && 'hidden')}
    >
      {children}
    </div>
  );
}

export function OwnerPortfolioAnalyticsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const area = useMemo(
    () => normalizeOwnerAnalyticsArea(searchParams.get('area')),
    [searchParams],
  );
  const meta = OWNER_ANALYTICS_AREA_META[area];

  const [mountedAreas, setMountedAreas] = useState<Record<OwnerAnalyticsArea, boolean>>({
    people: area === 'people',
    benchmarking: area === 'benchmarking',
    leaderboards: area === 'leaderboards',
    coaching: area === 'coaching',
    cost: area === 'cost',
  });

  const replaceArea = useCallback(
    (next: OwnerAnalyticsArea) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('area', next);
      params.delete('section');
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  useEffect(() => {
    if (searchParams.get('area')) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set('area', area);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- normalize bare /owner/analytics once
  }, [searchParams]);

  useEffect(() => {
    setMountedAreas((prev) => (prev[area] ? prev : { ...prev, [area]: true }));
  }, [area]);

  return (
    <AnalyticsMotionProvider sequence="idle" quickActive={false}>
      <div className={cn(OWNER_ANALYTICS_PAGE_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
          <header className="flex flex-col gap-5">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
              <Reveal delay={TIMELINE.headerTitle} className="min-w-0 flex-1">
                <h1 className={OWNER_ANALYTICS_TITLE_CLASS}>{meta.title}</h1>
              </Reveal>

              <Reveal
                delay={TIMELINE.headerControls}
                className="flex w-full min-w-0 shrink flex-col items-stretch gap-2.5 sm:w-auto sm:items-end"
              >
                <DealershipSwitcher
                  placement="header"
                  showPortfolioAll={ownerPathShowsPortfolioAll(pathname ?? '')}
                />
              </Reveal>
            </div>

            <Reveal delay={TIMELINE.headerControls} className={OWNER_ANALYTICS_PRIMARY_TAB_ROW}>
              <PageSectionTabBar
                tabs={OWNER_ANALYTICS_AREAS}
                active={area}
                onChange={replaceArea}
                ariaLabel="Portfolio analytics sections"
                className={OWNER_ANALYTICS_TAB_BAR_CLASS}
                selectedTone="blue"
              />
            </Reveal>
          </header>

          <div className={OWNER_ANALYTICS_BODY_CLASS}>
            {mountedAreas.people ? (
              <AnalyticsAreaPanel areaId="people" active={area === 'people'}>
                <OwnerPeopleReadinessPage embedded />
              </AnalyticsAreaPanel>
            ) : null}
            {mountedAreas.benchmarking ? (
              <AnalyticsAreaPanel areaId="benchmarking" active={area === 'benchmarking'}>
                <OwnerBenchmarkingPage embedded />
              </AnalyticsAreaPanel>
            ) : null}
            {mountedAreas.leaderboards ? (
              <AnalyticsAreaPanel areaId="leaderboards" active={area === 'leaderboards'}>
                <OwnerLeaderboardsPage embedded />
              </AnalyticsAreaPanel>
            ) : null}
            {mountedAreas.coaching ? (
              <AnalyticsAreaPanel areaId="coaching" active={area === 'coaching'}>
                <OwnerCoachingActionsPage embedded />
              </AnalyticsAreaPanel>
            ) : null}
            {mountedAreas.cost ? (
              <AnalyticsAreaPanel areaId="cost" active={area === 'cost'}>
                <OwnerCostAnalysisPage embedded />
              </AnalyticsAreaPanel>
            ) : null}
          </div>
        </div>
      </div>
    </AnalyticsMotionProvider>
  );
}