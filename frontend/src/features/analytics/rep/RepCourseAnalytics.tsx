'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, Award, CheckCircle2, GraduationCap, Play, Target } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { REP_HOME_PROGRAMS_PATH } from '@/features/home/repHomeProgramsConstants';
import { cn } from '@/lib/utils';
import {
  RepAnalyticsCardHeader,
  RepAnalyticsEmptyState,
  RepScoreBar,
  scoreTextTone,
} from './RepAnalyticsCards';
import { REP_ANALYTICS_CARD_PAD, REP_ANALYTICS_CARD_SURFACE } from './repAnalyticsUi';

export type ModuleScoreItem = {
  label: string;
  score: number | null;
  status?: 'completed' | 'in_progress' | 'not_started';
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

function average(values: Array<number | null>): number | null {
  const valid = values.filter((value): value is number => value != null);
  return valid.length ? Math.round(valid.reduce((sum, value) => sum + value, 0) / valid.length) : null;
}

function CourseProgressHero({
  modules,
  summary,
}: {
  modules: ModuleScoreItem[];
  summary: CourseAnalyticsSummary | null;
}) {
  const completed = summary?.completed_modules ?? modules.filter((module) => module.status === 'completed').length;
  const total = summary?.total_modules ?? modules.length;
  const completion = Math.round(summary?.progress_percent ?? (total ? (completed / total) * 100 : 0));
  const nextModule =
    modules.find((module) => module.status === 'in_progress') ??
    modules.find((module) => module.status === 'not_started');

  return (
    <section
      aria-label="Course progress"
      className={cn(REP_ANALYTICS_CARD_SURFACE, 'px-5 py-5 sm:px-6 sm:py-6')}
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-center">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
            <CheckCircle2 className="size-4" aria-hidden />
            Course progress
          </div>
          <div className="mt-3 flex items-end gap-3">
            <span className="text-4xl font-bold tracking-tight text-[color:var(--t1)]">{completion}%</span>
            <span className="pb-1 text-sn-sm text-[color:var(--t2)]">
              {completed} of {total} modules complete
            </span>
          </div>
          <div className="mt-4 h-2.5 max-w-2xl overflow-hidden rounded-full bg-[color:var(--s4)]">
            <div
              className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-500"
              style={{ width: `${completion}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/75 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
            {nextModule ? 'Continue learning' : 'Course complete'}
          </p>
          <p className="mt-1 line-clamp-2 text-sn-sm font-semibold leading-5 text-[color:var(--t1)]">
            {nextModule?.label ?? 'Review your completed modules'}
          </p>
          <Link
            href={REP_HOME_PROGRAMS_PATH}
            className="mt-3 inline-flex items-center gap-1.5 text-sn-xs font-semibold text-[color:var(--t1)] hover:underline"
          >
            {nextModule ? 'Open next module' : 'Review course'}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}

type CourseKpiId = 'completion' | 'progress' | 'knowledge' | 'voice';

function statusDetail(status: ModuleScoreItem['status']): string {
  if (status === 'completed') return 'Completed';
  if (status === 'in_progress') return 'In progress';
  return 'Not started';
}

function moduleRows(modules: ModuleScoreItem[], id: CourseKpiId) {
  if (id === 'completion' || id === 'progress') {
    const source = id === 'progress' ? modules.filter((module) => module.status === 'in_progress') : modules;
    return source.map((module) => ({
      label: module.label,
      detail: statusDetail(module.status),
      status: module.status ?? 'not_started',
      score: Object.values(module.breakdown).some((value) => value != null) ? module.score : null,
    }));
  }
  if (id === 'knowledge') {
    return modules
      .filter((module) => module.breakdown.quiz_score != null)
      .map((module) => ({
        label: module.label,
        detail: 'Knowledge check',
        status: module.status ?? 'not_started',
        score: module.breakdown.quiz_score,
      }));
  }
  return modules
    .filter((module) => module.breakdown.voice_score != null)
    .map((module) => ({
      label: module.label,
      detail: 'Voice assessment',
      status: module.status ?? 'not_started',
      score: module.breakdown.voice_score,
    }));
}

function statusPill(status: ModuleScoreItem['status']): string {
  if (status === 'completed') return 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300';
  if (status === 'in_progress') return 'bg-amber-500/15 text-amber-800 dark:text-amber-300';
  return 'bg-[color:var(--s3)] text-[color:var(--t2)]';
}

function CourseKpiPanel({
  id,
  modules,
  summaryData,
  onClose,
}: {
  id: CourseKpiId | null;
  modules: ModuleScoreItem[];
  summaryData: CourseAnalyticsSummary | null;
  onClose: () => void;
}) {
  const rows = id ? moduleRows(modules, id) : [];
  const completed = summaryData?.completed_modules ?? modules.filter((module) => module.status === 'completed').length;
  const total = summaryData?.total_modules ?? modules.length;
  const completion = Math.round(summaryData?.progress_percent ?? (total ? (completed / total) * 100 : 0));
  const copy = {
    completion: {
      title: 'Course progress',
      description: 'Lesson-weighted progress across your assigned modules.',
    },
    progress: {
      title: 'In progress',
      description: 'Modules you have started and not finished.',
    },
    knowledge: {
      title: 'Knowledge average',
      description: 'Quiz and knowledge-check scores that make up the average.',
    },
    voice: {
      title: 'Voice average',
      description: 'Module voice assessments that make up the average.',
    },
  }[id ?? 'completion'];
  const numeric = rows.map((row) => row.score).filter((score): score is number => score != null);
  const summary = id === 'completion'
    ? `${completion}%`
    : id === 'progress'
      ? String(rows.length)
      : average(numeric) != null
        ? `${average(numeric)}/100`
        : '—';

  const summaryCaption = id === 'completion'
    ? `${completed} of ${total} complete`
    : id === 'progress'
      ? rows.length === 1 ? 'module started' : 'modules started'
      : numeric.length
        ? `across ${numeric.length} score${numeric.length === 1 ? '' : 's'}`
        : 'No scores yet';

  return (
    <Dialog open={id != null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent placement="right" className="bg-[color:var(--s1)]">
        <div className="flex h-full min-h-0 flex-col">
          <div className="shrink-0 border-b border-[color:var(--line2)] px-6 pb-5 pt-6 pr-14">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Course metric</p>
            <DialogHeader className="mt-2 gap-1.5">
              <DialogTitle className="text-left text-xl font-semibold leading-6 text-[color:var(--t1)]">{copy.title}</DialogTitle>
              <DialogDescription className="text-left text-sn-sm leading-5 text-[color:var(--t2)]">{copy.description}</DialogDescription>
            </DialogHeader>
            <div className="mt-5 rounded-xl bg-[color:var(--s2)] px-4 py-3.5">
              <div className="flex items-end justify-between gap-3">
                <p className="text-3xl font-bold tabular-nums leading-none text-[color:var(--t1)]">{summary}</p>
                <p className="pb-0.5 text-right text-sn-xs text-[color:var(--t3)]">{summaryCaption}</p>
              </div>
              {id === 'completion' ? (
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-[color:var(--s4)]">
                  <div
                    className="h-full rounded-full bg-[color:var(--blue)]"
                    style={{ width: `${completion}%` }}
                  />
                </div>
              ) : null}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
              {rows.length ? `${rows.length} module${rows.length === 1 ? '' : 's'}` : 'Modules'}
            </p>
            {rows.length ? (
              <ul className="mt-3 space-y-2.5">
                {rows.map((row, index) => (
                  <li key={`${row.label}-${row.detail}`} className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/45 px-3.5 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold tabular-nums text-[color:var(--t3)]">{String(index + 1).padStart(2, '0')}</p>
                        <p className="mt-0.5 text-sn-sm font-semibold leading-5 text-[color:var(--t1)]">{row.label}</p>
                      </div>
                      <span className={cn('shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold', statusPill(row.status))}>
                        {statusDetail(row.status)}
                      </span>
                    </div>
                    {row.score != null ? (
                      <div className="mt-3">
                        <div className="mb-1.5 flex items-center justify-between text-sn-xs">
                          <span className="text-[color:var(--t3)]">Score</span>
                          <span className={cn('font-bold tabular-nums', scoreTextTone(row.score))}>{row.score}/100</span>
                        </div>
                        <RepScoreBar score={row.score} />
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-[color:var(--line2)] px-4 py-8 text-center text-sn-sm leading-5 text-[color:var(--t2)]">
                {id === 'progress' ? 'No modules are in progress.' : 'No scores saved for this metric yet.'}
              </p>
            )}
          </div>

          <div className="shrink-0 border-t border-[color:var(--line2)] px-6 py-4">
            <Link href={REP_HOME_PROGRAMS_PATH} className="inline-flex items-center gap-1.5 text-sn-sm font-semibold text-[color:var(--t1)] hover:underline">
              Open course
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CourseKpis({
  modules,
  summary,
}: {
  modules: ModuleScoreItem[];
  summary: CourseAnalyticsSummary | null;
}) {
  const [openId, setOpenId] = useState<CourseKpiId | null>(null);
  const completed = summary?.completed_modules ?? modules.filter((module) => module.status === 'completed').length;
  const total = summary?.total_modules ?? modules.length;
  const inProgress = modules.filter((module) => module.status === 'in_progress').length;
  const quizAverage = average(modules.map((module) => module.breakdown.quiz_score));
  const voiceAverage = average(modules.map((module) => module.breakdown.voice_score));
  const completion = Math.round(summary?.progress_percent ?? (total ? (completed / total) * 100 : 0));

  const cards: Array<{
    id: CourseKpiId;
    title: string;
    value: string;
    prior: string;
    icon: typeof CheckCircle2;
    shell: string;
    accent: 'emerald' | 'amber' | 'violet' | 'rose';
  }> = [
    {
      id: 'completion',
      title: 'Course progress',
      value: `${completion}%`,
      prior: `${completed} of ${total} modules complete`,
      icon: CheckCircle2,
      shell: WORKSPACE_KPI_ICON_SHELL.emerald,
      accent: 'emerald',
    },
    {
      id: 'progress',
      title: 'In progress',
      value: String(inProgress),
      prior: inProgress ? 'Started and not finished' : 'Nothing currently open',
      icon: Play,
      shell: WORKSPACE_KPI_ICON_SHELL.amber,
      accent: 'amber',
    },
    {
      id: 'knowledge',
      title: 'Knowledge average',
      value: quizAverage != null ? String(quizAverage) : '—',
      prior: quizAverage != null ? 'Quiz and knowledge checks' : 'No quiz scores yet',
      icon: GraduationCap,
      shell: WORKSPACE_KPI_ICON_SHELL.violet,
      accent: 'violet',
    },
    {
      id: 'voice',
      title: 'Voice average',
      value: voiceAverage != null ? String(voiceAverage) : '—',
      prior: voiceAverage != null ? 'Module voice assessments' : 'No voice assessments yet',
      icon: Award,
      shell: WORKSPACE_KPI_ICON_SHELL.orange,
      accent: 'rose',
    },
  ];

  return (
    <section aria-label="Course summary metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card, index) => (
        <WorkspaceKpiStatisticCard
          key={card.id}
          title={card.title}
          valueDisplay={card.value}
          priorDisplay={card.prior}
          priorMuted
          tone="neutral"
          headerIcon={card.icon}
          headerIconShellClassName={card.shell}
          accent={card.accent}
          motionDelayMs={index * 45}
          selected={openId === card.id}
          onClick={() => setOpenId(card.id)}
          ariaLabel={`${card.title}: ${card.value}. Open the breakdown.`}
        />
      ))}
      <CourseKpiPanel
        id={openId}
        modules={modules}
        summaryData={summary}
        onClose={() => setOpenId(null)}
      />
    </section>
  );
}

function CourseCharts({ modules }: { modules: ModuleScoreItem[] }) {
  const completedWithoutScores = modules.filter(
    (module) =>
      module.status === 'completed' &&
      module.score == null,
  ).length;
  const scoredModules = modules
    .filter(
      (module): module is ModuleScoreItem & { score: number } =>
        module.score != null && Object.values(module.breakdown).some((score) => score != null),
    )
    .map((module) => ({
      label: module.label.length > 22 ? `${module.label.slice(0, 20)}…` : module.label,
      score: module.score,
    }));
  const assessmentMix = [
    { label: 'Knowledge', score: average(modules.map((module) => module.breakdown.quiz_score)) },
    { label: 'Activities', score: average(modules.map((module) => module.breakdown.activity_score)) },
    { label: 'Voice', score: average(modules.map((module) => module.breakdown.voice_score)) },
  ].filter((row): row is { label: string; score: number } => row.score != null);
  return (
    <section aria-label="Course analytics charts" className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,0.85fr)]">
      <div className={cn(REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_CARD_PAD)}>
        <RepAnalyticsCardHeader
          icon={GraduationCap}
          iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
          title="Module performance"
          subtitle="Compare the modules where you have assessment evidence."
        />
        {scoredModules.length ? (
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={scoredModules} layout="vertical" margin={{ top: 4, right: 18, left: 8, bottom: 0 }}>
                <CartesianGrid stroke="var(--line2)" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="label" width={132} tick={{ fontSize: 11, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(value) => [`${value}/100`, 'Module score']} />
                <Bar dataKey="score" radius={[0, 6, 6, 0]} maxBarSize={20}>
                  {scoredModules.map((module) => (
                    <Cell key={module.label} fill={module.score < 65 ? 'var(--a)' : 'var(--blue)'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <RepAnalyticsEmptyState
            message={
              completedWithoutScores
                ? `${completedWithoutScores} completed module${completedWithoutScores === 1 ? '' : 's'} ha${completedWithoutScores === 1 ? 's' : 've'} no scored assessment. Module performance appears after a quiz, activity, or voice score is saved.`
                : 'Complete an assessment to unlock module performance.'
            }
          />
        )}
      </div>

      <div className={cn(REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_CARD_PAD)}>
        <RepAnalyticsCardHeader
          icon={Target}
          iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
          title="Assessment profile"
          subtitle="Your average by learning method."
        />
        {assessmentMix.length ? (
          <div className="space-y-3">
            {assessmentMix.map((row) => (
              <div key={row.label} className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/55 p-3.5">
                <div className="mb-2 flex items-center justify-between text-sn-sm">
                  <span className="font-medium text-[color:var(--t1)]">{row.label}</span>
                  <span className={cn('font-bold tabular-nums', scoreTextTone(row.score))}>{row.score}/100</span>
                </div>
                <RepScoreBar score={row.score} />
              </div>
            ))}
          </div>
        ) : (
          <RepAnalyticsEmptyState
            message={
              completedWithoutScores
                ? `${completedWithoutScores} module${completedWithoutScores === 1 ? ' is' : 's are'} complete, but no assessment scores were saved for ${completedWithoutScores === 1 ? 'it' : 'them'}.`
                : 'No assessment scores yet.'
            }
          />
        )}
      </div>

    </section>
  );
}


export function RepCourseAnalytics({
  modules,
  summary,
  loading,
}: {
  modules: ModuleScoreItem[] | null | undefined;
  summary: CourseAnalyticsSummary | null;
  loading: boolean;
}) {
  if (loading) {
    return <div className={cn(REP_ANALYTICS_CARD_SURFACE, 'h-64 animate-pulse bg-[color:var(--s2)]')} />;
  }
  const rows = modules ?? [];
  return (
    <div className="space-y-5">
      <CourseProgressHero modules={rows} summary={summary} />
      <CourseKpis modules={rows} summary={summary} />
      <CourseCharts modules={rows} />
    </div>
  );
}
