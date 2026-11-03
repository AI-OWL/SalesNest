'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CalendarDays, Check, ChevronRight, GraduationCap, Mic, ShieldCheck, Target } from 'lucide-react';
import { AnalyticsKpiDrawer } from '@/components/analytics/adminPage/AnalyticsKpiDrawer';
import { ForecastOutlookChart } from '@/components/analytics/ForecastOutlookChart';
import { A_CARD_TITLE, A_FOCUS, A_META } from '@/components/analytics/analyticsUi';
import { ChartCard } from '@/components/analytics/ui/ChartCard';
import { projectSeries } from '@/lib/analytics/forecastSeries';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { WorkspaceKpiMetricStrip } from '@/components/analytics/ui/workspaceMetricStrip';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { REP_HOME_PROGRAMS_PATH } from '@/features/home/repHomeProgramsConstants';
import type { ModuleSummary } from '@/features/hatch-learning/api';
import { isModuleUnlocked } from '@/features/hatch-learning/sequentialAccess';
import { humanizeDisplayText } from '@/lib/copy/humanize';
import { hatchLearnModuleHref } from '@/lib/hatch/hatchLearnModuleHref';
import { cn } from '@/lib/utils';
import { RepAnalyticsCardHeader, scoreTextTone } from './RepAnalyticsCards';
import { REP_ANALYTICS_CARD_PAD, REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_PRIMARY_BTN_CLASS } from './repAnalyticsUi';
import type { RepCourseEnrollmentOption } from './useRepCourseEnrollmentPicker';
import { RepCourseInsightPanels, type CourseInsights } from './RepCourseInsightPanels';

export function RepCourseEnrollmentSelect({
  courses,
  value,
  onChange,
}: {
  courses: RepCourseEnrollmentOption[];
  value: string | null;
  onChange: (enrollmentId: string) => void;
}) {
  if (courses.length < 2) return null;
  return (
    <Select value={value ?? undefined} onValueChange={onChange}>
      <SelectTrigger
        aria-label="Select course"
        className={cn(
          A_FOCUS,
          'h-10 w-full min-w-[11rem] rounded-[12px] border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 text-sn-sm font-semibold text-[color:var(--t1)] sm:w-[16rem]',
        )}
      >
        <SelectValue placeholder="Select course" />
      </SelectTrigger>
      <SelectContent align="end">
        {courses.map((course) => (
          <SelectItem key={course.enrollmentId} value={course.enrollmentId}>
            {course.title}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export type ModuleScoreItem = {
  id?: string;
  label: string;
  score: number | null;
  status?: 'completed' | 'in_progress' | 'not_started';
  quiz_done?: boolean;
  breakdown: {
    quiz_score: number | null;
    activity_score: number | null;
    voice_score: number | null;
  };
};

export type CourseAnalyticsSummary = {
  enrollment_id: string | null;
  course_id: string | null;
  course_title: string | null;
  completed_modules: number;
  total_modules: number;
  progress_percent: number;
};

export type ConsistencyHeatmapData = {
  dates: string[];
  counts: number[];
};

const READY_MARK = 70;
const ROWS_PER_PAGE = 8;
const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
const HEAD =
  'sticky top-0 z-10 bg-[color:var(--s1)] text-sn-xs font-semibold uppercase tracking-[0.06em] !text-[color:var(--t2)] dark:bg-[color:var(--s3)]';

function average(values: Array<number | null>): number | null {
  const valid = values.filter((value): value is number => typeof value === 'number');
  if (!valid.length) return null;
  return Math.round(valid.reduce((sum, value) => sum + value, 0) / valid.length);
}

function scored(value: number | null | undefined): number | null {
  return typeof value === 'number' ? value : null;
}

function moduleReadinessScore(quiz: number | null, voice: number | null): number | null {
  if (quiz != null && voice != null) return Math.round((quiz + voice) / 2);
  return quiz ?? voice ?? null;
}

function isoDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function weekStrip(data: ConsistencyHeatmapData | null | undefined) {
  const counts = new Map((data?.dates ?? []).map((date, index) => [date, data?.counts[index] ?? 0]));
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  return Array.from({ length: 7 }, (_, offset) => {
    const day = new Date(today);
    day.setDate(today.getDate() - (6 - offset));
    const date = isoDay(day);
    return {
      date,
      label: WEEKDAY[day.getDay()],
      count: counts.get(date) ?? 0,
      isToday: offset === 6,
    };
  });
}

function ScoreCell({ score, doneLabel }: { score: number | null; doneLabel?: boolean }) {
  if (score == null) {
    return (
      <td>
        <span className="font-semibold tabular-nums text-[color:var(--t3)]">{doneLabel ? 'Done' : 'None'}</span>
        <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">{doneLabel ? 'Finished, no saved score' : 'No score yet'}</p>
      </td>
    );
  }
  const ready = score >= READY_MARK;
  return (
    <td>
      <span className={cn('font-bold tabular-nums', scoreTextTone(score))}>{Math.round(score)}</span>
      <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">{ready ? 'Ready' : 'Below 70'}</p>
    </td>
  );
}

function CoursePanelSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn(REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_CARD_PAD, className)} aria-hidden>
      <Skeleton className="h-3 w-28" />
      <Skeleton className="mt-3 h-5 w-48" />
      <Skeleton className="mt-6 h-[140px] w-full rounded-[12px]" />
    </div>
  );
}

function CourseAnalyticsSkeleton() {
  return (
    <div className="space-y-5 sm:space-y-6" aria-busy="true" aria-label="Loading course analytics">
      <WorkspaceKpiMetricStrip
        variant="card"
        metrics={[
          { title: 'Certified modules', value: '—', icon: ShieldCheck, iconShell: WORKSPACE_KPI_ICON_SHELL.emerald, loading: true },
          { title: 'Knowledge average', value: '—', icon: GraduationCap, iconShell: WORKSPACE_KPI_ICON_SHELL.blue, loading: true },
          { title: 'Best voice check', value: '—', icon: Mic, iconShell: WORKSPACE_KPI_ICON_SHELL.violet, loading: true },
          { title: 'Lessons this week', value: '—', icon: CalendarDays, iconShell: WORKSPACE_KPI_ICON_SHELL.sky, loading: true },
        ]}
      />
      <CoursePanelSkeleton />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CoursePanelSkeleton />
        <CoursePanelSkeleton />
      </div>
    </div>
  );
}

function nextStep(row: {
  locked: boolean;
  quiz: number | null;
  voice: number | null;
  quizDone?: boolean;
  status?: string;
}): { hrefLabel: string; gap: string | null } {
  if (row.locked) return { hrefLabel: 'Unlocks after the previous module', gap: null };
  if (row.voice != null && row.voice < READY_MARK) {
    return {
      hrefLabel: 'Retry the voice check',
      gap: `${READY_MARK - Math.round(row.voice)} points to reach ${READY_MARK}`,
    };
  }
  if (row.quiz != null && row.quiz < READY_MARK) {
    return {
      hrefLabel: 'Retry the quiz',
      gap: `${READY_MARK - Math.round(row.quiz)} points to reach ${READY_MARK}`,
    };
  }
  if (row.voice == null && row.status !== 'completed') {
    return { hrefLabel: 'Continue the module', gap: null };
  }
  if (row.voice == null) return { hrefLabel: 'Start the voice check', gap: null };
  if (row.quiz == null && !row.quizDone) return { hrefLabel: 'Take the quiz', gap: null };
  if (row.status !== 'completed') return { hrefLabel: 'Finish remaining lessons', gap: null };
  return { hrefLabel: 'Review this module', gap: null };
}

export function RepCourseAnalytics({
  modules,
  summary,
  heatmap,
  progressModules,
  insights,
  loading,
  error,
  onRetry,
  hasEnrollments,
}: {
  modules: ModuleScoreItem[] | null | undefined;
  summary: CourseAnalyticsSummary | null;
  heatmap?: ConsistencyHeatmapData | null;
  progressModules?: ModuleSummary[] | null;
  insights?: CourseInsights | null;
  loading: boolean;
  error?: boolean;
  onRetry?: () => void;
  hasEnrollments?: boolean;
}) {
  const [page, setPage] = useState(1);
  const [openKpi, setOpenKpi] = useState<'certified' | 'knowledge' | 'voice' | 'week' | null>(null);
  const router = useRouter();
  const rows = useMemo(() => modules ?? [], [modules]);
  const progressById = useMemo(() => {
    const map = new Map<string, ModuleSummary>();
    for (const item of progressModules ?? []) map.set(item.id, item);
    return map;
  }, [progressModules]);
  const orderedProgress = useMemo(
    () => [...(progressModules ?? [])].sort((a, b) => a.order_index - b.order_index),
    [progressModules],
  );

  const tableRows = useMemo(() => {
    return rows.map((row, index) => {
      const progress =
        (row.id ? progressById.get(row.id) : undefined) ??
        orderedProgress.find((item) => item.title === row.label);
      const blocksDone = progress?.blocks_completed ?? 0;
      const blocksTotal = progress?.blocks_total ?? 0;
      const pctRead = blocksTotal > 0 ? Math.round((blocksDone / blocksTotal) * 100) : row.status === 'completed' ? 100 : 0;
      const status = row.status ?? (progress?.progress_status as ModuleScoreItem['status']) ?? 'not_started';
      const summaryForLock: ModuleSummary = progress ?? {
        id: row.id ?? row.label,
        title: row.label,
        description: null,
        order_index: index,
        is_required: true,
        has_milestone_call: false,
        has_assessment_quiz: false,
        status: 'published',
        progress_status: status,
        blocks_completed: blocksDone,
        blocks_total: blocksTotal,
      };
      const locked = orderedProgress.length
        ? !isModuleUnlocked(summaryForLock, orderedProgress)
        : status === 'not_started' && index > 0 && rows[index - 1]?.status !== 'completed';
      const quiz = scored(row.breakdown.quiz_score);
      const voice = scored(row.breakdown.voice_score);
      const quizDone = Boolean(row.quiz_done) || quiz != null;
      return { row, progress, blocksDone, blocksTotal, pctRead, status, locked, quiz, voice, quizDone };
    });
  }, [orderedProgress, progressById, rows]);

  const total = summary?.total_modules ?? tableRows.length;
  const next = tableRows.find((row) => !row.locked && row.status !== 'completed') ?? tableRows.find((row) => row.status === 'in_progress');

  const week = useMemo(() => weekStrip(heatmap), [heatmap]);
  const lessonsThisWeek = week.reduce((sum, day) => sum + day.count, 0);
  const quizAverage = average(tableRows.map((row) => row.quiz));
  const voiceScores = tableRows.map((row) => row.voice).filter((value): value is number => value != null);
  const bestVoice = voiceScores.length ? Math.max(...voiceScores) : null;
  const readyCount = tableRows.filter((row) => row.quiz != null && row.voice != null && row.quiz >= READY_MARK && row.voice >= READY_MARK).length;
  const readinessOutlook = useMemo(() => {
    const scoredModules = tableRows
      .map((item, index) => {
        const value = moduleReadinessScore(item.quiz, item.voice);
        if (value == null) return null;
        const title = humanizeDisplayText(item.row.label).trim();
        return { label: title || `Module ${index + 1}`, value };
      })
      .filter((row): row is { label: string; value: number } => row != null);
    if (scoredModules.length < 2) return { points: [], empty: true as const };
    return {
      empty: false as const,
      points: projectSeries(
        scoredModules.map((row) => row.value),
        {
          horizon: 3,
          clamp: [0, 100],
          labels: scoredModules.map((row) => row.label),
        },
      ),
    };
  }, [tableRows]);

  const closestToReady = useMemo(() => {
    return tableRows
      .filter((item) => {
        if (item.locked) return false;
        const certified =
          item.quiz != null &&
          item.voice != null &&
          item.quiz >= READY_MARK &&
          item.voice >= READY_MARK;
        if (certified) return false;
        return item.quiz != null || item.voice != null || item.quizDone;
      })
      .map((item) => {
        const weaker =
          item.quiz != null && item.voice != null
            ? Math.min(item.quiz, item.voice)
            : (item.quiz ?? item.voice ?? 0);
        return { item, weaker, gap: Math.max(0, READY_MARK - weaker) };
      })
      .sort((a, b) => a.gap - b.gap || b.weaker - a.weaker)
      .slice(0, 4);
  }, [tableRows]);
  const moduleHref = (id?: string) =>
    id
      ? hatchLearnModuleHref(id, { courseId: summary?.course_id, enrollmentId: summary?.enrollment_id })
      : REP_HOME_PROGRAMS_PATH;

  if (loading) return <CourseAnalyticsSkeleton />;

  if (error) {
    return (
      <section className={cn(REP_ANALYTICS_CARD_SURFACE, 'px-5 py-6 sm:p-7')}>
        <h2 className={A_CARD_TITLE}>Could not load course analytics</h2>
        <p className={cn('mt-2 max-w-md', A_META)}>Try again in a moment.</p>
        {onRetry ? (
          <button type="button" onClick={onRetry} className={cn(REP_ANALYTICS_PRIMARY_BTN_CLASS, 'mt-5')}>
            Retry
          </button>
        ) : null}
      </section>
    );
  }

  if (!hasEnrollments && !summary?.enrollment_id && rows.length === 0) {
    return (
      <section className={cn(REP_ANALYTICS_CARD_SURFACE, 'px-5 py-6 sm:p-7')}>
        <p className="text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">Courses</p>
        <h2 className={cn('mt-1.5', A_CARD_TITLE)}>No course assigned yet</h2>
        <p className={cn('mt-2 max-w-md', A_META)}>
          Once you are in a Hatch program, this page shows your path, quiz and voice readiness, and what to open next.
        </p>
        <Link href={REP_HOME_PROGRAMS_PATH} className={cn(REP_ANALYTICS_PRIMARY_BTN_CLASS, 'mt-5')}>
          Open programs
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </section>
    );
  }

  const totalPages = Math.max(1, Math.ceil(tableRows.length / ROWS_PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const visibleRows = tableRows.slice((currentPage - 1) * ROWS_PER_PAGE, currentPage * ROWS_PER_PAGE);

  return (
    <div className="space-y-5 sm:space-y-6">
      <WorkspaceKpiMetricStrip
        variant="card"
        metrics={[
          {
            title: 'Certified modules',
            value: `${readyCount} of ${total}`,
            info: 'Modules with both quiz and voice check at 70 or above.',
            progress: total ? Math.round((readyCount / total) * 100) : 0,
            icon: ShieldCheck,
            iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
            active: openKpi === 'certified',
            onClick: () => setOpenKpi((id) => (id === 'certified' ? null : 'certified')),
          },
          {
            title: 'Knowledge average',
            value: quizAverage != null ? String(quizAverage) : '—',
            info: 'Average quiz score on modules that have a knowledge check.',
            progress: quizAverage ?? undefined,
            icon: GraduationCap,
            iconShell: WORKSPACE_KPI_ICON_SHELL.blue,
            active: openKpi === 'knowledge',
            onClick: () => setOpenKpi((id) => (id === 'knowledge' ? null : 'knowledge')),
          },
          {
            title: 'Best voice check',
            value: bestVoice != null ? String(bestVoice) : '—',
            caption:
              bestVoice != null && bestVoice < READY_MARK
                ? `${READY_MARK - bestVoice} points short of ${READY_MARK}`
                : undefined,
            info: 'Highest module voice certification score.',
            progress: bestVoice ?? undefined,
            icon: Mic,
            iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
            active: openKpi === 'voice',
            onClick: () => setOpenKpi((id) => (id === 'voice' ? null : 'voice')),
          },
          {
            title: 'Lessons this week',
            value: String(lessonsThisWeek),
            info: 'Hatch lessons opened in the last seven days.',
            icon: CalendarDays,
            iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
            active: openKpi === 'week',
            onClick: () => setOpenKpi((id) => (id === 'week' ? null : 'week')),
          },
        ]}
      />
      <AnalyticsKpiDrawer
        open={openKpi != null}
        onClose={() => setOpenKpi(null)}
        title={
          openKpi === 'certified'
            ? 'Certified modules'
            : openKpi === 'knowledge'
              ? 'Knowledge average'
              : openKpi === 'voice'
                ? 'Best voice check'
                : 'Lessons this week'
        }
        value={
          openKpi === 'certified'
            ? `${readyCount} of ${total}`
            : openKpi === 'knowledge'
              ? quizAverage != null
                ? String(quizAverage)
                : '—'
              : openKpi === 'voice'
                ? bestVoice != null
                  ? String(bestVoice)
                  : '—'
                : String(lessonsThisWeek)
        }
        why={
          openKpi === 'certified'
            ? 'Certified when both quiz and voice are 70 or above.'
            : openKpi === 'knowledge'
              ? 'Average quiz score on modules that have a knowledge check.'
              : openKpi === 'voice'
                ? 'Highest module voice certification score.'
                : 'Hatch lessons opened in the last seven days.'
        }
        parts={
          openKpi === 'week'
            ? week.map((day) => ({
                label: day.isToday ? `${day.label} · today` : day.label,
                value: String(day.count),
              }))
            : openKpi === 'voice'
              ? tableRows
                  .filter((row) => row.voice != null)
                  .sort((a, b) => (b.voice ?? 0) - (a.voice ?? 0))
                  .map((row) => ({
                    label: humanizeDisplayText(row.row.label),
                    value: String(Math.round(row.voice ?? 0)),
                    onSelect: row.row.id ? () => router.push(moduleHref(row.row.id)) : undefined,
                  }))
              : openKpi === 'knowledge'
                ? tableRows
                    .filter((row) => row.quiz != null)
                    .sort((a, b) => (b.quiz ?? 0) - (a.quiz ?? 0))
                    .map((row) => ({
                      label: humanizeDisplayText(row.row.label),
                      value: String(Math.round(row.quiz ?? 0)),
                      onSelect: row.row.id ? () => router.push(moduleHref(row.row.id)) : undefined,
                    }))
                : tableRows
                    .filter(
                      (row) =>
                        row.quiz != null &&
                        row.voice != null &&
                        row.quiz >= READY_MARK &&
                        row.voice >= READY_MARK,
                    )
                    .map((row) => ({
                      label: humanizeDisplayText(row.row.label),
                      value: `Quiz ${Math.round(row.quiz ?? 0)} · Voice ${Math.round(row.voice ?? 0)}`,
                      onSelect: row.row.id ? () => router.push(moduleHref(row.row.id)) : undefined,
                    }))
        }
        factsTitle={openKpi === 'week' ? 'This week' : 'Modules'}
        ramp={
          next && openKpi === 'certified'
            ? `${nextStep(next).hrefLabel} on ${humanizeDisplayText(next.row.label)}.`
            : closestToReady[0] && openKpi === 'certified'
              ? `Closest: ${humanizeDisplayText(closestToReady[0].item.row.label)}.`
              : ''
        }
      />

      <ChartCard
        title="Readiness"
        info="Solid line is your quiz and voice average on each scored module. Dashed line continues that pace for the next three modules."
      >
        {readinessOutlook.empty ? (
          <p className={cn('py-8 text-center', A_META)}>
            Complete a quiz and voice check on two modules to see your readiness trend.
          </p>
        ) : (
          <ForecastOutlookChart
            points={readinessOutlook.points}
            height={240}
            accent="var(--blue)"
            forecast="color-mix(in oklab, var(--blue) 55%, white)"
          />
        )}
      </ChartCard>

      <section aria-label="Module readiness" className={REP_ANALYTICS_CARD_SURFACE}>
        <div className="px-5 pt-5 sm:px-6">
          <RepAnalyticsCardHeader
            icon={BookOpen}
            iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
            title="Module readiness"
            info="A module is certified when both quiz and voice are 70 or above. Select a row to open the module."
          />
        </div>
        <div className="overflow-x-auto">
          <table className="sn-table-05 w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[color:var(--line2)]">
                {['Module', 'Lessons', 'Quiz', 'Voice', 'Next step', ''].map((label) => (
                  <th key={label || 'open'} className={HEAD}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((item) => {
                const step = nextStep(item);
                const href = moduleHref(item.row.id);
                const lessonLine =
                  item.locked
                    ? 'Locked'
                    : item.status === 'completed'
                      ? 'Done'
                      : item.blocksTotal > 0
                        ? `${item.pctRead}% read`
                        : item.status === 'in_progress'
                          ? 'In progress'
                          : 'To go';
                return (
                  <tr
                    key={item.row.id ?? item.row.label}
                    tabIndex={item.locked ? undefined : 0}
                    onClick={() => {
                      if (!item.locked) router.push(href);
                    }}
                    onKeyDown={(event) => {
                      if (item.locked) return;
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        router.push(href);
                      }
                    }}
                    className={cn(
                      item.locked ? 'opacity-55' : 'cursor-pointer hover:bg-[color:var(--s3)]/50',
                    )}
                  >
                    <td>
                      <p className="truncate font-semibold text-[color:var(--t1)]">{humanizeDisplayText(item.row.label)}</p>
                      <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">{lessonLine}</p>
                    </td>
                    <td className="tabular-nums text-[color:var(--t2)]">
                      {item.blocksTotal > 0 ? `${item.blocksDone} / ${item.blocksTotal}` : 'None'}
                    </td>
                    <ScoreCell score={item.quiz} doneLabel={item.quizDone && item.quiz == null} />
                    <ScoreCell score={item.voice} />
                    <td>
                      <p className="font-medium text-[color:var(--t1)]">{step.hrefLabel}</p>
                      {step.gap ? <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">{step.gap}</p> : null}
                    </td>
                    <td>
                      <ChevronRight className="size-4 text-[color:var(--t3)]" aria-hidden />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {tableRows.length > 0 ? (
          <DataTablePagination
            className="border-t border-[color:var(--line2)] px-5 py-3 sm:px-6"
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={tableRows.length}
            itemsPerPage={ROWS_PER_PAGE}
            onPageChange={setPage}
          />
        ) : null}
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <article className={cn(REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_CARD_PAD)}>
          <RepAnalyticsCardHeader
            icon={CalendarDays}
            iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
            title="What to do next"
            info="This week’s lessons and the next module to open."
          />
          <p className={cn('mb-4', A_META)}>
            {lessonsThisWeek} lesson{lessonsThisWeek === 1 ? '' : 's'} this week
          </p>
          <ol className="grid grid-cols-7 gap-2">
            {week.map((day) => (
              <li key={day.date} className="min-w-0">
                <div className={cn('flex flex-col items-center gap-2 rounded-xl py-3', day.isToday && 'ring-1 ring-[color:var(--line2)]')}>
                  <span className="text-[10px] font-medium uppercase tracking-wide text-[color:var(--t3)]">{day.label}</span>
                  <span
                    className={cn(
                      'grid size-9 place-items-center rounded-full text-sn-xs font-semibold tabular-nums',
                      day.count > 0 ? 'bg-[color:var(--blue)] text-white' : 'bg-[color:var(--s4)] text-[color:var(--t3)]',
                    )}
                    aria-label={`${day.date}: ${day.count > 0 ? `${day.count} lessons` : 'no lesson'}`}
                  >
                    {day.count > 0 ? <Check className="size-4" strokeWidth={2.5} aria-hidden /> : '·'}
                  </span>
                </div>
              </li>
            ))}
          </ol>
          {next ? (
            <div className="mt-5 flex items-center justify-between gap-3 border-t border-[color:var(--line2)] pt-4">
              <div className="min-w-0">
                <p className="text-sn-xs text-[color:var(--t3)]">Next lesson</p>
                <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">{next.row.label}</p>
              </div>
              <Link href={moduleHref(next.row.id)} className={REP_ANALYTICS_PRIMARY_BTN_CLASS}>
                Start
              </Link>
            </div>
          ) : null}
        </article>

        <article className={cn(REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_CARD_PAD)}>
          <RepAnalyticsCardHeader
            icon={Target}
            iconShell={WORKSPACE_KPI_ICON_SHELL.amber}
            title="Closest to ready"
            info="Uncertified modules with a quiz or voice score, ranked by how close the weaker score is to 70."
          />
          {closestToReady.length ? (
            <ul>
              {closestToReady.map(({ item, gap }) => (
                <li
                  key={item.row.id ?? item.row.label}
                  className="flex items-start justify-between gap-3 border-t border-[color:var(--line2)] py-3 first:border-t-0 first:pt-1"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sn-sm font-medium text-[color:var(--t1)]">{item.row.label}</p>
                    <p className={cn('mt-0.5', A_META)}>
                      Quiz {item.quiz == null ? (item.quizDone ? 'Done' : 'None') : Math.round(item.quiz)}
                      {' · '}
                      Voice {item.voice == null ? 'None' : Math.round(item.voice)}
                      {gap > 0 ? ` · ${gap} points to 70` : ' · at 70'}
                    </p>
                  </div>
                  <Link
                    href={moduleHref(item.row.id)}
                    className="shrink-0 text-sn-xs font-semibold text-[color:var(--blue)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]"
                  >
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className={cn('py-6 text-center', A_META)}>Finish a quiz or voice check to rank a module.</p>
          )}
        </article>
      </section>

      <RepCourseInsightPanels
        insights={insights}
        courseId={summary?.course_id}
        enrollmentId={summary?.enrollment_id}
      />
    </div>
  );
}
