'use client';

import { ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AnalyticsCard, CardHeading, EmptyPanel, ToneChip } from '@/components/analytics/analyticsUi';
import { ADMIN_MICRO_LABEL } from '@/components/analytics/adminPage/adminAnalyticsShared';
import { DonutChart, type DonutChartSegment } from '@/components/ui/donut-chart';
import type { LessonHealthBucket } from '@/lib/analytics/coursesAnalyticsDerived';
import { cn } from '@/lib/utils';

const BUCKET_COLOR: Record<LessonHealthBucket['health'], string> = {
  on_track: 'var(--g)',
  at_risk: 'var(--a)',
  behind: 'var(--r)',
};

const BUCKET_TONE: Record<LessonHealthBucket['health'], 'green' | 'amber' | 'red'> = {
  on_track: 'green',
  at_risk: 'amber',
  behind: 'red',
};

const ALL_BUCKETS: LessonHealthBucket['health'][] = ['behind', 'at_risk', 'on_track'];

type Props = {
  buckets: LessonHealthBucket[];
  totalLessons: number;
  onSelectLesson?: (moduleId: string) => void;
};

export function CoursesLessonHealthPanel({ buckets, totalLessons, onSelectLesson }: Props) {
  const bucketMap = useMemo(
    () => new Map(buckets.map((b) => [b.health, b])),
    [buckets],
  );

  const defaultFocus = useMemo(() => {
    const priority: LessonHealthBucket['health'][] = ['behind', 'at_risk', 'on_track'];
    for (const health of priority) {
      const bucket = bucketMap.get(health);
      if (bucket && bucket.count > 0) return health;
    }
    return 'on_track' as const;
  }, [bucketMap]);

  const [focused, setFocused] = useState<LessonHealthBucket['health']>(defaultFocus);

  useEffect(() => {
    setFocused(defaultFocus);
  }, [defaultFocus, totalLessons]);

  const activeHealth = bucketMap.has(focused) ? focused : defaultFocus;
  const activeBucket = bucketMap.get(activeHealth);

  const segments: DonutChartSegment[] = useMemo(
    () =>
      buckets.map((b) => ({
        value: b.count,
        color: BUCKET_COLOR[b.health],
        label: b.label,
      })),
    [buckets],
  );

  const onTrackPct = useMemo(() => {
    const onTrack = bucketMap.get('on_track')?.count ?? 0;
    return totalLessons ? Math.round((onTrack / totalLessons) * 100) : 0;
  }, [bucketMap, totalLessons]);

  if (totalLessons === 0) {
    return (
      <AnalyticsCard>
        <CardHeading title="Lesson health" subtitle="On track vs needs attention" />
        <EmptyPanel title="No lessons" minHeight={0} />
      </AnalyticsCard>
    );
  }

  const focusLabel = activeBucket?.label ?? 'Lessons';
  const visibleLessons = activeBucket?.lessons ?? [];

  return (
    <AnalyticsCard className="flex h-full min-w-0 flex-col">
      <CardHeading
        title="Lesson health"
        subtitle={
          onTrackPct === 100
            ? 'Every lesson is on track.'
            : `${onTrackPct}% on track across this course.`
        }
      />

      <div className="mt-4 flex min-h-0 flex-1 flex-col gap-4">
        <div className="flex h-2 overflow-hidden rounded-full bg-[color:var(--s2)] ring-1 ring-[color:var(--line2)]/60">
          {ALL_BUCKETS.map((health) => {
            const bucket = bucketMap.get(health);
            const count = bucket?.count ?? 0;
            if (count <= 0) return null;
            const pct = (count / totalLessons) * 100;
            const active = activeHealth === health;
            return (
              <button
                key={health}
                type="button"
                onClick={() => setFocused(health)}
                className={cn(
                  'h-full min-w-[6px] transition-[opacity,transform] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[color:var(--blue)]',
                  active ? 'opacity-100' : 'opacity-75 hover:opacity-100',
                )}
                style={{ width: `${pct}%`, background: BUCKET_COLOR[health] }}
                title={`${bucket?.label ?? health}: ${count}`}
                aria-label={`${bucket?.label ?? health}, ${count} lessons`}
                aria-pressed={active}
              />
            );
          })}
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 sm:flex-row sm:items-start">
          <div className="flex shrink-0 justify-center sm:justify-start">
            <DonutChart
              data={segments}
              size={116}
              strokeWidth={14}
              highlightOnHover
              peerHoveredLabel={activeBucket?.label ?? null}
              onSegmentHover={(seg) => {
                if (!seg) return;
                const match = buckets.find((b) => b.label === seg.label);
                if (match) setFocused(match.health);
              }}
              centerContent={
                <div className="text-center">
                  <p className="text-sn-xl font-semibold tabular-nums leading-none tracking-[-0.02em] text-[color:var(--t1)]">
                    {onTrackPct}%
                  </p>
                  <p className={cn('mt-1', ADMIN_MICRO_LABEL)}>On track</p>
                </div>
              }
            />
          </div>

          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              {ALL_BUCKETS.map((health) => {
                const bucket = bucketMap.get(health);
                const count = bucket?.count ?? 0;
                if (count <= 0) return null;
                const active = activeHealth === health;
                return (
                  <button
                    key={health}
                    type="button"
                    onClick={() => setFocused(health)}
                    aria-pressed={active}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sn-xs font-semibold transition-colors',
                      active
                        ? 'border-[color:color-mix(in_oklab,var(--blue)_40%,var(--line2))] bg-[color:var(--bt)] text-[color:var(--t1)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                        : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)] hover:border-[color:var(--line2)] hover:text-[color:var(--t1)]',
                    )}
                  >
                    <span
                      className="size-2 shrink-0 rounded-full ring-2 ring-[color:var(--s1)]"
                      style={{ background: BUCKET_COLOR[health] }}
                      aria-hidden
                    />
                    {bucket!.label}
                    <ToneChip tone={BUCKET_TONE[health]} className="min-h-0 px-1.5 py-0 text-[10px]">
                      {count}
                    </ToneChip>
                  </button>
                );
              })}
            </div>

            <div
              className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)]/50"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[color:var(--line2)] px-3 py-2.5">
                <p className={ADMIN_MICRO_LABEL}>{focusLabel}</p>
                <span className="text-sn-xs tabular-nums text-[color:var(--t3)]">
                  {visibleLessons.length} lesson{visibleLessons.length === 1 ? '' : 's'}
                </span>
              </div>
              {visibleLessons.length === 0 ? (
                <p className="px-3 py-4 text-sn-sm text-[color:var(--t2)]">No lessons in this bucket.</p>
              ) : (
                <ul className="max-h-[min(14rem,40vh)] min-h-0 overflow-y-auto overscroll-contain p-1.5">
                  {visibleLessons.map((lesson) => {
                    const interactive = Boolean(onSelectLesson);
                    const rowClass = cn(
                      'flex w-full min-w-0 items-center gap-2 rounded-[10px] px-2.5 py-2 text-left transition-colors',
                      interactive && 'hover:bg-[color:var(--s2)]/80 group',
                    );
                    const content = (
                      <>
                        <span
                          className="size-1.5 shrink-0 rounded-full"
                          style={{ background: BUCKET_COLOR[activeHealth] }}
                          aria-hidden
                        />
                        <span className="min-w-0 flex-1 truncate text-sn-sm font-medium text-[color:var(--t1)]">
                          {lesson.title}
                        </span>
                        {interactive ? (
                          <ChevronRight
                            className="size-4 shrink-0 text-[color:var(--t3)] transition-transform group-hover:translate-x-0.5 group-hover:text-[color:var(--blue)]"
                            aria-hidden
                          />
                        ) : null}
                      </>
                    );
                    return (
                      <li key={lesson.moduleId}>
                        {interactive ? (
                          <button
                            type="button"
                            onClick={() => onSelectLesson!(lesson.moduleId)}
                            className={rowClass}
                          >
                            {content}
                          </button>
                        ) : (
                          <div className={rowClass}>{content}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </AnalyticsCard>
  );
}
