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
import type { AnalyticsKpiPart } from '@/components/analytics/adminPage/AnalyticsKpiDrawer';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import type { CourseSummary, LessonCardData } from '@/lib/analytics/coursesAnalyticsDerived';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

export type CoursesView = 'lessons' | 'reps';

/** Certification funnel: assigned → started → completed → certified. */
export const COURSES_CERT_FUNNEL_FILLS = [
  'var(--blue)',
  'color-mix(in oklab, var(--blue) 48%, var(--g))',
  'var(--a)',
  'var(--g)',
] as const;

/** Ranked rep progress bars (top six). */
export const COURSES_LEADERBOARD_BAR_FILLS = [
  'var(--g)',
  'var(--blue)',
  'color-mix(in oklab, var(--blue) 52%, var(--a))',
  'var(--a)',
  'color-mix(in oklab, var(--t3) 28%, var(--blue))',
  'color-mix(in oklab, var(--t3) 45%, transparent)',
] as const;

type CourseOption = { id: string; title: string; lessonCount: number };

const LESSON_HEALTH_LABEL: Record<LessonCardData['health'], string> = {
  on_track: 'On track',
  at_risk: 'At risk',
  behind: 'Behind',
};

export function buildCourseMetrics(
  summary: CourseSummary,
  atRiskLessons: number,
  options?: {
    attentionLessons?: LessonCardData[];
    onSelectLesson?: (moduleId: string) => void;
  },
): AdminMetric[] {
  const attention = options?.attentionLessons ?? [];
  const onLesson = options?.onSelectLesson;
  const lessonParts: AnalyticsKpiPart[] = attention.map((lesson) => ({
    label: lesson.title,
    value: LESSON_HEALTH_LABEL[lesson.health],
    onSelect: onLesson ? () => onLesson(lesson.moduleId) : undefined,
  }));
  const summaryParts: AnalyticsKpiPart[] = [
    { label: 'Stuck reps', value: String(summary.stuckReps) },
    { label: 'Course complete', value: `${summary.courseCompletionPct}%` },
  ];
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
        why:
          atRiskLessons > 0
            ? 'Lessons that need attention. Tap a lesson for scores and activity.'
            : 'No lessons are behind or at risk right now.',
        parts: lessonParts.length > 0 ? [...lessonParts, ...summaryParts] : summaryParts,
        ramp:
          atRiskLessons > 0 && onLesson
            ? 'Open a lesson above, then coach reps stuck on it.'
            : summary.stuckReps > 0
              ? 'Coach stuck reps on the lesson they stopped at.'
              : 'Keep monitoring pass rates as reps move through the course.',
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
  attentionLessons,
  onSelectLesson,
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
  attentionLessons: LessonCardData[];
  onSelectLesson: (moduleId: string) => void;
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
      <AdminMetricRow
        metrics={buildCourseMetrics(summary, atRiskLessons, {
          attentionLessons,
          onSelectLesson,
        })}
      />
    </div>
  );
}
