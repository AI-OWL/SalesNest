'use client';

import { BookOpen, GraduationCap, Layers, Percent, Users } from 'lucide-react';
import { A_EYEBROW, A_FOCUS } from '@/components/analytics/analyticsUi';
import {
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
    },
    {
      title: 'Enrolled',
      value: String(summary.enrolledReps),
      caption: 'Active assignments',
      icon: Users,
      iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
    },
    {
      title: 'Avg pass rate',
      value: summary.avgPassRate == null ? ADMIN_EMPTY : `${summary.avgPassRate}%`,
      caption: 'Scored lessons only',
      icon: Percent,
      iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
    },
    {
      title: 'At risk',
      value: String(atRiskLessons),
      caption: `${summary.stuckReps} stuck reps`,
      icon: summary.courseCompletionPct >= 70 ? GraduationCap : BookOpen,
      iconShell:
        atRiskLessons > 0
          ? WORKSPACE_KPI_ICON_SHELL.orange
          : WORKSPACE_KPI_ICON_SHELL.emerald,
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
    <div className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <p className={A_EYEBROW}>Course analytics</p>
          <Select value={selectedCourseId} onValueChange={onCourseChange}>
            <SelectTrigger
              className={cn(
                A_FOCUS,
                'h-10 w-full max-w-md rounded-[12px] border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 text-[14px] font-semibold text-[color:var(--t1)]',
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
