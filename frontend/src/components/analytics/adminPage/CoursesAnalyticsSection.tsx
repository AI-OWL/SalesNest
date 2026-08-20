'use client';

import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import {
  EmptyPanel,
  ProgressBar,
  ViewMotion,
  type AnalyticsTone,
} from '@/components/analytics/analyticsUi';
import { CoursesLessonsCharts } from '@/components/analytics/adminPage/CoursesLessonsCharts';
import { CoursesModuleDetailDialog } from '@/components/analytics/adminPage/CoursesModuleDetailDialog';
import {
  CoursesAnalyticsHeader,
  type CoursesView,
} from '@/components/analytics/adminPage/coursesAnalyticsUi';
import {
  AdminBlock,
  AdminDetailTable,
  AdminPill,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { Input } from '@/components/ui/input';
import {
  fetchModuleAttemptsToPass,
  fetchModuleTimeSpent,
  type AdminCohortTeam,
  type HatchRepProgressRow,
  type HatchTeamHeatmapCell,
} from '@/features/hatch-admin/api';
import {
  buildCourseSummary,
  buildLessonCards,
  buildRepCourseRows,
  filterHeatmapByCourse,
  filterRepsByCourse,
  listCoursesFromHeatmap,
  type LessonCardData,
} from '@/lib/analytics/coursesAnalyticsDerived';
import { effectiveRangeDays, type AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';

const REP_STATUS: Record<string, { label: string; tone: AnalyticsTone }> = {
  certified: { label: 'Certified', tone: 'green' },
  on_track: { label: 'On track', tone: 'info' },
  stuck: { label: 'Needs help', tone: 'red' },
  not_started: { label: 'Not started', tone: 'neutral' },
};

const LESSON_HEALTH: Record<LessonCardData['health'], { label: string; tone: AnalyticsTone }> = {
  on_track: { label: 'On track', tone: 'green' },
  at_risk: { label: 'At risk', tone: 'amber' },
  behind: { label: 'Behind', tone: 'red' },
};

function startedPct(lesson: LessonCardData): number | null {
  if (lesson.assigned <= 0) return null;
  const started = lesson.passed + lesson.inProgress;
  return Math.round((started / lesson.assigned) * 100);
}

export function CoursesAnalyticsSection({
  heatmap,
  reps,
  cohorts,
  dateRange,
}: {
  heatmap: HatchTeamHeatmapCell[];
  reps: HatchRepProgressRow[];
  cohorts: AdminCohortTeam[];
  dateRange: AnalyticsDateRange;
}) {
  const courses = useMemo(() => listCoursesFromHeatmap(heatmap, cohorts), [heatmap, cohorts]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>(() => courses[0]?.id ?? '');
  const [view, setView] = useState<CoursesView>('lessons');
  const [query, setQuery] = useState('');
  const [selectedLesson, setSelectedLesson] = useState<LessonCardData | null>(null);
  const rangeDays = effectiveRangeDays(dateRange);

  useEffect(() => {
    if (courses.length === 0) return;
    if (!courses.some((c) => c.id === selectedCourseId)) {
      setSelectedCourseId(courses[0]!.id);
    }
  }, [courses, selectedCourseId]);

  const courseHeatmap = useMemo(
    () => (selectedCourseId ? filterHeatmapByCourse(heatmap, selectedCourseId) : heatmap),
    [heatmap, selectedCourseId],
  );
  const courseReps = useMemo(
    () => (selectedCourseId ? filterRepsByCourse(reps, selectedCourseId) : reps),
    [reps, selectedCourseId],
  );
  const apiCourseId = selectedCourseId === '_default' ? undefined : selectedCourseId;

  const timeQuery = useQuery({
    queryKey: ['admin-analytics-module-time', apiCourseId ?? 'all'],
    queryFn: async () => {
      const res = await fetchModuleTimeSpent(apiCourseId);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load time spent');
      return res.data;
    },
    staleTime: 90_000,
    placeholderData: keepPreviousData,
    enabled: Boolean(selectedCourseId),
  });

  const attemptsQuery = useQuery({
    queryKey: ['admin-analytics-attempts-to-pass', apiCourseId ?? 'all'],
    queryFn: async () => {
      const res = await fetchModuleAttemptsToPass(apiCourseId);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load attempts');
      return res.data;
    },
    staleTime: 90_000,
    placeholderData: keepPreviousData,
    enabled: Boolean(selectedCourseId),
  });

  const selectedCourse = courses.find((c) => c.id === selectedCourseId);
  const summary = useMemo(() => buildCourseSummary(courseHeatmap, courseReps), [courseHeatmap, courseReps]);
  const repRows = useMemo(() => buildRepCourseRows(courseHeatmap, courseReps), [courseHeatmap, courseReps]);
  const lessons = useMemo(
    () => buildLessonCards(courseHeatmap, timeQuery.data, attemptsQuery.data),
    [courseHeatmap, timeQuery.data, attemptsQuery.data],
  );

  const lessonById = useMemo(() => new Map(lessons.map((l) => [l.moduleId, l])), [lessons]);
  const atRiskLessons = useMemo(
    () => lessons.filter((l) => l.health !== 'on_track').length,
    [lessons],
  );

  const q = query.trim().toLowerCase();

  const filteredLessons = useMemo(() => {
    if (!q) return lessons;
    return lessons.filter((l) => l.title.toLowerCase().includes(q));
  }, [lessons, q]);

  const filteredReps = useMemo(() => {
    if (!q) return repRows;
    return repRows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.currentModule?.toLowerCase().includes(q) ?? false),
    );
  }, [repRows, q]);

  const openLesson = (moduleId: string) => {
    const lesson = lessonById.get(moduleId);
    if (lesson) setSelectedLesson(lesson);
  };

  if (heatmap.length === 0 || courses.length === 0) {
    return (
      <EmptyPanel
        title="No course data yet"
        hint="Publish a course and enroll reps to see lesson analytics."
      />
    );
  }

  const searchPlaceholder = view === 'lessons' ? 'Search lessons' : 'Search reps';
  const courseTitle = selectedCourse?.title ?? summary.courseTitle;

  return (
    <ViewMotion>
      <CoursesAnalyticsHeader
        courses={courses}
        selectedCourseId={selectedCourseId}
        onCourseChange={setSelectedCourseId}
        view={view}
        onViewChange={(next) => {
          setView(next);
          setQuery('');
        }}
        lessonCount={lessons.length}
        repCount={repRows.length}
        summary={summary}
        atRiskLessons={atRiskLessons}
      />

      {view === 'lessons' ? (
        <CoursesLessonsCharts
          lessons={lessons}
          courseTitle={courseTitle}
          onSelectLesson={openLesson}
        />
      ) : null}

      <AdminBlock
        title={view === 'lessons' ? 'All lessons' : 'Rep progress'}
        subtitle={
          view === 'lessons'
            ? `${filteredLessons.length} lessons in ${courseTitle} — click a row for details.`
            : `${filteredReps.length} reps in ${courseTitle}. Those who need help appear first.`
        }
        action={
          <div className="relative w-full sm:w-[240px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]"
              aria-hidden
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="h-9 rounded-[10px] border-[color:var(--line2)] bg-[color:var(--s1)] pl-9"
              aria-label={searchPlaceholder}
            />
          </div>
        }
      >
        {view === 'lessons' ? (
          <AdminDetailTable
            columns={['#', 'Lesson', 'Started', 'Pass rate', 'Passed', 'Avg tries', 'Avg time', 'Status']}
            empty={q ? 'No lessons match that search.' : 'No lessons in this course.'}
            rows={filteredLessons.map((lesson) => {
              const health = LESSON_HEALTH[lesson.health];
              const started = startedPct(lesson);
              return {
                key: lesson.moduleId,
                onClick: () => setSelectedLesson(lesson),
                cells: [
                  <span key="n" className="tabular-nums text-[color:var(--t3)]">
                    {String(lesson.order + 1).padStart(2, '0')}
                  </span>,
                  <span key="t" className="font-medium text-[color:var(--t1)]">
                    {lesson.title}
                  </span>,
                  started == null ? '—' : `${started}%`,
                  lesson.passRate == null ? '—' : `${lesson.passRate}%`,
                  <span key="p" className="tabular-nums">
                    {lesson.passed}/{lesson.assigned}
                  </span>,
                  lesson.avgAttempts == null ? '—' : lesson.avgAttempts.toFixed(1),
                  lesson.avgMinutes == null ? '—' : `${Math.round(lesson.avgMinutes)}m`,
                  <AdminPill key="s" tone={health.tone}>
                    {health.label}
                  </AdminPill>,
                ],
              };
            })}
          />
        ) : (
          <AdminDetailTable
            columns={['Rep', 'Progress', 'Current lesson', 'Status']}
            empty={q ? 'No reps match that search.' : 'No reps enrolled in this course.'}
            rows={filteredReps.map((r) => {
              const st = REP_STATUS[r.status] ?? REP_STATUS.not_started!;
              return {
                key: r.userId,
                cells: [
                  <span key="n" className="font-medium text-[color:var(--t1)]">
                    {r.name}
                  </span>,
                  <div key="p" className="min-w-[8rem] max-w-[12rem]">
                    <div className="mb-1 flex justify-between text-[11px] tabular-nums text-[color:var(--t2)]">
                      <span>{r.progressPct}%</span>
                      <span>
                        {r.passedModules}/{r.totalModules || '—'} lessons
                      </span>
                    </div>
                    <ProgressBar
                      value={r.progressPct}
                      tone={st.tone === 'red' ? 'amber' : 'info'}
                      size="sm"
                    />
                  </div>,
                  r.currentModule ?? 'Not started',
                  <AdminPill key="st" tone={st.tone}>
                    {st.label}
                  </AdminPill>,
                ],
              };
            })}
          />
        )}
      </AdminBlock>

      <CoursesModuleDetailDialog
        lesson={selectedLesson}
        rangeDays={rangeDays}
        onClose={() => setSelectedLesson(null)}
      />
    </ViewMotion>
  );
}
