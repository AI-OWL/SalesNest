'use client';

import { BookOpen, GraduationCap, Layers, Percent, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { A_EYEBROW, A_FOCUS } from '@/components/analytics/analyticsUi';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import type { CourseSummary } from '@/lib/analytics/coursesAnalyticsDerived';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

export type CoursesView = 'lessons' | 'reps';

type CourseOption = { id: string; title: string; lessonCount: number };

function StatCell({
  label,
  value,
  hint,
  icon: Icon,
  shell,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  shell: string;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 px-4 py-4 sm:px-5">
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
          shell,
        )}
      >
        <Icon className="size-[18px]" strokeWidth={2} aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">{label}</p>
        <p className="mt-0.5 text-[18px] font-semibold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]">
          {value}
        </p>
        {hint ? <p className="mt-0.5 truncate text-[11px] text-[color:var(--t2)]">{hint}</p> : null}
      </div>
    </div>
  );
}

export function CoursesAnalyticsHeader({
  courses,
  selectedCourseId,
  onCourseChange,
  view,
  onViewChange,
  lessonCount,
  repCount,
  summary,
  atRiskLessons,
}: {
  courses: CourseOption[];
  selectedCourseId: string;
  onCourseChange: (id: string) => void;
  view: CoursesView;
  onViewChange: (v: CoursesView) => void;
  lessonCount: number;
  repCount: number;
  summary: CourseSummary;
  atRiskLessons: number;
}) {
  const tabs: { id: CoursesView; label: string; count: number }[] = [
    { id: 'lessons', label: 'Lessons', count: lessonCount },
    { id: 'reps', label: 'Reps', count: repCount },
  ];

  return (
    <div className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
      <div className="flex flex-col gap-4 border-b border-[color:var(--line2)] p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
        <div className="min-w-0 flex-1 space-y-3">
          <p className={A_EYEBROW}>Course analytics</p>
          <Select value={selectedCourseId} onValueChange={onCourseChange}>
            <SelectTrigger
              className={cn(
                A_FOCUS,
                'h-11 w-full max-w-md rounded-[12px] border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 text-[15px] font-semibold text-[color:var(--t1)] sm:text-[16px]',
              )}
              aria-label="Select course"
            >
              <SelectValue placeholder="Select course" />
            </SelectTrigger>
            <SelectContent>
              {courses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.title} · {c.lessonCount} lessons
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="max-w-xl text-[13px] leading-relaxed text-[color:var(--t2)]">
            Completion {summary.courseCompletionPct}% · avg progress {summary.avgProgressPct}% across{' '}
            {summary.enrolledReps} enrolled reps
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Course analytics view"
          className="inline-flex shrink-0 gap-1 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]/50 p-1"
        >
          {tabs.map((tab) => {
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onViewChange(tab.id)}
                className={cn(
                  'rounded-[10px] px-4 py-2.5 text-[13px] font-semibold transition-all',
                  A_FOCUS,
                  active
                    ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                    : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                {tab.label}
                <span className="ml-1.5 tabular-nums text-[12px] font-medium text-[color:var(--t3)]">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 divide-y divide-[color:var(--line2)] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <StatCell
          label="Lessons"
          value={String(summary.lessonCount)}
          hint="In this course"
          icon={Layers}
          shell={WORKSPACE_KPI_ICON_SHELL.sky}
        />
        <StatCell
          label="Enrolled"
          value={String(summary.enrolledReps)}
          hint="Active assignments"
          icon={Users}
          shell={WORKSPACE_KPI_ICON_SHELL.violet}
        />
        <StatCell
          label="Avg pass rate"
          value={summary.avgPassRate == null ? '—' : `${summary.avgPassRate}%`}
          hint="Scored lessons only"
          icon={Percent}
          shell={WORKSPACE_KPI_ICON_SHELL.emerald}
        />
        <StatCell
          label="At risk"
          value={String(atRiskLessons)}
          hint={`${summary.stuckReps} stuck reps`}
          icon={summary.courseCompletionPct >= 70 ? GraduationCap : BookOpen}
          shell={
            atRiskLessons > 0
              ? WORKSPACE_KPI_ICON_SHELL.orange
              : WORKSPACE_KPI_ICON_SHELL.emerald
          }
        />
      </div>
    </div>
  );
}
