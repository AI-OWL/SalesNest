'use client';

import { useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Dna } from 'lucide-react';
import { AnalyticsCard, CardHeading, EmptyPanel, ProgressBar, ToneChip } from '@/components/analytics/analyticsUi';
import { DonutChart, type DonutChartSegment } from '@/components/ui/donut-chart';
import {
  DNA_GAP_THRESHOLD,
  healthFill,
  type DnaAreaHealth,
  type DnaAreaRow,
  type DnaSummary,
} from '@/lib/analytics/onboardingAnalyticsDerived';
import { cn } from '@/lib/utils';

const HEALTH_LABEL: Record<DnaAreaHealth, string> = {
  strong: 'On track',
  solid: 'Needs polish',
  gap: 'Gap',
};

const HEALTH_TONE: Record<DnaAreaHealth, 'green' | 'amber' | 'red'> = {
  strong: 'green',
  solid: 'amber',
  gap: 'red',
};

const ALL_HEALTH: DnaAreaHealth[] = ['gap', 'solid', 'strong'];

type Props = {
  summary: DnaSummary;
  areas: DnaAreaRow[];
};

export function DnaReadinessPanel({ summary, areas }: Props) {
  const buckets = useMemo(() => {
    const map = new Map<DnaAreaHealth, DnaAreaRow[]>();
    for (const h of ALL_HEALTH) map.set(h, []);
    for (const a of areas) {
      map.get(a.health)?.push(a);
    }
    return ALL_HEALTH.map((health) => ({
      health,
      label: HEALTH_LABEL[health],
      items: map.get(health) ?? [],
      count: map.get(health)?.length ?? 0,
    })).filter((b) => b.count > 0);
  }, [areas]);

  const defaultFocus = buckets[0]?.health ?? 'strong';
  const [focused, setFocused] = useState<DnaAreaHealth>(defaultFocus);

  useEffect(() => {
    setFocused(defaultFocus);
  }, [defaultFocus, summary.overallPct]);

  const activeBucket = buckets.find((b) => b.health === focused) ?? buckets[0];

  const segments: DonutChartSegment[] = useMemo(
    () =>
      buckets.map((b) => ({
        value: b.count,
        color: healthFill(b.health),
        label: b.label,
      })),
    [buckets],
  );

  const dnaMet = summary.overallPct >= summary.dnaThreshold;

  if (!summary.hasGaps) {
    return (
      <AnalyticsCard>
        <CardHeading title="Training readiness" subtitle="DNA completeness and course publish status" />
        <EmptyPanel
          title="DNA not started"
          hint="Run team onboarding or open Company DNA to build your profile."
          minHeight={0}
        />
      </AnalyticsCard>
    );
  }

  return (
    <AnalyticsCard className="min-w-0">
      <CardHeading
        title="Training readiness"
        subtitle={
          summary.orgReady
            ? 'All readiness gates passed — reps can train on published content.'
            : `Need DNA ≥ ${summary.dnaThreshold}% and at least one published course.`
        }
      />

      <div className="mt-4 space-y-4">
        <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/25 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Dna className="size-4 text-[color:var(--blue)]" aria-hidden />
              <span className="text-[12px] font-semibold text-[color:var(--t1)]">DNA completeness</span>
            </div>
            <ToneChip tone={dnaMet ? 'green' : 'amber'}>{summary.overallPct}%</ToneChip>
          </div>
          <div className="mt-2.5">
            <ProgressBar value={summary.overallPct} tone={dnaMet ? 'info' : 'amber'} size="sm" />
          </div>
          <p className="mt-2 text-[11px] text-[color:var(--t3)]">
            Target {summary.dnaThreshold}% · {summary.remainingGain}% gain available from gap fills
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="flex items-start gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-3 py-2.5">
            <CheckCircle2
              className={cn('mt-0.5 size-4 shrink-0', summary.orgReady ? 'text-[color:var(--g)]' : 'text-[color:var(--t3)]')}
              aria-hidden
            />
            <div>
              <p className="text-[11px] font-semibold text-[color:var(--t1)]">Training ready</p>
              <p className="text-[11px] text-[color:var(--t2)]">
                {summary.orgReady ? 'Yes' : 'Not yet'}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-3 py-2.5">
            <BookOpen
              className={cn(
                'mt-0.5 size-4 shrink-0',
                summary.hasPublishedCourse ? 'text-[color:var(--g)]' : 'text-[color:var(--t3)]',
              )}
              aria-hidden
            />
            <div>
              <p className="text-[11px] font-semibold text-[color:var(--t1)]">Published courses</p>
              <p className="text-[11px] text-[color:var(--t2)]">
                {summary.publishedCourseCount > 0
                  ? `${summary.publishedCourseCount} live`
                  : 'None yet'}
              </p>
            </div>
          </div>
        </div>

        {buckets.length > 0 ? (
          <div className="flex items-start gap-3 border-t border-[color:var(--line2)] pt-4">
            <DonutChart
              data={segments}
              size={88}
              strokeWidth={12}
              highlightOnHover
              peerHoveredLabel={activeBucket?.label ?? null}
              onSegmentHover={(seg) => {
                if (!seg) return;
                const match = buckets.find((b) => b.label === seg.label);
                if (match) setFocused(match.health);
              }}
              centerContent={
                <div className="text-center">
                  <p className="text-[16px] font-semibold tabular-nums leading-none text-[color:var(--t1)]">
                    {summary.onTrackCount}
                  </p>
                  <p className="mt-0.5 text-[8px] font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">
                    /5 ok
                  </p>
                </div>
              }
            />
            <div className="min-w-0 flex-1 space-y-1">
              {buckets.map((bucket) => (
                <button
                  key={bucket.health}
                  type="button"
                  onClick={() => setFocused(bucket.health)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-[8px] px-2 py-1.5 text-left text-[11px] transition-colors',
                    focused === bucket.health
                      ? 'bg-[color:var(--bt)] text-[color:var(--t1)]'
                      : 'text-[color:var(--t2)] hover:bg-[color:var(--s2)]/40',
                  )}
                >
                  <span>{bucket.label}</span>
                  <span className="tabular-nums">{bucket.count}</span>
                </button>
              ))}
              {activeBucket ? (
                <p className="pt-1 text-[10px] text-[color:var(--t3)]">
                  {activeBucket.items.map((a) => a.label).join(' · ')}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </AnalyticsCard>
  );
}
