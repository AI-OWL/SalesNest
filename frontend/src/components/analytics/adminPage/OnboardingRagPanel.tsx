'use client';

import { AnalyticsCard, CardHeading } from '@/components/analytics/analyticsUi';
import type { DnaSummary } from '@/lib/analytics/onboardingAnalyticsDerived';

export function OnboardingRagPanel({ summary }: { summary: DnaSummary }) {
  return (
    <AnalyticsCard className="min-w-0">
      <CardHeading
        title="Document indexing"
        subtitle="RAG jobs claimed by this org — powers onboarding autofill and DNA enrichment."
      />
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-4 py-3 text-center">
          <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
            This month
          </p>
          <p className="mt-1 text-[22px] font-semibold tabular-nums text-[color:var(--t1)]">
            {summary.ragJobsThisMonth}
          </p>
          <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">RAG jobs</p>
        </div>
        <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-4 py-3 sm:col-span-2">
          <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
            {summary.ragJobsThisMonth > 0
              ? 'Documents uploaded during onboarding or gap-fill are indexed to improve DNA scores and module suggestions.'
              : 'No indexing jobs this month — upload decks or run gap-fill with files to refresh DNA context.'}
          </p>
        </div>
      </div>
      {summary.coachTips.length > 0 ? (
        <div className="mt-4 rounded-[10px] border border-[color:color-mix(in_oklab,var(--blue)_20%,var(--line2))] bg-[color:var(--bt)]/30 px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--blue)]">
            Coach tip
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t1)]">
            {summary.coachTips[0]}
          </p>
        </div>
      ) : null}
    </AnalyticsCard>
  );
}
