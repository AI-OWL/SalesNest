'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  BarChart3,
  ChevronRight,
  Clock,
  Flame,
  Loader2,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import type { WeeklyIntelligenceReport } from '@/components/analytics/WeeklyIntelligencePanel';
import {
  formatDisplayRange,
  formatSkillLabel,
  plainTimePatternNote,
  scoreVibe,
  skillMeta,
  skillTrendPlain,
  weeklyScoreInsight,
  weeklyStreakInsight,
} from './repAnalyticsCopy';
import { repAnalyticsUi, repSectionTitle } from './repAnalyticsUi';
import { RepKpiCard } from './RepKpiCard';

type MetricId = 'score' | 'streak' | 'timing' | 'xp';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function formatWeekMeta(report: WeeklyIntelligenceReport): string {
  const range = formatDisplayRange(report.week_label);
  const calls = `${report.total_sessions} call${report.total_sessions === 1 ? '' : 's'}`;
  const mins = `${report.total_practice_minutes} min`;
  return `${range} · ${calls} · ${mins}`;
}

const WEEKLY_KPI: Record<
  MetricId,
  {
    label: string;
    icon: typeof BarChart3;
    iconShell: string;
    getValue: (r: WeeklyIntelligenceReport) => string;
    getChange: (r: WeeklyIntelligenceReport, delta: number) => string;
    getChangeClass: (r: WeeklyIntelligenceReport, delta: number) => string | undefined;
  }
> = {
  score: {
    label: 'Call score',
    icon: BarChart3,
    iconShell: REP_KPI_ICON_SHELL.violet,
    getValue: (r) => String(Math.round(r.overall_score_this_week)),
    getChange: (r, delta) =>
      delta !== 0 ? `${delta > 0 ? '+' : ''}${delta} pts vs last week` : 'Same as last week',
    getChangeClass: (_r, delta) =>
      delta > 0 ? 'text-emerald-400' : delta < 0 ? 'text-amber-400' : undefined,
  },
  streak: {
    label: 'Streak',
    icon: Flame,
    iconShell: REP_KPI_ICON_SHELL.orange,
    getValue: (r) => String(r.streak_days),
    getChange: (r) =>
      r.streak_days === 1 ? '1 day in a row' : `${r.streak_days} days in a row`,
    getChangeClass: () => undefined,
  },
  timing: {
    label: 'Best time',
    icon: Clock,
    iconShell: REP_KPI_ICON_SHELL.sky,
    getValue: (r) => {
      const day = r.time_pattern.best_day?.trim() ?? '';
      if (!day || day === '—' || day === '–' || day === '-') return '0';
      return day.slice(0, 3);
    },
    getChange: (r) => formatDisplayRange(r.time_pattern.best_hour_range),
    getChangeClass: () => undefined,
  },
  xp: {
    label: 'XP earned',
    icon: Star,
    iconShell: REP_KPI_ICON_SHELL.emerald,
    getValue: (r) => String(r.xp_earned_this_week),
    getChange: () => 'from practice',
    getChangeClass: () => undefined,
  },
};

function WeekActivityStrip({ report }: { report: WeeklyIntelligenceReport }) {
  const days = report.heatmap?.slice(-7) ?? [];

  return (
    <div className="mt-5">
      <p className={repSectionTitle()}>Practice this week</p>
      <div className="mt-3 grid grid-cols-7 gap-2">
        {days.length > 0 ? (
          days.map((day) => {
            const active = day.sessions > 0;
            const dayIndex = new Date(`${day.date}T12:00:00`).getDay();
            const label = DAY_LABELS[dayIndex] ?? 'Day';
            return (
              <div key={day.date} className="flex flex-col items-center gap-2">
                <div
                  className={cn(
                    'flex h-11 w-11 flex-col items-center justify-center rounded-xl transition-colors',
                    active
                      ? 'bg-[color:var(--blue)]/15 text-[color:var(--blue)]'
                      : 'bg-white/[0.05] text-[color:var(--t3)]',
                  )}
                  title={`${label}: ${day.sessions} session${day.sessions === 1 ? '' : 's'}`}
                >
                  {active ? (
                    <span className="text-[14px] font-bold tabular-nums leading-none">
                      {day.sessions}
                    </span>
                  ) : (
                    <span className="size-1.5 rounded-full bg-white/20" aria-hidden />
                  )}
                </div>
                <span className="text-[10px] font-medium text-[color:var(--t3)]">{label}</span>
              </div>
            );
          })
        ) : (
          <p className="col-span-7 py-4 text-center text-[12px] text-[color:var(--t3)]">
            Practice activity will appear here after your first call this week.
          </p>
        )}
      </div>
    </div>
  );
}

function MetricDetail({
  metric,
  report,
}: {
  metric: MetricId;
  report: WeeklyIntelligenceReport;
}) {
  const delta = Math.round(report.score_delta);
  const tp = report.time_pattern;
  const practiceDays = report.practice_days?.length ?? 0;

  if (metric === 'score') {
    const insight = weeklyScoreInsight(
      report.overall_score_this_week,
      report.overall_score_last_week,
      report.score_delta,
    );
    const vibe = scoreVibe(report.overall_score_this_week);
    return (
      <div className="space-y-2.5">
        <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{insight.detail}</p>
        <p className="text-[12px] text-[color:var(--t2)]">
          Status:{' '}
          <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', vibe.badgeClass)}>
            {vibe.label}
          </span>
        </p>
      </div>
    );
  }

  if (metric === 'streak') {
    return (
      <div className="space-y-2.5">
        <p className="text-[13px] font-semibold text-[color:var(--t1)]">
          {report.streak_days > 0
            ? `${report.streak_days} day${report.streak_days === 1 ? '' : 's'} in a row`
            : 'No active streak yet'}
        </p>
        <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
          {weeklyStreakInsight(report.streak_days, practiceDays)}
        </p>
        {practiceDays > 0 ? (
          <p className="text-[12px] text-[color:var(--t3)]">
            Practiced on {practiceDays} of 7 days this week
          </p>
        ) : null}
      </div>
    );
  }

  if (metric === 'timing') {
    const buckets = [
      { label: 'Morning', score: tp.avg_score_morning },
      { label: 'Afternoon', score: tp.avg_score_afternoon },
      { label: 'Evening', score: tp.avg_score_evening },
    ];
    return (
      <div className="space-y-3">
        <p className="text-[13px] font-semibold text-[color:var(--t1)]">
          {tp.best_day} at {formatDisplayRange(tp.best_hour_range)}
        </p>
        <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
          {plainTimePatternNote(tp)}
        </p>
        <div className="grid grid-cols-3 gap-2">
          {buckets.map((b) => (
            <div
              key={b.label}
              className="rounded-lg bg-[color:var(--s2)]/40 px-2.5 py-2.5 text-center"
            >
              <p className="text-[10px] text-[color:var(--t3)]">{b.label}</p>
              <p className="mt-0.5 text-[15px] font-bold tabular-nums text-[color:var(--t1)]">
                {b.score > 0 ? Math.round(b.score) : 'N/A'}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <p className="text-[13px] font-semibold text-[color:var(--t1)]">
        {report.xp_earned_this_week} XP this week
      </p>
      <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
        Points from finishing practice calls and lessons. More reps means faster skill growth.
      </p>
      {delta !== 0 ? (
        <p className="text-[12px] text-[color:var(--t3)]">
          Call scores {delta > 0 ? 'rose' : 'fell'} {Math.abs(delta)} points alongside this XP.
        </p>
      ) : null}
    </div>
  );
}

function SkillTrendRow({
  trend,
  expanded,
  onToggle,
  tone,
}: {
  trend: WeeklyIntelligenceReport['skill_trends'][number];
  expanded: boolean;
  onToggle: () => void;
  tone: 'up' | 'down';
}) {
  const meta = skillMeta(trend.skill_name);
  const d = Math.round(trend.delta);

  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className={cn(
          repAnalyticsUi.interactive,
          'flex w-full items-center justify-between gap-3 rounded-lg px-3.5 py-3 text-left',
          tone === 'up'
            ? 'bg-emerald-500/[0.08] hover:bg-emerald-500/[0.12]'
            : 'bg-amber-500/[0.08] hover:bg-amber-500/[0.12]',
        )}
      >
        <div className="min-w-0">
          <p className="text-[12px] font-semibold text-[color:var(--t1)]">
            {formatSkillLabel(trend.skill_name)}
          </p>
          <p className="mt-0.5 text-[10px] text-[color:var(--t2)]">
            Avg {Math.round(trend.this_week_avg)} this week
          </p>
        </div>
        <span
          className={cn(
            'shrink-0 text-[12px] font-bold tabular-nums',
            tone === 'up' ? 'text-emerald-400' : 'text-amber-400',
          )}
        >
          {d > 0 ? `+${d}` : d} pts
        </span>
      </button>
      {expanded ? (
        <div className="mt-1.5 rounded-lg bg-[color:var(--s2)]/35 px-3.5 py-2.5">
          <p className="text-[11px] leading-relaxed text-[color:var(--t2)]">
            {skillTrendPlain(trend)}
          </p>
          <p className="mt-2 text-[11px] leading-relaxed text-[color:var(--t1)]">
            <span
              className={cn(
                'font-semibold',
                tone === 'up' ? 'text-emerald-300/95' : 'text-amber-300/95',
              )}
            >
              {tone === 'up' ? 'Keep doing: ' : 'Try this: '}
            </span>
            {tone === 'up' ? meta.win : meta.fix}
          </p>
        </div>
      ) : null}
    </li>
  );
}

export function RepWeeklyGlancePanel({
  report,
  loading,
}: {
  report: WeeklyIntelligenceReport | null;
  loading: boolean;
}) {
  const [selectedMetric, setSelectedMetric] = useState<MetricId>('score');
  const [expandedSkill, setExpandedSkill] = useState<string | null>(null);

  const improving = useMemo(
    () => report?.skill_trends?.filter((t) => t.trend === 'improving').slice(0, 3) ?? [],
    [report],
  );
  const declining = useMemo(
    () => report?.skill_trends?.filter((t) => t.trend === 'declining').slice(0, 3) ?? [],
    [report],
  );

  const headline = useMemo(() => {
    if (!report || report.total_sessions === 0) return null;
    return weeklyScoreInsight(
      report.overall_score_this_week,
      report.overall_score_last_week,
      report.score_delta,
    ).headline;
  }, [report]);

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-[12px] bg-[color:var(--s3)] px-5 py-10">
        <Loader2 className="size-6 animate-spin text-[color:var(--t2)]" aria-label="Loading weekly summary" />
      </div>
    );
  }

  if (!report || report.total_sessions === 0) {
    return (
      <div className="rounded-[12px] bg-[color:var(--s3)] px-5 py-6 sm:px-7">
        <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Your week in review</h2>
        <p className="mt-1 text-[13px] text-[color:var(--t2)]">
          A simple summary of how your practice went, updated after each scored call.
        </p>
        <p className="py-10 text-center text-[13px] leading-relaxed text-[color:var(--t2)]">
          Complete a practice call this week and your score, streak, and best practice time will show up here.
        </p>
      </div>
    );
  }

  const tp = report.time_pattern;
  const practiceDays = report.practice_days?.length ?? 0;
  const delta = Math.round(report.score_delta);

  return (
    <div className={cn('rounded-[12px] bg-[color:var(--s3)] px-5 py-6 sm:px-7', repAnalyticsUi.sectionGap)}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Your week in review</h2>
          <p className="mt-1 text-[13px] text-[color:var(--t2)]">{formatWeekMeta(report)}</p>
        </div>
        <Link
          href="/training"
          className={cn(
            repAnalyticsUi.interactive,
            'inline-flex h-9 items-center gap-1 rounded-lg bg-[color:var(--s2)]/45 px-3.5 text-[11px] font-semibold text-[color:var(--blue)] hover:bg-[color:var(--s2)]/65',
          )}
        >
          Practice now
          <ChevronRight className="size-3.5" aria-hidden />
        </Link>
      </div>

      {headline ? (
        <div className="flex items-start gap-2.5 rounded-xl bg-[color:var(--blue)]/[0.08] px-4 py-3.5">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
          <p className="text-[13px] leading-relaxed text-[color:var(--t1)]">{headline}</p>
        </div>
      ) : null}

      {/* KPI row */}
      <dl className={repAnalyticsUi.kpiGrid}>
        {(Object.keys(WEEKLY_KPI) as MetricId[]).map((id) => {
          const cfg = WEEKLY_KPI[id];
          return (
            <RepKpiCard
              key={id}
              label={cfg.label}
              value={cfg.getValue(report)}
              change={cfg.getChange(report, delta)}
              changeClassName={cfg.getChangeClass(report, delta)}
              icon={cfg.icon}
              iconShell={cfg.iconShell}
              selected={selectedMetric === id}
              onClick={() => setSelectedMetric(id)}
            />
          );
        })}
      </dl>

      <div className={repAnalyticsUi.panel}>
        <div className="flex flex-col lg:flex-row">
          <div className={cn(repAnalyticsUi.panelSection, 'flex-1')}>
            <div className={cn(repAnalyticsUi.subPanel)}>
              <p className={repSectionTitle()}>{WEEKLY_KPI[selectedMetric].label} details</p>
              <div className="mt-2.5">
                <MetricDetail metric={selectedMetric} report={report} />
              </div>
            </div>

            <WeekActivityStrip report={report} />
          </div>

          <div className={repAnalyticsUi.dividerVertical} aria-hidden />

          <div className={cn(repAnalyticsUi.panelSection, 'flex-1')}>
            <p className={repSectionTitle()}>What changed this week</p>
            {improving.length > 0 || declining.length > 0 ? (
              <div className="mt-3 space-y-5">
                {improving.length > 0 ? (
                  <div>
                    <p className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-emerald-400/90">
                      <TrendingUp className="size-3.5" aria-hidden />
                      Getting better
                    </p>
                    <ul className="space-y-1.5">
                      {improving.map((t) => (
                        <SkillTrendRow
                          key={t.skill_name}
                          trend={t}
                          tone="up"
                          expanded={expandedSkill === t.skill_name}
                          onToggle={() =>
                            setExpandedSkill((k) => (k === t.skill_name ? null : t.skill_name))
                          }
                        />
                      ))}
                    </ul>
                  </div>
                ) : null}
                {declining.length > 0 ? (
                  <div>
                    <p className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-amber-400/90">
                      <TrendingDown className="size-3.5" aria-hidden />
                      Worth a refresh
                    </p>
                    <ul className="space-y-1.5">
                      {declining.map((t) => (
                        <SkillTrendRow
                          key={t.skill_name}
                          trend={t}
                          tone="down"
                          expanded={expandedSkill === t.skill_name}
                          onToggle={() =>
                            setExpandedSkill((k) => (k === t.skill_name ? null : t.skill_name))
                          }
                        />
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="mt-3 rounded-xl bg-[color:var(--s3)]/50 px-4 py-8 text-center text-[13px] leading-relaxed text-[color:var(--t2)]">
                Keep practicing. Skill trends will show up after a few more calls.
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-4 rounded-xl bg-[color:var(--s2)]/20 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-start gap-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--blue)]/12">
            <Zap className="size-4 text-[color:var(--blue)]" aria-hidden />
          </div>
          <div>
            <p className={repSectionTitle()}>Your next move</p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--t1)]">
              {declining[0]
                ? `Run one practice call focused on ${formatSkillLabel(declining[0].skill_name).toLowerCase()}.`
                : improving[0]
                  ? `Keep building ${formatSkillLabel(improving[0].skill_name).toLowerCase()}. You are on the right track.`
                  : practiceDays < 3
                    ? 'Try to practice at least 3 days next week. Short sessions count.'
                    : `Schedule practice on ${tp.best_day} around ${formatDisplayRange(tp.best_hour_range)} when you are sharpest.`}
            </p>
          </div>
        </div>
        <Link
          href="/training"
          className={cn(
            repAnalyticsUi.interactive,
            'inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-4 text-[12px] font-semibold text-white hover:bg-[color:var(--blue-h)]',
          )}
        >
          Go to Training Hub
          <ChevronRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
