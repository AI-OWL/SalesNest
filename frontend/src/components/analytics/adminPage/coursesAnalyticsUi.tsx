'use client';

import { BookOpen, GraduationCap, Layers, Percent, Users } from 'lucide-react';
import { A_FOCUS } from '@/components/analytics/analyticsUi';
import {
  ADMIN_DENSE_STACK,
  AdminMetricRow,
  AdminSectionTabList,
  ADMIN_EMPTY,
  type AdminMetric,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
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

export function buildCourseMetrics(
  summary: CourseSummary,
  atRiskLessons: number,
): AdminMetric[] {
  return [
    {
      title: 'Lessons',
      value: String(summary.lessonCount),
      caption: 'In this course',
      icon: Layers,
      iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
      report: {
        why: 'Lessons in the training you selected.',
        parts: [{ label: 'Lessons', value: String(summary.lessonCount) }],
        ramp: 'Open the lesson where reps stop.',
      },
    },
    {
      title: 'Enrolled',
      value: String(summary.enrolledReps),
      caption: `${summary.avgProgressPct}% avg progress`,
      icon: Users,
      iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
      report: {
        why: 'Reps assigned to this training.',
        parts: [
          { label: 'Enrolled', value: String(summary.enrolledReps) },
          { label: 'Average progress', value: `${summary.avgProgressPct}%` },
        ],
        ramp:
          summary.avgProgressPct < 50
            ? 'Nudge the reps who have not started.'
            : 'Progress is moving. Check who is stuck.',
      },
    },
    {
      title: 'Avg pass rate',
      value: summary.avgPassRate == null ? ADMIN_EMPTY : `${summary.avgPassRate}%`,
      caption: 'Scored lessons only',
      icon: Percent,
      iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
      report: {
        why: 'Share of scored lessons that were passed.',
        parts: [
          {
            label: 'Pass rate',
            value: summary.avgPassRate == null ? ADMIN_EMPTY : `${summary.avgPassRate}%`,
          },
        ],
        ramp:
          summary.avgPassRate != null && summary.avgPassRate < 70
            ? 'Revisit the lesson with the lowest pass rate.'
            : 'Pass rate is solid. Move to the next lesson.',
      },
    },
    {
      title: 'At risk',
      value: String(atRiskLessons),
      caption: `${summary.stuckReps} stuck · ${summary.courseCompletionPct}% complete`,
      icon: summary.courseCompletionPct >= 70 ? GraduationCap : BookOpen,
      iconShell:
        atRiskLessons > 0
          ? WORKSPACE_KPI_ICON_SHELL.orange
          : WORKSPACE_KPI_ICON_SHELL.emerald,
      report: {
        why: 'Lessons where reps are behind.',
        parts: [
          { label: 'Lessons behind', value: String(atRiskLessons) },
          { label: 'Stuck reps', value: String(summary.stuckReps) },
          { label: 'Training complete', value: `${summary.courseCompletionPct}%` },
        ],
        ramp:
          summary.stuckReps > 0
            ? 'Coach the stuck reps on the lesson they stopped at.'
            : 'No lesson is behind.',
      },
    },
  ];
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
  const tabs = [
    { id: 'lessons' as const, label: 'Lessons', count: lessonCount },
    { id: 'reps' as const, label: 'Reps', count: repCount },
  ];

  return (
    <div className={ADMIN_DENSE_STACK}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0 flex-1">
          <Select value={selectedCourseId} onValueChange={onCourseChange}>
            <SelectTrigger
              className={cn(
                A_FOCUS,
                'h-10 w-full max-w-md rounded-[12px] border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 text-sn-sm font-semibold text-[color:var(--t1)]',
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
        </div>
        <AdminSectionTabList
          label="Course analytics view"
          tabs={tabs}
          activeId={view}
          onChange={(id) => onViewChange(id as CoursesView)}
        />
      </div>
      <AdminMetricRow metrics={buildCourseMetrics(summary, atRiskLessons)} />
    </div>
  );
}
