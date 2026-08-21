'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { EmptyPanel, ViewMotion } from '@/components/analytics/analyticsUi';
import { DnaAreaHealthChart } from '@/components/analytics/adminPage/DnaAreaHealthChart';
import { DnaGapPriorityChart } from '@/components/analytics/adminPage/DnaGapPriorityChart';
import { DnaQuickWinsPanel } from '@/components/analytics/adminPage/DnaQuickWinsPanel';
import { DnaReadinessBlockersPanel } from '@/components/analytics/adminPage/DnaReadinessBlockersPanel';
import {
  OnboardingAnalyticsHeader,
  type OnboardingView,
} from '@/components/analytics/adminPage/onboardingAnalyticsUi';
import {
  ADMIN_SPLIT_3_2_GRID,
  AdminBlock,
  AdminDetailTable,
  AdminPill,
  AdminSplitCol,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { Input } from '@/components/ui/input';
import type { OrgTrainingReadiness } from '@/lib/api/orgReadiness';
import {
  buildAreaRows,
  buildDnaSummary,
  buildGapRows,
  scoreTone,
  truncateMissing,
} from '@/lib/analytics/onboardingAnalyticsDerived';
import type { ProfileStrengthGapsWire } from '@/types/companyDna';

type Props = {
  gaps: ProfileStrengthGapsWire | null;
  readiness: OrgTrainingReadiness | null;
};

export function OnboardingDnaAnalyticsSection({ gaps, readiness }: Props) {
  const [view, setView] = useState<OnboardingView>('overview');
  const [query, setQuery] = useState('');

  const summary = useMemo(() => buildDnaSummary(gaps, readiness), [gaps, readiness]);
  const areas = useMemo(() => buildAreaRows(gaps), [gaps]);
  const gapRows = useMemo(() => buildGapRows(gaps), [gaps]);

  const q = query.trim().toLowerCase();
  const filteredGaps = useMemo(() => {
    if (!q) return gapRows;
    return gapRows.filter(
      (g) =>
        g.label.toLowerCase().includes(q) ||
        g.missing.some((m) => m.toLowerCase().includes(q)),
    );
  }, [gapRows, q]);

  const hasScores = areas.some((a) => a.score > 0) || Boolean(gaps);

  if (!gaps && !readiness) {
    return (
      <ViewMotion>
        <OnboardingAnalyticsHeader summary={summary} view={view} onViewChange={setView} />
        <EmptyPanel
          title="No DNA data yet"
          hint="Complete team onboarding or build Company DNA to see health scores here."
        />
      </ViewMotion>
    );
  }

  return (
    <ViewMotion>
      <OnboardingAnalyticsHeader
        summary={summary}
        view={view}
        onViewChange={(next) => {
          setView(next);
          setQuery('');
        }}
      />

      {view === 'overview' ? (
        <>
          <div className={ADMIN_SPLIT_3_2_GRID}>
            <AdminSplitCol span={3}>
              <DnaAreaHealthChart areas={areas} hasData={hasScores} />
            </AdminSplitCol>
            <AdminSplitCol span={2}>
              <DnaQuickWinsPanel summary={summary} gaps={gapRows} />
            </AdminSplitCol>
          </div>
          <DnaReadinessBlockersPanel summary={summary} />
        </>
      ) : null}

      {view === 'gaps' ? (
        <>
          <DnaGapPriorityChart gaps={gapRows} />
          <AdminBlock
            title="Gap details"
            subtitle="What is missing per area — snapshot only, not a time series."
            action={
              <div className="relative w-full min-w-0 sm:min-w-[320px] sm:max-w-[400px]">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]"
                  aria-hidden
                />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search areas or missing fields"
                  className="h-9 w-full rounded-[10px] border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 text-[13px] placeholder:text-[color:var(--t3)]"
                  aria-label="Search gaps"
                />
              </div>
            }
          >
            <AdminDetailTable
              columns={['Area', 'Score', 'Potential gain', 'Weight', 'Missing']}
              empty={
                q
                  ? 'No gaps match that search.'
                  : gapRows.length === 0
                    ? 'All areas meet the DNA threshold.'
                    : 'No gap items returned.'
              }
              rows={filteredGaps.map((g) => ({
                key: g.dimension,
                cells: [
                  <span key="l" className="font-medium text-[color:var(--t1)]">
                    {g.label}
                  </span>,
                  <AdminPill key="s" tone={scoreTone(g.score)}>
                    {g.score}%
                  </AdminPill>,
                  <span key="g" className="tabular-nums text-[color:var(--t2)]">
                    +{g.potential_gain}%
                  </span>,
                  <span key="w" className="tabular-nums text-[color:var(--t3)]">
                    {g.weight_pct}%
                  </span>,
                  truncateMissing(g.missing),
                ],
              }))}
            />
          </AdminBlock>
          {summary.coachTips.length > 1 ? (
            <AdminBlock title="Coach tips" subtitle="Suggested next steps from DNA analysis.">
              <ul className="space-y-2">
                {summary.coachTips.map((tip) => (
                  <li
                    key={tip}
                    className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-3 py-2.5 text-[13px] text-[color:var(--t1)]"
                  >
                    {tip}
                  </li>
                ))}
              </ul>
            </AdminBlock>
          ) : null}
        </>
      ) : null}
    </ViewMotion>
  );
}
