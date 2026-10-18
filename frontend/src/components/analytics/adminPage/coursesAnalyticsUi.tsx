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
import type { CourseSummary, LessonCardData, RepCourseRow } from '@/lib/analytics/coursesAnalyticsDerived';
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

const LESSON_HEALTH_LABEL: Record<LessonCardData['health'], string> = {
  on_track: 'On track',
  at_risk: 'At risk',
  behind: 'Behind',
};

/** Accurate rollup from live `rep_rows` — keeps headline KPIs honest. */
export function buildCourseTeamRollup(reps: readonly RepCourseRow[]) {
  const enrolled = reps.length;
  const started = reps.filter((r) => r.status !== 'not_started' || r.progressPct > 0).length;
  const completed = reps.filter(
    (r) => r.totalModules > 0 && r.completedModules >= r.totalModules,
  ).length;
  const certified = reps.filter((r) => r.status === 'certified').length;
  const stuck = reps.filter((r) => r.status === 'stuck').length;
  const scored = reps.filter((r) => r.avgScore != null);
  const avgScore =
    scored.length > 0
      ? Math.round(scored.reduce((s, r) => s + (r.avgScore as number), 0) / scored.length)
      : null;
  const avgProgress =
    enrolled > 0 ? Math.round(reps.reduce((s, r) => s + r.progressPct, 0) / enrolled) : 0;
  return { enrolled, started, completed, certified, stuck, avgScore, avgProgress, scoredCount: scored.length };
}

export function buildCourseMetrics(
  summary: CourseSummary,
  atRiskLessons: number,
  options?: {
    attentionLessons?: LessonCardData[];
    onSelectLesson?: (moduleId: string) => void;
    teamRollup?: ReturnType<typeof buildCourseTeamRollup>;
  },
): AdminMetric[] {
  const attention = options?.attentionLessons ?? [];
  const onLesson = options?.onSelectLesson;
  const rollup = options?.teamRollup;
  const lessonParts: AnalyticsKpiPart[] = attention.map((lesson) => ({
    label: lesson.title,
    value: LESSON_HEALTH_LABEL[lesson.health],
    onSelect: onLesson ? () => onLesson(lesson.moduleId) : undefined,
  }));
  const enrolled = rollup?.enrolled ?? summary.enrolledReps;
  const avgProgress = rollup?.avgProgress ?? summary.avgProgressPct;
  const stuck = rollup?.stuck ?? summary.stuckReps;
  const certified = rollup?.certified ?? null;
  const started = rollup?.started ?? null;
  const avgScore = rollup?.avgScore ?? null;

  const summaryParts: AnalyticsKpiPart[] = [
    { label: 'Stuck reps', value: String(stuck) },
    { label: 'Course complete', value: `${summary.courseCompletionPct}%` },
    ...(certified != null ? [{ label: 'Certified', value: String(certified) }] : []),
    ...(started != null ? [{ label: 'Started', value: String(started) }] : []),
    ...(avgScore != null ? [{ label: 'Team avg score', value: String(avgScore) }] : []),
  ];

  return [
    {
      title: 'Enrolled reps',
      value: String(enrolled),
      caption:
        started != null
          ? `${started} started · ${certified ?? 0} certified · ${avgProgress}% avg progress`
          : `${avgProgress}% avg progress`,
      captionWrap: true,
      icon: Users,
      iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
      report: {
        why: 'Every rep assigned to this course — whole-team enrollment for the selected training.',
        parts: [
          { label: 'Enrolled', value: String(enrolled) },
          { label: 'Started', value: started != null ? String(started) : ADMIN_EMPTY },
          { label: 'Certified', value: certified != null ? String(certified) : ADMIN_EMPTY },
          { label: 'Average progress', value: `${avgProgress}%` },
        ],
        ramp:
          avgProgress < 50
            ? 'Nudge reps who have not started.'
            : 'Progress is moving. Check who is stuck on the Reps tab.',
      },
    },
    {
      title: 'Team avg score',
      value: avgScore == null ? ADMIN_EMPTY : String(avgScore),
      caption:
        rollup && rollup.scoredCount > 0
          ? `${rollup.scoredCount} scored reps · ${summary.courseCompletionPct}% course complete`
          : `${summary.courseCompletionPct}% course complete`,
      icon: GraduationCap,
      iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
      report: {
        why: 'Average lesson/module score across enrolled reps who have a score in this course.',
        parts: [
          { label: 'Team avg score', value: avgScore == null ? ADMIN_EMPTY : String(avgScore) },
          { label: 'Course completion', value: `${summary.courseCompletionPct}%` },
          { label: 'Stuck reps', value: String(stuck) },
        ],
        ramp:
          avgScore != null && avgScore < 70
            ? 'Open the lowest-scoring reps and coach the lesson they are on.'
            : 'Scores look healthy. Watch pass rates on hard lessons.',
      },
    },
    {
      title: 'Avg pass rate',
      value: summary.avgPassRate == null ? ADMIN_EMPTY : `${summary.avgPassRate}%`,
      caption: `${summary.lessonCount} lessons · scored lessons only`,
      icon: Percent,
      iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
      report: {
        why: 'Share of scored lesson attempts that were passed across this course.',
        parts: [
          {
            label: 'Pass rate',
            value: summary.avgPassRate == null ? ADMIN_EMPTY : `${summary.avgPassRate}%`,
          },
          { label: 'Lessons', value: String(summary.lessonCount) },
        ],
        ramp:
          summary.avgPassRate != null && summary.avgPassRate < 70
            ? 'Revisit the lesson with the lowest pass rate.'
            : 'Pass rate is solid. Move stuck reps forward.',
      },
    },
    {
      title: 'At risk',
      value: String(atRiskLessons),
      caption: `${stuck} stuck reps · ${summary.frictionLesson ? `Friction: ${summary.frictionLesson}` : 'No friction lesson'}`,
      captionWrap: true,
      icon: atRiskLessons > 0 ? BookOpen : Layers,
      iconShell:
        atRiskLessons > 0 || stuck > 0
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
            : stuck > 0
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
  teamRollup,
  periodLabel,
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
  teamRollup?: ReturnType<typeof buildCourseTeamRollup>;
  periodLabel?: string;
}) {
  const tabs = [
    { id: 'reps' as const, label: 'Team reps', count: repCount },
    { id: 'lessons' as const, label: 'Lessons', count: lessonCount },
  ];

  return (
    <div className={ADMIN_DENSE_STACK}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0 flex-1">
          <p className="text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
            Whole team · Course training
          </p>
          <p className="mt-1 text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            {summary.courseTitle}
            {periodLabel ? (
              <span className="font-medium text-[color:var(--t2)]"> · {periodLabel}</span>
            ) : null}
          </p>
          <div className="mt-3 max-w-md">
            <Select value={selectedCourseId} onValueChange={onCourseChange}>
              <SelectTrigger
                className={cn(
                  A_FOCUS,
                  'h-10 w-full rounded-[12px] border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 text-sn-sm font-semibold text-[color:var(--t1)]',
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
          teamRollup,
        })}
      />
    </div>
  );
}
