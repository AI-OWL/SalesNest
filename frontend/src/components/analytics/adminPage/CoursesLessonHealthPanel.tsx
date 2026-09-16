'use client';

import { useEffect, useMemo, useState } from 'react';
import { AnalyticsCard, CardHeading, EmptyPanel, ToneChip } from '@/components/analytics/analyticsUi';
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
  const hiddenCount = Math.max(0, visibleLessons.length - 5);

  return (
    <AnalyticsCard className="flex h-full min-w-0 flex-col">
      <CardHeading
        title="Lesson health"
        subtitle={
          onTrackPct === 100
            ? 'All lessons are on track for this course.'
            : `${onTrackPct}% on track · select a status to inspect lessons.`
        }
      />

      <div className="mt-3 space-y-2.5">
        <div className="flex h-1.5 overflow-hidden rounded-full bg-[color:var(--s2)]">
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
                  'h-full transition-opacity',
                  active ? 'opacity-100' : 'opacity-70 hover:opacity-100',
                )}
                style={{ width: `${pct}%`, background: BUCKET_COLOR[health] }}
                title={`${bucket?.label ?? health}: ${count}`}
                aria-label={`${bucket?.label ?? health}, ${count} lessons`}
              />
            );
          })}
        </div>

        <div className="flex items-start gap-4">
          <div className="shrink-0 pt-0.5">
            <DonutChart
              data={segments}
              size={108}
              strokeWidth={13}
              highlightOnHover
              peerHoveredLabel={activeBucket?.label ?? null}
              onSegmentHover={(seg) => {
                if (!seg) return;
                const match = buckets.find((b) => b.label === seg.label);
                if (match) setFocused(match.health);
              }}
              centerContent={
                <div className="text-center">
                  <p className="text-[18px] font-semibold tabular-nums leading-none text-[color:var(--t1)]">
                    {onTrackPct}%
                  </p>
                  <p className="mt-1 text-[9px] font-medium uppercase tracking-[0.08em] text-[color:var(--t2)]">
                    On track
                  </p>
                </div>
              }
            />
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap gap-1.5">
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
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
                      active
                        ? 'border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] bg-[color:var(--bt)] text-[color:var(--t1)]'
                        : 'border-[color:var(--line2)] bg-[color:var(--s2)]/30 text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                    )}
                  >
                    <span
                      className="size-1.5 shrink-0 rounded-full"
                      style={{ background: BUCKET_COLOR[health] }}
                      aria-hidden
                    />
                    {bucket!.label}
                    <ToneChip tone={BUCKET_TONE[health]} className="ml-0.5 min-h-0 px-1.5 py-0 text-[10px]">
                      {count}
                    </ToneChip>
                  </button>
                );
              })}
            </div>

            <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
                {focusLabel}
              </p>
              {visibleLessons.length === 0 ? (
                <p className="mt-1.5 text-[12px] text-[color:var(--t2)]">No lessons in this bucket.</p>
              ) : (
                <ul className="mt-1.5 space-y-1">
                  {visibleLessons.slice(0, 5).map((lesson) => (
                    <li key={lesson.moduleId} className="min-w-0">
                      {onSelectLesson ? (
                        <button
                          type="button"
                          onClick={() => onSelectLesson(lesson.moduleId)}
                          className="block w-full truncate text-left text-[12px] text-[color:var(--t2)] transition-colors hover:text-[color:var(--blue)]"
                        >
                          {lesson.title}
                        </button>
                      ) : (
                        <span className="block truncate text-[12px] text-[color:var(--t2)]">
                          {lesson.title}
                        </span>
                      )}
                    </li>
                  ))}
                  {hiddenCount > 0 ? (
                    <li className="text-[11px] text-[color:var(--t2)]">+{hiddenCount} more</li>
                  ) : null}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </AnalyticsCard>
  );
}
