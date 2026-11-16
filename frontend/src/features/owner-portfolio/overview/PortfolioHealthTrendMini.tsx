'use client';

import Link from 'next/link';
import type { PortfolioTrends } from '@/features/owner-portfolio/api';
import { TrendSparkline } from '@/components/analytics/analyticsUi';
import { ownerAnalyticsHref } from '@/lib/analytics/ownerAnalyticsUrlState';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { ArrowRight, LineChart } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';

export function PortfolioHealthTrendMini({ trends }: { trends: PortfolioTrends }) {
  const series = trends.series ?? [];
  const last7 = series.slice(-7);
  const values = last7.map((p) => p.readiness).filter((n) => Number.isFinite(n));
  const hasHistory = values.length >= 2;

  return (
    <section
      className={cn(
        ENTERPRISE_SURFACE_STATIC,
        'flex min-h-[280px] flex-col rounded-lg p-4 pb-0 sm:p-5 sm:pb-0',
      )}
      aria-label="Health trend"
    >
      <div>
        <h2 className="text-sn-sm font-semibold text-[color:var(--t1)]">Health trend</h2>
        <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">Portfolio average, last 7 days</p>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center py-4">
        {hasHistory ? (
          <TrendSparkline values={values} stroke="var(--blue)" className="h-16 w-full max-w-[280px]" />
        ) : (
          <PeopleEmptyState
            icon={LineChart}
            title="No trend history yet"
            detail="Enrollment and module progress will start the trend line. Check back after reps complete practice."
          />
        )}
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--line2)] py-3 pb-4 text-sn-sm sm:pb-5">
        <Link
          href={ownerAnalyticsHref('people')}
          className="inline-flex items-center gap-1 font-semibold text-[color:var(--blue)] hover:underline"
        >
          Open analytics
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </section>
  );
}