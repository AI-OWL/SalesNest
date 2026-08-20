'use client';

import { ChevronDown } from 'lucide-react';
import { AnalyticsCard, CardHeading, EmptyPanel, ProgressBar, ToneChip } from '@/components/analytics/analyticsUi';
import type { LessonPathStep } from '@/lib/analytics/coursesAnalyticsDerived';
import type { LessonCardData } from '@/lib/analytics/coursesAnalyticsDerived';
import { cn } from '@/lib/utils';

const HEALTH_TONE: Record<LessonCardData['health'], 'green' | 'amber' | 'red'> = {
  on_track: 'green',
  at_risk: 'amber',
  behind: 'red',
};

type Props = {
  steps: LessonPathStep[];
  courseTitle: string;
  onSelectLesson?: (moduleId: string) => void;
};

export function CoursesLessonPath({ steps, courseTitle, onSelectLesson }: Props) {
  if (steps.length === 0) {
    return (
      <AnalyticsCard>
        <CardHeading title="Lesson path" subtitle={courseTitle} />
        <EmptyPanel title="No lessons yet" hint="Lessons appear once a course is published." minHeight={0} />
      </AnalyticsCard>
    );
  }

  return (
    <AnalyticsCard padded={false} className="overflow-hidden">
      <div className="border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
        <CardHeading
          title="Lesson path"
          subtitle={`${courseTitle} — share of reps who start and pass each lesson, in order.`}
        />
      </div>
      <ol className="divide-y divide-[color:var(--line2)]">
        {steps.map((step, idx) => {
          const tone = HEALTH_TONE[step.health];
          const heavyDrop = step.dropPct != null && step.dropPct >= 15;
          return (
            <li key={step.moduleId}>
              {step.dropPct != null && step.dropPct > 0 ? (
                <div className="flex items-center gap-2 bg-[color:var(--s2)]/40 px-5 py-2 sm:px-6">
                  <ChevronDown className="size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
                  <p className="text-[11px] text-[color:var(--t2)]">
                    <span className={cn('font-semibold tabular-nums', heavyDrop && 'text-[color:var(--r)]')}>
                      −{step.dropPct}%
                    </span>
                    {' '}
                    fewer reps reach this lesson vs the one before
                  </p>
                </div>
              ) : null}
              <button
                type="button"
                onClick={() => onSelectLesson?.(step.moduleId)}
                className={cn(
                  'flex w-full gap-4 px-5 py-4 text-left transition-colors hover:bg-[color:var(--s2)]/50 sm:px-6',
                  onSelectLesson && 'cursor-pointer',
                )}
              >
                <span
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold tabular-nums',
                    step.health === 'behind'
                      ? 'border-[color:color-mix(in_oklab,var(--r)_40%,var(--line2))] bg-[color:color-mix(in_oklab,var(--r)_10%,var(--s2))] text-[color:var(--r)]'
                      : step.health === 'at_risk'
                        ? 'border-[color:color-mix(in_oklab,var(--a)_40%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_10%,var(--s2))] text-[color:var(--a)]'
                        : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)]',
                  )}
                >
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0 flex-1 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-[14px] font-semibold leading-snug text-[color:var(--t1)]">{step.title}</p>
                    <ToneChip tone={tone}>
                      {step.health === 'on_track' ? 'On track' : step.health === 'at_risk' ? 'At risk' : 'Behind'}
                    </ToneChip>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <div className="mb-1 flex justify-between text-[11px] text-[color:var(--t2)]">
                        <span>Started</span>
                        <span className="tabular-nums font-medium">{step.startedPct}%</span>
                      </div>
                      <ProgressBar value={step.startedPct} tone="info" size="sm" />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-[11px] text-[color:var(--t2)]">
                        <span>Passed</span>
                        <span className="tabular-nums font-medium">{step.passedPct}%</span>
                      </div>
                      <ProgressBar
                        value={step.passedPct}
                        tone={tone === 'green' ? 'green' : tone === 'amber' ? 'amber' : 'red'}
                        size="sm"
                      />
                    </div>
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ol>
    </AnalyticsCard>
  );
}
