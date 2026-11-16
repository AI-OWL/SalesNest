'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { OwnerPageHeader } from '@/features/owner-portfolio/OwnerPageHeader';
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
import { cn } from '@/lib/utils';

const AREA_SUBTITLES: Record<OwnerAnalyticsArea, string> = {
  people: 'Ready, watch, and at-risk reps across the portfolio.',
  benchmarking: 'Compare rooftops, peers, and proven playbooks.',
  leaderboards: 'Rankings for branches, managers, and reps.',
  coaching: 'Manager follow-through, interventions, and scenarios.',
  cost: 'Plan usage and Training Hub consumption by rooftop.',
};

export function OwnerPortfolioAnalyticsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const area = useMemo(
    () => normalizeOwnerAnalyticsArea(searchParams.get('area')),
    [searchParams],
  );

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

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow="Analytics"
        title="Portfolio analytics"
        subtitle={AREA_SUBTITLES[area]}
      />

      <PageSectionTabBar
        tabs={OWNER_ANALYTICS_AREAS}
        active={area}
        onChange={replaceArea}
        ariaLabel="Portfolio analytics sections"
        className="mt-6 overflow-x-auto border-b border-[color:var(--line)]"
      />

      <div className="mt-6">
        {area === 'people' ? <OwnerPeopleReadinessPage embedded /> : null}
        {area === 'benchmarking' ? <OwnerBenchmarkingPage embedded /> : null}
        {area === 'leaderboards' ? <OwnerLeaderboardsPage embedded /> : null}
        {area === 'coaching' ? <OwnerCoachingActionsPage embedded /> : null}
        {area === 'cost' ? <OwnerCostAnalysisPage embedded /> : null}
      </div>
    </div>
  );
}
