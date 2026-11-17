'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  Layers,
  Play,
  RefreshCw,
  Search,
} from 'lucide-react';
import { RepPageHeader } from '@/components/layout/RepPageHeader';
import { RepProgramsPageSkeleton } from '@/components/layout/rep-route-skeletons';
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { REP_HATCH_SUMMARY_KPI_GRID_4, REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { REP_ANALYTICS_TAB_PANEL_CLASS } from '@/features/analytics/rep/repAnalyticsUi';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  APP_FILTER_SELECT_CONTENT,
  APP_FILTER_SELECT_ITEM,
  APP_FILTER_SELECT_TRIGGER,
} from '@/components/hatch/hatchUiTokens';
import {
  REP_HOME_GC_MS,
  REP_HOME_ENROLLMENTS_STALE_MS,
  REP_HOME_STALE_MS,
  repHomeEnrolledCoursesQueryKey,
  repHomeLibraryCatalogQueryKey,
  repHomeProgressQueryKey,
} from '@/features/home/repHomeQueryKeys';
import { fetchRepHomeLearnProgress } from '@/features/home/repHomeQueries';
import { useRepHomeEnrollmentsSync } from '@/features/home/useRepHomeEnrollmentsSync';
import {
  fetchRepHomeEnrolledCourses,
  isEnrollmentCompleted,
  isEnrollmentPreviousProgram,
  mergeEnrolledCoursesWithLibrary,
  resolveLearnerCourseProgressDisplay,
  resolveRepHomeProgramCardLearnAction,
  resolveRepHomeProgramModuleCount,
  type RepHomeEnrolledCourse,
  type RepHomeProgramCardPathStatus,
} from '@/features/home/repHomeEnrolledCourses';
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary';
import { hatchLearnModuleHref } from '@/lib/hatch/hatchLearnModuleHref';
import { REP_HOME_PROGRAMS_PATH } from '@/features/home/repHomeProgramsConstants';
import { dispatchRepHomeEnrollmentChanged } from '@/features/home/repHomeEnrollmentSync';
import { setStoredRepHomeEnrollmentId } from '@/features/home/repHomeQueries';
import { moduleBlockPct, orderedModules, pickResumeModule } from '@/features/home/repHomeResumeUtils';
import { authFetch } from '@/lib/api/authFetch';
import type { WorkBoardItem } from '@/features/work-board/api';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';
import { REP_HOME_PRIMARY_BTN } from '@/features/home/repHomePageChrome';

type StatusFilter = 'all' | 'in_progress' | 'completed';
type TypeFilter = 'all' | 'module' | 'practice';

const OPEN_WB = new Set(['todo', 'in_progress', 'check', 'blocked']);
/** Match mock: two active rows visible; rest paginated. */
const ACTIVE_TRAINING_PAGE_SIZE = 2;
/** Steps shown in Continue panel (remaining path, not full course). */
const CONTINUE_STEP_WINDOW = 5;

/** Shared height for “Your active training” and “Continue …” panels. */
const COURSE_PROGRESS_MAIN_PANEL = cn(
  ENTERPRISE_SURFACE_PANEL,
  'flex h-[27rem] min-h-[27rem] max-h-[27rem] flex-col overflow-hidden p-0',
);

/** “Recently completed” (left) matches “My Progress” promo (right). */
const COURSE_PROGRESS_SECONDARY_PANEL = cn(
  ENTERPRISE_SURFACE_PANEL,
  'flex h-[12rem] min-h-[12rem] max-h-[12rem] flex-col overflow-hidden',
);

const COMPLETED_LIST_PAGE_SIZE = 2;

function formatDueShort(due: string | null | undefined): string | null {
  if (!due) return null;
  const ms = Date.parse(due.length <= 10 ? `${due}T12:00:00` : due);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function cleanAssignmentTitle(title: string): string {
  return title
    .replace(/^Complete course:\s*/i, '')
    .replace(/^Complete training scenario:\s*/i, '')
    .replace(/^["']|["']$/g, '')
    .trim();
}

function assignerLabel(item: WorkBoardItem | undefined): string | null {
  const name = item?.created_by?.full_name?.trim();
  if (name) return name;
  return null;
}

function isOverdue(due: string | null | undefined): boolean {
  if (!due) return false;
  const ms = Date.parse(due.length <= 10 ? `${due}T12:00:00` : due);
  if (!Number.isFinite(ms)) return false;
  const end = new Date(ms);
  end.setHours(23, 59, 59, 999);
  return Date.now() > end.getTime();
}

function isCourseInProgress(row: RepHomeEnrolledCourse): boolean {
  if (isEnrollmentCompleted(row) || isEnrollmentPreviousProgram(row)) return false;
  const total = resolveRepHomeProgramModuleCount(row);
  const { completed } = resolveLearnerCourseProgressDisplay({
    completedModules: row.completedModules,
    totalModules: total,
    progressPercent: row.progressPercent,
    enrollmentStatus: row.enrollmentStatus,
    completedAt: row.completedAt,
  });
  return completed > 0;
}

function resolveCoursePathStatus(item: RepHomeEnrolledCourse): RepHomeProgramCardPathStatus {
  if (isEnrollmentCompleted(item)) return 'completed';
  if (isEnrollmentPreviousProgram(item)) return 'previous';
  return 'active';
}

type ProgressRow =
  | {
      id: string;
      kind: 'module';
      title: string;
      meta: string;
      enrollmentId: string;
      courseId: string;
      due: string | null;
      progressLabel: string;
      pct: number;
      href: string;
      primary: boolean;
    }
  | {
      id: string;
      kind: 'practice';
      title: string;
      meta: string;
      due: string | null;
      progressLabel: string;
      pct: number;
      href: string;
      primary: boolean;
    };

function matchWorkBoardForCourse(
  courseTitle: string,
  items: WorkBoardItem[],
): WorkBoardItem | undefined {
  const needle = courseTitle.trim().toLowerCase();
  if (!needle) return undefined;
  return items.find((item) => {
    if (item.kind !== 'course_assignment') return false;
    const t = cleanAssignmentTitle(item.title).toLowerCase();
    return t === needle || t.includes(needle) || needle.includes(t);
  });
}

function buildCourseRow(
  row: RepHomeEnrolledCourse,
  workBoard: WorkBoardItem[],
): ProgressRow {
  const total = resolveRepHomeProgramModuleCount(row);
  const { pct, completed } = resolveLearnerCourseProgressDisplay({
    completedModules: row.completedModules,
    totalModules: total,
    progressPercent: row.progressPercent,
    enrollmentStatus: row.enrollmentStatus,
    completedAt: row.completedAt,
  });
  const pathStatus = resolveCoursePathStatus(row);
  const learn = resolveRepHomeProgramCardLearnAction(row, pathStatus);
  const moduleId = learn.moduleId;
  const wb = matchWorkBoardForCourse(row.course.title, workBoard);
  const assigner = assignerLabel(wb);
  const href =
    moduleId && !learn.disabled
      ? hatchLearnModuleHref(moduleId, {
          courseId: row.course.id,
          enrollmentId: row.enrollmentId,
        })
      : `/library/courses/${encodeURIComponent(row.course.id)}`;

  return {
    id: row.enrollmentId || row.course.id,
    kind: 'module',
    title: row.course.title || 'Training',
    meta: assigner ? `Module · Assigned by ${assigner}` : 'Module · Assigned training',
    enrollmentId: row.enrollmentId,
    courseId: row.course.id,
    due: wb?.due_date ?? null,
    progressLabel:
      total > 0 ? `${completed} of ${total} modules complete` : `${pct}% complete`,
    pct,
    href,
    primary: completed > 0,
  };
}

function buildPracticeRows(items: WorkBoardItem[]): ProgressRow[] {
  return items
    .filter(
      (item) =>
        OPEN_WB.has(item.status) &&
        (item.kind === 'scenario_assignment' || item.kind === 'scenario_unassigned'),
    )
    .map((item) => {
      const assigner = assignerLabel(item);
      const inProg = item.status === 'in_progress' || item.status === 'check';
      return {
        id: item.id,
        kind: 'practice' as const,
        title: cleanAssignmentTitle(item.title) || 'Practice assignment',
        meta: assigner
          ? `Practice assignment · Assigned by ${assigner}`
          : 'Practice assignment',
        due: item.due_date ?? null,
        progressLabel: inProg ? 'In progress' : 'Not started',
        pct: inProg ? 33 : 0,
        href: item.action_url?.trim() || '/training',
        primary: inProg,
      };
    });
}

type RepCourseProgressPageProps = {
  /** When true, omit duplicate page header — parent owns title/tabs (Hatch analytics). */
  embedded?: boolean;
};

export function RepCourseProgressPage({ embedded = false }: RepCourseProgressPageProps) {
  const { user, initialized: authInitialized } = useAuthStore();
  useRepHomeEnrollmentsSync();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('in_progress');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [search, setSearch] = useState('');
  const [focusedEnrollmentId, setFocusedEnrollmentId] = useState<string | null>(null);
  const [activeTrainingPage, setActiveTrainingPage] = useState(0);
  const [completedListPage, setCompletedListPage] = useState(0);
  const [highlightedKpi, setHighlightedKpi] = useState<string | null>(null);

  const coursesQuery = useQuery({
    queryKey: repHomeEnrolledCoursesQueryKey(user?.id),
    queryFn: fetchRepHomeEnrolledCourses,
    enabled: Boolean(user?.id && authInitialized),
    staleTime: REP_HOME_ENROLLMENTS_STALE_MS,
    gcTime: REP_HOME_GC_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  const libraryCatalogQuery = useQuery({
    queryKey: repHomeLibraryCatalogQueryKey(user?.id),
    queryFn: fetchHatchCoursesForLibrary,
    enabled: Boolean(user?.id && authInitialized),
    staleTime: REP_HOME_STALE_MS,
    gcTime: REP_HOME_GC_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const workBoardQuery = useQuery({
    queryKey: ['rep-course-progress', 'work-board', user?.id],
    queryFn: async () => {
      const res = await authFetch<{ items: WorkBoardItem[] }>('/api/work-board/items?mine=true');
      if (res.error) throw new Error(res.error);
      return res.data?.items ?? [];
    },
    enabled: Boolean(user?.id && authInitialized),
    staleTime: 60_000,
  });

  const enrolledCourses = useMemo(() => {
    const base = coursesQuery.data ?? [];
    return mergeEnrolledCoursesWithLibrary(base, libraryCatalogQuery.data ?? []);
  }, [coursesQuery.data, libraryCatalogQuery.data]);

  const workBoard = useMemo(
    () => workBoardQuery.data ?? [],
    [workBoardQuery.data],
  );

  const summary = useMemo(() => {
    const assigned = enrolledCourses.filter((c) => !isEnrollmentPreviousProgram(c));
    const completed = assigned.filter((c) => isEnrollmentCompleted(c));
    const inProgress = assigned.filter((c) => isCourseInProgress(c));
    const openItems = workBoard.filter((i) => OPEN_WB.has(i.status));
    const overdueFromWb = openItems.filter((i) => isOverdue(i.due_date)).length;
    const overdueCourses = assigned.filter((c) => {
      if (isEnrollmentCompleted(c)) return false;
      const wb = matchWorkBoardForCourse(c.course.title, workBoard);
      return wb ? isOverdue(wb.due_date) : false;
    }).length;
    return {
      assigned: assigned.length,
      completed: completed.length,
      inProgress: inProgress.length,
      overdue: Math.max(overdueFromWb, overdueCourses),
    };
  }, [enrolledCourses, workBoard]);

  const activeCourseRows = useMemo(() => {
    return enrolledCourses
      .filter((c) => isCourseInProgress(c))
      .map((c) => buildCourseRow(c, workBoard));
  }, [enrolledCourses, workBoard]);

  const practiceRows = useMemo(() => buildPracticeRows(workBoard), [workBoard]);

  const activeRows = useMemo(() => {
    const merged = [...activeCourseRows, ...practiceRows.filter((p) => p.pct > 0 || p.primary)];
    return merged.sort((a, b) => {
      const aDue = a.due ? Date.parse(a.due) : Number.POSITIVE_INFINITY;
      const bDue = b.due ? Date.parse(b.due) : Number.POSITIVE_INFINITY;
      return aDue - bDue;
    });
  }, [activeCourseRows, practiceRows]);

  const completedCourses = useMemo(() => {
    return enrolledCourses
      .filter((c) => isEnrollmentCompleted(c))
      .sort((a, b) => {
        const ta = a.completedAt ? Date.parse(a.completedAt) : Date.parse(a.updatedAt);
        const tb = b.completedAt ? Date.parse(b.completedAt) : Date.parse(b.updatedAt);
        return tb - ta;
      });
  }, [enrolledCourses]);

  useEffect(() => {
    if (focusedEnrollmentId) return;
    const first = activeCourseRows[0];
    if (first?.kind === 'module') setFocusedEnrollmentId(first.enrollmentId);
  }, [activeCourseRows, focusedEnrollmentId]);

  const focusEnrollmentId = focusedEnrollmentId;

  const focusProgressQuery = useQuery({
    queryKey: repHomeProgressQueryKey(user?.id, focusEnrollmentId),
    queryFn: () => fetchRepHomeLearnProgress({ enrollmentId: focusEnrollmentId ?? undefined }),
    enabled: Boolean(user?.id && authInitialized && focusEnrollmentId),
    staleTime: REP_HOME_STALE_MS,
    gcTime: REP_HOME_GC_MS,
  });

  const focusCourse = useMemo(
    () => enrolledCourses.find((c) => c.enrollmentId === focusEnrollmentId) ?? null,
    [enrolledCourses, focusEnrollmentId],
  );

  const focusModules = useMemo(
    () => orderedModules(focusProgressQuery.data ?? null),
    [focusProgressQuery.data],
  );
  const resumeMod = useMemo(() => pickResumeModule(focusModules), [focusModules]);
  const resumeIndex = useMemo(
    () => (resumeMod ? focusModules.findIndex((m) => m.id === resumeMod.id) : 0),
    [focusModules, resumeMod],
  );
  const visibleSteps = useMemo(() => {
    if (!focusModules.length) return { items: [] as typeof focusModules, hiddenAfter: 0 };
    const idx = resumeIndex >= 0 ? resumeIndex : 0;
    const start = Math.max(0, idx - 1);
    const end = Math.min(focusModules.length, start + CONTINUE_STEP_WINDOW);
    const adjustedStart = Math.max(0, end - CONTINUE_STEP_WINDOW);
    return {
      items: focusModules.slice(adjustedStart, end),
      hiddenAfter: focusModules.length - end,
    };
  }, [focusModules, resumeIndex]);
  const focusWb = useMemo(
    () =>
      focusCourse ? matchWorkBoardForCourse(focusCourse.course.title, workBoard) : undefined,
    [focusCourse, workBoard],
  );


  const courseKpis = useMemo(() => {
    const assigned = summary.assigned;
    const pct = (n: number) => (assigned > 0 ? Math.round((n / assigned) * 100) : 0);
    const onTrack =
      assigned > 0 ? Math.round(((assigned - summary.overdue) / assigned) * 100) : 100;
    return [
      {
        id: 'total' as const,
        name: 'Assigned',
        value: String(summary.assigned),
        change: assigned > 0 ? 'Active enrollments' : 'Nothing assigned yet',
        Icon: Layers,
        iconShell: REP_KPI_ICON_SHELL.sky,
      },
      {
        id: 'completed' as const,
        name: 'Completed',
        value: String(summary.completed),
        change: assigned > 0 ? `${pct(summary.completed)}% of assigned` : 'No assignments yet',
        Icon: CheckCircle2,
        iconShell: REP_KPI_ICON_SHELL.emerald,
      },
      {
        id: 'inProgress' as const,
        name: 'In progress',
        value: String(summary.inProgress),
        change: assigned > 0 ? `${pct(summary.inProgress)}% still open` : 'No assignments yet',
        Icon: RefreshCw,
        iconShell: REP_KPI_ICON_SHELL.violet,
      },
      {
        id: 'modules' as const,
        name: 'Overdue',
        value: String(summary.overdue),
        change: summary.overdue > 0 ? 'Needs attention' : `${onTrack}% on track`,
        Icon: AlertCircle,
        iconShell: REP_KPI_ICON_SHELL.red,
      },
    ];
  }, [summary]);

  const filteredActiveForTable = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeRows.filter((row) => {
      if (typeFilter === 'module' && row.kind !== 'module') return false;
      if (typeFilter === 'practice' && row.kind !== 'practice') return false;
      if (q && !row.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [activeRows, search, typeFilter]);

  const activeTrainingPages = Math.max(
    1,
    Math.ceil(filteredActiveForTable.length / ACTIVE_TRAINING_PAGE_SIZE),
  );
  const safeActivePage = Math.min(activeTrainingPage, activeTrainingPages - 1);
  const pagedActiveRows = useMemo(() => {
    const start = safeActivePage * ACTIVE_TRAINING_PAGE_SIZE;
    return filteredActiveForTable.slice(start, start + ACTIVE_TRAINING_PAGE_SIZE);
  }, [filteredActiveForTable, safeActivePage]);

  useEffect(() => {
    setActiveTrainingPage(0);
    setCompletedListPage(0);
  }, [statusFilter, typeFilter, search]);

  const completedListPages = Math.max(
    1,
    Math.ceil(completedCourses.length / COMPLETED_LIST_PAGE_SIZE),
  );
  const safeCompletedPage = Math.min(completedListPage, completedListPages - 1);
  const pagedCompletedCourses = useMemo(() => {
    const start = safeCompletedPage * COMPLETED_LIST_PAGE_SIZE;
    return completedCourses.slice(start, start + COMPLETED_LIST_PAGE_SIZE);
  }, [completedCourses, safeCompletedPage]);

  const showActiveSection = statusFilter === 'all' || statusFilter === 'in_progress';

  const selectEnrollment = (enrollmentId: string) => {
    if (user?.id) setStoredRepHomeEnrollmentId(user.id, enrollmentId);
    dispatchRepHomeEnrollmentChanged(enrollmentId);
    setFocusedEnrollmentId(enrollmentId);
  };

  const pending = coursesQuery.isLoading && !coursesQuery.isFetched;

  const continueHref =
    resumeMod && focusCourse
      ? hatchLearnModuleHref(resumeMod.id, {
          courseId: focusCourse.course.id,
          enrollmentId: focusCourse.enrollmentId,
        })
      : focusCourse
        ? `/library/courses/${encodeURIComponent(focusCourse.course.id)}`
        : REP_HOME_PROGRAMS_PATH;

  const focusDue = focusWb?.due_date ?? null;

  const focusModuleProgress = useMemo(() => {
    if (!focusModules.length) return { done: 0, total: 0, pct: 0 };
    const done = focusModules.filter(
      (m) => (m.progress_status ?? '').toLowerCase() === 'completed',
    ).length;
    const total = focusModules.length;
    return { done, total, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
  }, [focusModules]);

  const resumeBlockPct = resumeMod ? moduleBlockPct(resumeMod) : 0;

  const stackClass = 'sn-dashboard-readable w-full space-y-8 pb-24';

  return (
    <div className={embedded ? 'min-w-0' : stackClass}>
      {pending ? (
        <div aria-busy aria-label="Loading course progress">
          <RepProgramsPageSkeleton />
        </div>
      ) : (
        <div className={cn(embedded ? REP_ANALYTICS_TAB_PANEL_CLASS : 'page-enter space-y-8')}>
          {embedded ? null : (
            <RepPageHeader
              roleLabel="Analytics"
              pageTitle="Course Progress"
              subtitle="See what you've completed and what to finish next."
              actions={
                <Link
                  href={REP_HOME_PROGRAMS_PATH}
                  className={cn(
                    REP_HOME_PRIMARY_BTN,
                    'h-9 border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 text-[color:var(--t1)] shadow-none hover:bg-[color:var(--s3)]',
                  )}
                >
                  <BookOpen className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                  Browse courses
                </Link>
              }
            />
          )}

          {coursesQuery.isError ? (
            <section className={cn(ENTERPRISE_SURFACE_PANEL, 'px-6 py-10 text-center')} role="alert">
              <p className="text-sn-base font-semibold text-[color:var(--t1)]">
                Could not load your training
              </p>
              <button
                type="button"
                onClick={() => void coursesQuery.refetch()}
                className="mt-4 text-sn-sm font-semibold text-[color:var(--blue)]"
              >
                Retry
              </button>
            </section>
          ) : (
            <>
              <section aria-label="Course progress summary">
                <div className={REP_HATCH_SUMMARY_KPI_GRID_4}>
                  {courseKpis.map((item, i) => (
                    <WorkspaceKpiStatisticCard
                      key={item.name}
                      title={item.name}
                      valueDisplay={String(item.value)}
                      priorDisplay={item.change}
                      headerIcon={item.Icon}
                      headerIconShellClassName={item.iconShell}
                      onClick={() =>
                        setHighlightedKpi((prev) => (prev === item.name ? null : item.name))
                      }
                      selected={highlightedKpi === item.name}
                      motionDelayMs={70 + i * 75}
                    />
                  ))}
                </div>
              </section>

              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap gap-2" role="group" aria-label="Filter assignments">
                  {(
                    [
                      { id: 'all' as const, label: 'All', count: summary.assigned },
                      { id: 'in_progress' as const, label: 'In progress', count: summary.inProgress },
                      { id: 'completed' as const, label: 'Completed', count: summary.completed },
                    ] as const
                  ).map((tab) => {
                    const active = statusFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setStatusFilter(tab.id)}
                        className={cn(
                          'inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-sn-xs font-semibold transition-[border-color,background-color,color] duration-150',
                          active
                            ? 'border-[color:var(--blue)] bg-[color:var(--blue)] text-white'
                            : 'border-[color:var(--line2)] bg-[color:var(--s2)]/90 text-[color:var(--t2)] hover:border-[color:var(--line)] hover:text-[color:var(--t1)]',
                        )}
                      >
                        {tab.label}
                        <span className={cn('tabular-nums', active ? 'text-white/90' : '')}>
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center lg:max-w-xl lg:flex-none">
                  <label className="relative min-w-0 flex-1">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[color:var(--t3)]"
                      aria-hidden
                    />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search assigned training"
                      className="h-9 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] pl-9 pr-3 text-sn-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
                    />
                  </label>
                  <Select
                    value={typeFilter}
                    onValueChange={(v) => setTypeFilter(v as TypeFilter)}
                  >
                    <SelectTrigger className={cn(APP_FILTER_SELECT_TRIGGER, 'h-9 w-full sm:w-[9.5rem]')}>
                      <SelectValue placeholder="All types" />
                    </SelectTrigger>
                    <SelectContent className={APP_FILTER_SELECT_CONTENT}>
                      <SelectItem value="all" className={APP_FILTER_SELECT_ITEM}>
                        All types
                      </SelectItem>
                      <SelectItem value="module" className={APP_FILTER_SELECT_ITEM}>
                        Modules
                      </SelectItem>
                      <SelectItem value="practice" className={APP_FILTER_SELECT_ITEM}>
                        Practice
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] xl:items-start">
                <div className="flex min-w-0 flex-col gap-6">
                  {showActiveSection ? (
                    <section className={COURSE_PROGRESS_MAIN_PANEL} aria-label="Your active training">
                      <div className="shrink-0 border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
                        <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">
                          Your active training
                        </h2>
                        <p className="mt-0.5 text-sn-xs text-[color:var(--t2)]">
                          {activeRows.length === 1
                            ? '1 assignment in progress'
                            : `${activeRows.length} assignments in progress`}
                        </p>
                      </div>
                      <div className="flex min-h-0 flex-1 flex-col">
                        {filteredActiveForTable.length === 0 ? (
                          <p className="flex flex-1 items-center justify-center px-6 text-center text-sn-sm text-[color:var(--t2)]">
                            No active assignments match your filters.
                          </p>
                        ) : (
                          <>
                            <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto">
                              <table className="w-full min-w-[640px] text-left text-sn-sm">
                                <thead>
                                  <tr className="border-b border-[color:var(--line2)] text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                                    <th className="px-5 py-3 font-semibold sm:px-6">Training</th>
                                    <th className="px-3 py-3 font-semibold">Progress</th>
                                    <th className="px-3 py-3 font-semibold">Due</th>
                                    <th className="px-5 py-3 font-semibold sm:px-6">Next step</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {pagedActiveRows.map((row) => {
                                    const dueLabel = formatDueShort(row.due) ?? '—';
                                    const isFocus =
                                      row.kind === 'module' &&
                                      row.enrollmentId === focusEnrollmentId;
                                    return (
                                      <tr
                                        key={row.id}
                                        className="border-b border-[color:var(--line2)] last:border-0"
                                      >
                                        <td className="px-5 py-4 sm:px-6">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (row.kind === 'module') {
                                                selectEnrollment(row.enrollmentId);
                                              }
                                            }}
                                            className="text-left"
                                          >
                                            <span
                                              className={cn(
                                                'block font-semibold',
                                                isFocus || row.primary
                                                  ? 'text-[color:var(--blue)]'
                                                  : 'text-[color:var(--t1)]',
                                              )}
                                            >
                                              {row.title}
                                            </span>
                                            <span className="mt-0.5 block text-sn-xs text-[color:var(--t2)]">
                                              {row.meta}
                                            </span>
                                          </button>
                                        </td>
                                        <td className="px-3 py-4">
                                          <p className="text-sn-xs text-[color:var(--t2)]">
                                            {row.progressLabel}
                                          </p>
                                          <div className="mt-2 h-1.5 w-full max-w-[8rem] overflow-hidden rounded-full bg-[color:var(--s4)]">
                                            <div
                                              className={cn(
                                                'h-full rounded-full',
                                                row.pct < 40
                                                  ? 'bg-[color:var(--r)]'
                                                  : row.pct < 80
                                                    ? 'bg-[color:var(--a)]'
                                                    : 'bg-[color:var(--g)]',
                                              )}
                                              style={{ width: `${Math.min(100, row.pct)}%` }}
                                            />
                                          </div>
                                        </td>
                                        <td className="px-3 py-4 tabular-nums text-[color:var(--t2)]">
                                          {dueLabel}
                                        </td>
                                        <td className="px-5 py-4 sm:px-6">
                                          <Link
                                            href={row.href}
                                            className={cn(
                                              'inline-flex h-8 items-center rounded-lg px-3.5 text-sn-xs font-semibold transition-colors',
                                              row.primary
                                                ? 'bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]'
                                                : 'border border-[color:var(--bb)] bg-transparent text-[color:var(--blue)] hover:bg-[color:var(--blue)]/10',
                                            )}
                                          >
                                            Continue
                                          </Link>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                            {activeTrainingPages > 1 ? (
                              <div className="flex shrink-0 items-center justify-between border-t border-[color:var(--line2)] px-5 py-2.5 sm:px-6">
                                <button
                                  type="button"
                                  disabled={safeActivePage <= 0}
                                  onClick={() => setActiveTrainingPage((p) => Math.max(0, p - 1))}
                                  className="text-sn-xs font-semibold text-[color:var(--blue)] disabled:cursor-not-allowed disabled:text-[color:var(--t3)]"
                                >
                                  Previous
                                </button>
                                <span className="text-sn-xs tabular-nums text-[color:var(--t2)]">
                                  {safeActivePage + 1} / {activeTrainingPages}
                                </span>
                                <button
                                  type="button"
                                  disabled={safeActivePage >= activeTrainingPages - 1}
                                  onClick={() =>
                                    setActiveTrainingPage((p) =>
                                      Math.min(activeTrainingPages - 1, p + 1),
                                    )
                                  }
                                  className="text-sn-xs font-semibold text-[color:var(--blue)] disabled:cursor-not-allowed disabled:text-[color:var(--t3)]"
                                >
                                  Next
                                </button>
                              </div>
                            ) : null}
                          </>
                        )}
                      </div>
                    </section>
                  ) : null}

                  <section
                    className={cn(COURSE_PROGRESS_SECONDARY_PANEL, 'p-0')}
                    aria-label="Recently completed"
                  >
                    <div className="shrink-0 border-b border-[color:var(--line2)] px-5 py-3.5 sm:px-6">
                      <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">
                        Recently completed
                      </h2>
                    </div>
                    <div className="flex min-h-0 flex-1 flex-col">
                      {completedCourses.length === 0 ? (
                        <p className="flex flex-1 items-center justify-center px-6 text-center text-sn-sm text-[color:var(--t2)]">
                          No completed courses yet.
                        </p>
                      ) : (
                        <>
                          <ul className="min-h-0 flex-1 divide-y divide-[color:var(--line2)] overflow-y-auto">
                            {pagedCompletedCourses.map((row) => {
                              const doneDate = row.completedAt ?? row.updatedAt;
                              const short = formatDueShort(doneDate);
                              const label = short ? `Completed ${short}` : 'Completed';
                              const pathStatus = resolveCoursePathStatus(row);
                              const learn = resolveRepHomeProgramCardLearnAction(row, pathStatus);
                              const href =
                                learn.moduleId && !learn.disabled
                                  ? hatchLearnModuleHref(learn.moduleId, {
                                      courseId: row.course.id,
                                      enrollmentId: row.enrollmentId,
                                    })
                                  : `/library/courses/${encodeURIComponent(row.course.id)}`;
                              return (
                                <li
                                  key={row.enrollmentId || row.course.id}
                                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-6"
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    <CheckCircle2
                                      className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                                      aria-hidden
                                    />
                                    <div className="min-w-0">
                                      <p className="truncate font-semibold text-[color:var(--t1)]">
                                        {row.course.title}
                                      </p>
                                      <p className="text-sn-xs text-[color:var(--t2)]">{label}</p>
                                    </div>
                                  </div>
                                  <Link
                                    href={href}
                                    className="inline-flex h-8 items-center rounded-lg border border-[color:var(--bb)] px-3.5 text-sn-xs font-semibold text-[color:var(--blue)] hover:bg-[color:var(--blue)]/10"
                                  >
                                    Review
                                  </Link>
                                </li>
                              );
                            })}
                          </ul>
                          <div className="flex shrink-0 items-center justify-between border-t border-[color:var(--line2)] px-5 py-2 sm:px-6">
                            {completedListPages > 1 ? (
                              <>
                                <button
                                  type="button"
                                  disabled={safeCompletedPage <= 0}
                                  onClick={() =>
                                    setCompletedListPage((p) => Math.max(0, p - 1))
                                  }
                                  className="text-sn-xs font-semibold text-[color:var(--blue)] disabled:cursor-not-allowed disabled:text-[color:var(--t3)]"
                                >
                                  Previous
                                </button>
                                <span className="text-sn-xs tabular-nums text-[color:var(--t2)]">
                                  {safeCompletedPage + 1} / {completedListPages}
                                </span>
                                <button
                                  type="button"
                                  disabled={safeCompletedPage >= completedListPages - 1}
                                  onClick={() =>
                                    setCompletedListPage((p) =>
                                      Math.min(completedListPages - 1, p + 1),
                                    )
                                  }
                                  className="text-sn-xs font-semibold text-[color:var(--blue)] disabled:cursor-not-allowed disabled:text-[color:var(--t3)]"
                                >
                                  Next
                                </button>
                              </>
                            ) : summary.completed > COMPLETED_LIST_PAGE_SIZE ? (
                              <button
                                type="button"
                                onClick={() => setStatusFilter('completed')}
                                className="ml-auto text-sn-xs font-semibold text-[color:var(--blue)] hover:underline"
                              >
                                View all {summary.completed} completed →
                              </button>
                            ) : (
                              <span className="text-sn-xs text-[color:var(--t3)]">&nbsp;</span>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </section>
                </div>

                <aside className="flex min-w-0 flex-col gap-6">
                  <section className={COURSE_PROGRESS_MAIN_PANEL} aria-label="Continue current course">
                    {!focusCourse || focusModules.length === 0 ? (
                      <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                        <BookOpen className="mb-2 size-8 text-[color:var(--t3)]" aria-hidden />
                        <p className="text-sn-sm text-[color:var(--t2)]">
                          Select an in-progress course from the table to see modules on this path.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="shrink-0 border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
                          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">
                            Course path
                          </h2>
                          <p className="mt-0.5 line-clamp-2 text-sn-xs text-[color:var(--t2)]">
                            {focusCourse.course.title}
                          </p>
                        </div>

                        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-5 py-4 sm:px-6">
                          <div className="flex shrink-0 items-end justify-between gap-4">
                            <div>
                              <p className="text-3xl font-semibold tabular-nums leading-none text-[color:var(--t1)]">
                                {focusModuleProgress.pct}%
                              </p>
                              <p className="mt-1 text-sn-xs text-[color:var(--t2)]">
                                {focusModuleProgress.done} of {focusModuleProgress.total} modules
                                complete
                              </p>
                            </div>
                            {focusDue ? (
                              <p className="text-right text-sn-xs tabular-nums text-[color:var(--t2)]">
                                Due {formatDueShort(focusDue)}
                              </p>
                            ) : null}
                          </div>
                          <div className="mt-3 h-1.5 w-full shrink-0 overflow-hidden rounded-full bg-[color:var(--s4)]">
                            <div
                              className={cn(
                                'h-full rounded-full transition-[width] duration-300',
                                focusModuleProgress.pct < 40
                                  ? 'bg-[color:var(--r)]'
                                  : focusModuleProgress.pct < 80
                                    ? 'bg-[color:var(--a)]'
                                    : 'bg-[color:var(--g)]',
                              )}
                              style={{ width: `${Math.min(100, focusModuleProgress.pct)}%` }}
                            />
                          </div>

                          <p className="mt-5 shrink-0 text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                            Modules
                          </p>
                          <ol className="relative mt-3 min-h-0 flex-1 space-y-0 overflow-y-auto pr-1">
                            {visibleSteps.items.map((mod, index) => {
                              const done = (mod.progress_status ?? '').toLowerCase() === 'completed';
                              const active = resumeMod?.id === mod.id && !done;
                              const stepNum =
                                focusModules.findIndex((m) => m.id === mod.id) + 1;
                              const isLastVisible =
                                index === visibleSteps.items.length - 1 &&
                                visibleSteps.hiddenAfter === 0;
                              const moduleHref = hatchLearnModuleHref(mod.id, {
                                courseId: focusCourse.course.id,
                                enrollmentId: focusCourse.enrollmentId,
                              });
                              return (
                                <li key={mod.id} className="relative flex gap-3 pb-4 last:pb-0">
                                  {!isLastVisible ? (
                                    <span
                                      className="absolute left-[11px] top-6 bottom-0 w-px bg-[color:var(--line2)]"
                                      aria-hidden
                                    />
                                  ) : null}
                                  <span className="relative z-10 mt-0.5 shrink-0">
                                    {done ? (
                                      <span
                                        className="flex size-6 items-center justify-center rounded-full bg-[color:var(--g)] text-white"
                                        aria-label="Completed"
                                      >
                                        <Check className="size-3.5" strokeWidth={3} aria-hidden />
                                      </span>
                                    ) : active ? (
                                      <span className="flex size-6 items-center justify-center rounded-full border-2 border-[color:var(--blue)] bg-[color:var(--s1)]">
                                        <span className="size-2 rounded-full bg-[color:var(--blue)]" />
                                      </span>
                                    ) : (
                                      <span className="flex size-6 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)]">
                                        <Circle
                                          className="size-3 text-[color:var(--t3)]"
                                          strokeWidth={1.5}
                                          aria-hidden
                                        />
                                      </span>
                                    )}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-[10px] font-medium uppercase tracking-[0.04em] tabular-nums text-[color:var(--t3)]">
                                      Module {String(stepNum).padStart(2, '0')}
                                    </p>
                                    {active ? (
                                      <Link
                                        href={moduleHref}
                                        className="group mt-0.5 block rounded-lg py-0.5 pr-1 transition-colors hover:bg-[color:var(--s3)]/40"
                                      >
                                        <span className="line-clamp-2 text-sn-sm font-semibold leading-snug text-[color:var(--t1)] group-hover:text-[color:var(--blue)]">
                                          {mod.title}
                                        </span>
                                        {resumeBlockPct > 0 ? (
                                          <div className="mt-2 h-1 w-full max-w-[10rem] overflow-hidden rounded-full bg-[color:var(--s4)]">
                                            <div
                                              className="h-full rounded-full bg-[color:var(--blue)]"
                                              style={{
                                                width: `${Math.min(100, resumeBlockPct)}%`,
                                              }}
                                            />
                                          </div>
                                        ) : null}
                                      </Link>
                                    ) : (
                                      <p
                                        className={cn(
                                          'mt-0.5 line-clamp-2 text-sn-sm leading-snug',
                                          done ? 'text-[color:var(--t2)]' : 'text-[color:var(--t2)]',
                                        )}
                                      >
                                        {mod.title}
                                      </p>
                                    )}
                                  </div>
                                  {active ? (
                                    <Link
                                      href={moduleHref}
                                      className="mt-4 inline-flex h-8 shrink-0 items-center self-start rounded-lg bg-[color:var(--blue)] px-3 text-sn-xs font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
                                    >
                                      Resume
                                    </Link>
                                  ) : null}
                                </li>
                              );
                            })}
                            {visibleSteps.hiddenAfter > 0 ? (
                              <li className="flex gap-3 pt-1 text-sn-xs text-[color:var(--t3)]">
                                <Layers className="ml-0.5 size-5 shrink-0" aria-hidden />
                                <span>
                                  {visibleSteps.hiddenAfter} more module
                                  {visibleSteps.hiddenAfter === 1 ? '' : 's'} after this
                                </span>
                              </li>
                            ) : null}
                          </ol>
                        </div>

                        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[color:var(--line2)] px-5 py-2.5 sm:px-6">
                          <span className="text-sn-xs text-[color:var(--t2)]">
                            {resumeMod
                              ? `Next: ${resumeMod.title.length > 36 ? `${resumeMod.title.slice(0, 36)}…` : resumeMod.title}`
                              : 'All modules complete'}
                          </span>
                          <Link
                            href={continueHref}
                            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3.5 text-sn-xs font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
                          >
                            <Play className="size-3" aria-hidden />
                            Continue
                          </Link>
                        </div>
                      </>
                    )}
                  </section>

                  <section
                    className={cn(
                      COURSE_PROGRESS_SECONDARY_PANEL,
                      'justify-between border-[color:color-mix(in_oklab,var(--blue)_18%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_6%,transparent)] p-5 sm:p-6',
                    )}
                    aria-label="My Progress"
                  >
                    <div className="min-w-0 space-y-2">
                      <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">My Progress</h2>
                      <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
                        Course completion tracks finished steps. Your practice scores show how your
                        skills are developing.
                      </p>
                    </div>
                    <Link
                      href="/hatch/learn/analytics/progress"
                      className="inline-flex items-center gap-1 text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
                    >
                      View My Progress
                      <ChevronRight className="size-3.5" aria-hidden />
                    </Link>
                  </section>
                </aside>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
