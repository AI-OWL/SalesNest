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
import { CoursesProgressMatrixPanel } from '@/components/analytics/adminPage/CoursesProgressMatrixPanel';
import {
  buildCourseTeamRollup,
  CoursesAnalyticsHeader,
  type CoursesView,
} from '@/components/analytics/adminPage/coursesAnalyticsUi';
import {
  AdminBlock,
  ADMIN_DENSE_GAP,
  ADMIN_EMPTY,
  ADMIN_TABLE_MEMBER_COLUMN,
  AdminDetailTable,
  AnalyticsMemberName,
  AdminIndexCell,
  AdminPctCell,
  AdminPill,
  AdminScoreCell,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { ChartCard } from '@/components/analytics/ui/ChartCard';
import { FunnelBars } from '@/components/analytics/ui/FunnelBars';
import { Leaderboard } from '@/components/analytics/ui/Leaderboard';
import { Input } from '@/components/ui/input';
import {
  fetchCoursesSection,
  type CoursesSectionPayload,
  type HatchTeamHeatmapCell,
} from '@/features/hatch-admin/api';
import {
  mapCourseOptionFromApi,
  mapCourseSummaryFromApi,
  mapDropoffFromApi,
  mapLessonCardFromApi,
  mapRepCourseRowFromApi,
  mapTimeOutlierFromApi,
} from '@/lib/analytics/mapAdminAnalyticsApi';
import type { LessonCardData } from '@/lib/analytics/coursesAnalyticsDerived';
import {
  analyticsRangeMetricsCaption,
  analyticsRangeQueryKey,
  effectiveRangeDays,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import { ALL_COURSES_ID } from '@/store/adminAnalyticsStore';
import { cn } from '@/lib/utils';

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

function formatLastActive(iso: string | null): string {
  if (!iso) return 'Never';
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (!Number.isFinite(d) || d < 0) return '0';
  if (d === 0) return 'Today';
  if (d === 1) return 'Yesterday';
  if (d < 14) return `${d}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function CoursesTableSearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative w-full max-w-[280px]">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t2)]"
        aria-hidden
      />
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-9 rounded-[10px] border-[color:var(--line2)] bg-transparent pl-9 text-sn-sm shadow-none"
        aria-label={placeholder}
      />
    </div>
  );
}

export function CoursesAnalyticsSection({
  sectionData: initialData,
  dateRange,
  heatmap = [],
  preferredCourseId,
}: {
  sectionData: CoursesSectionPayload;
  dateRange: AnalyticsDateRange;
  heatmap?: HatchTeamHeatmapCell[];
  /** Sync with page team filter: `all` = every program, or a single course id. */
  preferredCourseId?: string;
}) {
  const rangeKey = analyticsRangeQueryKey(dateRange);
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    () => preferredCourseId ?? ALL_COURSES_ID,
  );
  const [view, setView] = useState<CoursesView>('reps');
  const [query, setQuery] = useState('');
  const [selectedLesson, setSelectedLesson] = useState<LessonCardData | null>(null);
  const rangeDays = effectiveRangeDays(dateRange);
  const periodLabel = analyticsRangeMetricsCaption(dateRange);

  const sectionQuery = useQuery({
    queryKey: ['admin-analytics-courses-section', rangeKey, selectedCourseId],
    queryFn: async () => {
      const res = await fetchCoursesSection(dateRange, selectedCourseId);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load courses analytics');
      return res.data;
    },
    staleTime: 90_000,
    placeholderData: keepPreviousData,
  });

  useEffect(() => {
    if (preferredCourseId) setSelectedCourseId(preferredCourseId);
  }, [preferredCourseId]);

  const sectionData = sectionQuery.data ?? initialData;
  const courses = useMemo(
    () => sectionData.courses.map((c) => mapCourseOptionFromApi(c)),
    [sectionData.courses],
  );

  useEffect(() => {
    if (courses.length === 0) return;
    if (selectedCourseId === ALL_COURSES_ID) return;
    if (!courses.some((c) => c.id === selectedCourseId)) {
      setSelectedCourseId(ALL_COURSES_ID);
    }
  }, [courses, selectedCourseId]);

  const summary = useMemo(() => mapCourseSummaryFromApi(sectionData.summary), [sectionData.summary]);
  const repRows = useMemo(
    () => sectionData.rep_rows.map((r) => mapRepCourseRowFromApi(r)),
    [sectionData.rep_rows],
  );
  const lessons = useMemo(
    () => sectionData.lessons.map((l) => mapLessonCardFromApi(l)),
    [sectionData.lessons],
  );
  const dropoffRows = useMemo(
    () => (sectionData.dropoff_by_module ?? []).map((r) => mapDropoffFromApi(r)),
    [sectionData.dropoff_by_module],
  );
  const timeOutliers = useMemo(
    () => (sectionData.time_outliers ?? []).map((r) => mapTimeOutlierFromApi(r)),
    [sectionData.time_outliers],
  );

  const lessonById = useMemo(() => new Map(lessons.map((l) => [l.moduleId, l])), [lessons]);
  const attentionLessons = useMemo(
    () =>
      lessons
        .filter((l) => l.health !== 'on_track')
        .sort((a, b) => {
          const rank = { behind: 0, at_risk: 1, on_track: 2 };
          return rank[a.health] - rank[b.health] || a.order - b.order;
        }),
    [lessons],
  );
  const atRiskLessons = attentionLessons.length;
  const teamRollup = useMemo(() => buildCourseTeamRollup(repRows), [repRows]);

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

  if (courses.length === 0) {
    return (
      <EmptyPanel
        title="No courses published yet"
        hint="Publish a Hatch course and enroll reps — lesson funnel, pass rates, and at risk modules will appear here."
      />
    );
  }

  const searchPlaceholder = view === 'lessons' ? 'Search lessons' : 'Search reps';
  const selectedCourse =
    selectedCourseId === ALL_COURSES_ID ? null : courses.find((c) => c.id === selectedCourseId);
  const courseTitle =
    selectedCourseId === ALL_COURSES_ID ? 'All programs' : (selectedCourse?.title ?? summary.courseTitle);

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
        attentionLessons={attentionLessons}
        onSelectLesson={openLesson}
        teamRollup={teamRollup}
        periodLabel={periodLabel}
      />

      <div className={cn('grid grid-cols-1 xl:grid-cols-2', ADMIN_DENSE_GAP)}>
        <ChartCard
          title="Whole-team certification funnel"
          subtitle={`${teamRollup.enrolled} enrolled · ${teamRollup.started} started · ${teamRollup.certified} certified`}
        >
          <FunnelBars
            steps={(() => {
              const assigned = teamRollup.enrolled;
              const started = teamRollup.started;
              const completed = teamRollup.completed;
              const certified = teamRollup.certified;
              const base = assigned || 1;
              return [
                { label: 'Assigned', count: assigned, pct: assigned ? 100 : 0 },
                { label: 'Started', count: started, pct: Math.round((started / base) * 100) },
                { label: 'Completed', count: completed, pct: Math.round((completed / base) * 100) },
                { label: 'Certified', count: certified, pct: Math.round((certified / base) * 100) },
              ];
            })()}
            emptyTitle="No one enrolled yet"
            emptyHint="Assign this course to see the funnel."
          />
        </ChartCard>
        <ChartCard
          title="Team leaderboard"
          subtitle={`${teamRollup.scoredCount} scored · ranked by score, then progress`}
        >
          <Leaderboard
            rows={[...repRows]
              .sort((a, b) => (b.avgScore ?? -1) - (a.avgScore ?? -1) || b.progressPct - a.progressPct)
              .slice(0, 8)
              .map((row) => ({
                id: row.userId,
                name: row.name,
                pct: row.progressPct,
                valueLabel: row.avgScore != null ? String(Math.round(row.avgScore)) : `${row.progressPct}%`,
                meta: `${REP_STATUS[row.status]?.label ?? row.status}${row.currentModule ? ` · ${row.currentModule}` : ''}`,
              }))}
            emptyTitle="No reps yet"
            emptyHint="Rankings appear after someone is enrolled."
          />
        </ChartCard>
      </div>

      {view === 'lessons' ? (
        <CoursesLessonsCharts
          lessons={lessons}
          courseTitle={courseTitle}
          onSelectLesson={openLesson}
        />
      ) : null}

      {view === 'reps' && selectedCourseId && selectedCourseId !== ALL_COURSES_ID ? (
        <CoursesProgressMatrixPanel
          heatmap={heatmap}
          courseId={selectedCourseId}
          courseTitle={courseTitle}
        />
      ) : null}

      {view === 'lessons' && (dropoffRows.length > 0 || timeOutliers.length > 0) ? (
        <div
          className={cn(
            'relative z-0 isolate grid grid-cols-1 xl:grid-cols-2 xl:auto-rows-fr xl:items-stretch',
            ADMIN_DENSE_GAP,
          )}
        >
          <AdminBlock
            className="h-full"
            title="Lesson dropoff"
            subtitle="Started here vs passed the previous lesson — where the path leaks."
          >
            {dropoffRows.length === 0 ? (
              <EmptyPanel
                title="No dropoff signal yet"
                hint="Needs consecutive lessons with enrollments and completions."
                minHeight={280}
                className="h-full"
              />
            ) : (
              <AdminDetailTable
                fillHeight
                scrollable
                density="compact"
                columns={[
                  { label: '#', align: 'right', className: 'w-12' },
                  'Lesson',
                  { label: 'Started', align: 'right' },
                  { label: 'Passed', align: 'right' },
                  { label: 'Dropoff', align: 'right' },
                ]}
                empty="No dropoff rows."
                rows={dropoffRows.map((row) => ({
                  key: row.moduleId,
                  onClick: () => openLesson(row.moduleId),
                  cells: [
                    <AdminIndexCell key="n" value={row.order + 1} />,
                    <span key="t" className="font-medium text-[color:var(--t1)]">
                      {row.title}
                    </span>,
                    <span key="s" className="tabular-nums font-medium text-[color:var(--t1)]">
                      {row.started}
                    </span>,
                    <span key="p" className="tabular-nums font-medium text-[color:var(--t1)]">
                      {row.passed}
                    </span>,
                    row.dropoffPct == null ? (
                      <span key="d" className="text-[color:var(--t3)]">
                        {ADMIN_EMPTY}
                      </span>
                    ) : (
                      <div key="d" className="inline-flex min-w-[4.5rem] flex-col items-end gap-1">
                        <span
                          className={cn(
                            'text-sn-sm font-semibold tabular-nums leading-none',
                            row.dropoffPct >= 25
                              ? 'text-[color:var(--r)]'
                              : row.dropoffPct >= 15
                                ? 'text-[color:var(--a)]'
                                : 'text-[color:var(--t1)]',
                          )}
                        >
                          {row.dropoffPct}%
                        </span>
                        <span className="h-1 w-full max-w-[4.5rem] overflow-hidden rounded-full bg-[color:var(--s2)]">
                          <span
                            className="block h-full rounded-full"
                            style={{
                              width: `${Math.max(4, Math.min(100, row.dropoffPct))}%`,
                              background:
                                row.dropoffPct >= 25
                                  ? 'var(--r)'
                                  : row.dropoffPct >= 15
                                    ? 'var(--a)'
                                    : 'var(--blue)',
                            }}
                          />
                        </span>
                      </div>
                    ),
                  ],
                }))}
              />
            )}
          </AdminBlock>
          <AdminBlock
            className="h-full"
            title="Time outliers"
            subtitle="Lessons taking >1.5× typical time — rewrite or coach candidates."
          >
            {timeOutliers.length === 0 ? (
              <EmptyPanel
                title="No time outliers"
                hint="When a lesson runs long vs peers, it shows up here."
                minHeight={280}
                className="h-full"
              />
            ) : (
              <AdminDetailTable
                fillHeight
                scrollable
                density="compact"
                columns={[
                  'Lesson',
                  { label: 'Avg min', align: 'right' },
                  { label: 'Expected', align: 'right' },
                  { label: 'Ratio', align: 'right' },
                ]}
                empty="No outliers."
                rows={timeOutliers.map((row) => ({
                  key: row.moduleId,
                  onClick: () => openLesson(row.moduleId),
                  cells: [
                    <span key="t" className="font-medium text-[color:var(--t1)]">
                      {row.title}
                    </span>,
                    <span key="a" className="tabular-nums font-medium text-[color:var(--t1)]">
                      {Math.round(row.avgMinutes)}
                    </span>,
                    <span key="e" className="tabular-nums text-[color:var(--t2)]">
                      {Math.round(row.expectedMinutes)}
                    </span>,
                    <AdminPill key="r" tone={row.ratio >= 2 ? 'red' : 'amber'}>
                      {row.ratio.toFixed(1)}×
                    </AdminPill>,
                  ],
                }))}
              />
            )}
          </AdminBlock>
        </div>
      ) : null}

      <AdminBlock
        className="relative z-0 mt-1"
        title={view === 'lessons' ? 'All lessons' : 'Rep progress'}
        subtitle={
          view === 'lessons'
            ? `${filteredLessons.length} lessons · click a row for drill-down`
            : `${filteredReps.length} reps · needs-help sorted first`
        }
      >
        {view === 'lessons' ? (
          <AdminDetailTable
            scrollable
            primaryColumn={1}
            bareToolbar
            toolbar={
              <div className="flex w-full flex-wrap items-center justify-between gap-3">
                <CoursesTableSearch
                  value={query}
                  onChange={setQuery}
                  placeholder={searchPlaceholder}
                />
                <span className="text-sn-xs tabular-nums text-[color:var(--t2)]">
                  {filteredLessons.length} of {lessons.length} lessons
                </span>
              </div>
            }
            footerLabel={`${filteredLessons.length} lesson${filteredLessons.length === 1 ? '' : 's'}`}
            columns={[
              { label: '#', align: 'right', className: 'w-12' },
              'Lesson',
              { label: 'Started', align: 'right' },
              { label: 'Pass rate', align: 'right' },
              { label: 'Avg score', align: 'right' },
              { label: 'Passed', align: 'right' },
              { label: 'Avg tries', align: 'right' },
              { label: 'Avg time', align: 'right' },
              'Status',
            ]}
            empty={q ? 'No lessons match that search.' : 'No lessons in this course.'}
            rows={filteredLessons.map((lesson) => {
              const health = LESSON_HEALTH[lesson.health];
              const started = startedPct(lesson);
              return {
                key: lesson.moduleId,
                onClick: () => setSelectedLesson(lesson),
                cells: [
                  <AdminIndexCell key="n" value={lesson.order + 1} />,
                  <div key="t" className="min-w-0 max-w-[22rem]">
                    <p className="truncate font-semibold text-[color:var(--t1)]">{lesson.title}</p>
                    {lesson.format ? (
                      <p className="mt-0.5 truncate text-sn-xs capitalize text-[color:var(--t3)]">
                        {lesson.format.replace(/_/g, ' ')}
                      </p>
                    ) : null}
                  </div>,
                  <AdminPctCell key="st" value={started} warnBelow={50} />,
                  <AdminPctCell key="pr" value={lesson.passRate} warnBelow={70} />,
                  <AdminScoreCell key="as" value={lesson.avgScore} />,
                  <span key="p" className="tabular-nums text-[color:var(--t1)]">
                    <span className="font-semibold">{lesson.passed}</span>
                    <span className="text-[color:var(--t3)]">/{lesson.assigned}</span>
                  </span>,
                  lesson.avgAttempts == null ? (
                    <span key="at" className="text-[color:var(--t3)]">
                      {ADMIN_EMPTY}
                    </span>
                  ) : (
                    <span
                      key="at"
                      className={cn(
                        'tabular-nums font-medium',
                        lesson.avgAttempts >= 2.5
                          ? 'text-[color:var(--a)]'
                          : 'text-[color:var(--t1)]',
                      )}
                    >
                      {lesson.avgAttempts.toFixed(1)}
                    </span>
                  ),
                  lesson.avgMinutes == null ? (
                    <span key="tm" className="text-[color:var(--t3)]">
                      {ADMIN_EMPTY}
                    </span>
                  ) : (
                    <span
                      key="tm"
                      className={cn(
                        'tabular-nums font-medium',
                        lesson.longerThanUsual
                          ? 'text-[color:var(--a)]'
                          : 'text-[color:var(--t1)]',
                      )}
                    >
                      {Math.round(lesson.avgMinutes)}m
                      {lesson.longerThanUsual ? (
                        <span className="ml-1 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--a)]">
                          long
                        </span>
                      ) : null}
                    </span>
                  ),
                  <AdminPill key="s" tone={health.tone}>
                    {health.label}
                  </AdminPill>,
                ],
              };
            })}
          />
        ) : (
          <AdminDetailTable
            scrollable
            primaryColumn={0}
            bareToolbar
            toolbar={
              <div className="flex w-full flex-wrap items-center justify-between gap-3">
                <CoursesTableSearch
                  value={query}
                  onChange={setQuery}
                  placeholder={searchPlaceholder}
                />
                <span className="text-sn-xs tabular-nums text-[color:var(--t2)]">
                  {filteredReps.length} of {repRows.length} reps
                </span>
              </div>
            }
            footerLabel={`${filteredReps.length} rep${filteredReps.length === 1 ? '' : 's'}`}
            columns={[
              { label: 'Rep', className: ADMIN_TABLE_MEMBER_COLUMN },
              'Progress',
              { label: 'Avg score', align: 'right' },
              'Current lesson',
              'Last active',
              'Status',
            ]}
            empty={q ? 'No reps match that search.' : 'No reps enrolled in this course.'}
            rows={filteredReps.map((r) => {
              const st = REP_STATUS[r.status] ?? REP_STATUS.not_started!;
              return {
                key: r.userId,
                cells: [
                  <div key="n" className="flex min-w-0 items-start gap-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] text-sn-xs font-semibold tracking-wide text-[color:var(--t2)]">
                      {r.name
                        .split(' ')
                        .map((p) => p[0])
                        .filter(Boolean)
                        .slice(0, 2)
                        .join('')
                        .toUpperCase()}
                    </span>
                    <AnalyticsMemberName name={r.name} />
                  </div>,
                  <div key="p" className="min-w-[9rem] max-w-[13rem]">
                    <div className="mb-1.5 flex justify-between gap-2 text-sn-xs tabular-nums">
                      <span className="font-semibold text-[color:var(--t1)]">{r.progressPct}%</span>
                      <span className="text-[color:var(--t3)]">
                        {r.passedModules}/{r.totalModules || '0'}
                      </span>
                    </div>
                    <ProgressBar
                      value={r.progressPct}
                      tone={st.tone === 'red' ? 'amber' : 'info'}
                      size="sm"
                    />
                  </div>,
                  <AdminScoreCell
                    key="sc"
                    value={r.avgScore == null || r.avgScore <= 0 ? null : r.avgScore}
                  />,
                  <span
                    key="cur"
                    className="block min-w-[6rem] max-w-[16rem] text-sn-sm leading-snug text-[color:var(--t2)] [overflow-wrap:anywhere]"
                    title={r.currentModule ?? undefined}
                  >
                    {r.currentModule ?? 'Not started'}
                  </span>,
                  <span key="la" className="tabular-nums text-sn-xs text-[color:var(--t2)]">
                    {formatLastActive(r.lastActive)}
                  </span>,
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
