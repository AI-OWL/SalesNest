'use client';

import { motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  Layers,
  Mic,
  Pause,
  Play,
  Power,
  RotateCcw,
  Search,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Loader2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { DonutChart, type DonutChartSegment } from '@/components/ui/donut-chart';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  fetchModuleAnalytics,
  patchModuleHealth,
  type ModuleAnalyticsPayload,
} from '@/features/hatch-admin/api';
import { cn } from '@/lib/utils';

export type ModuleFormat = 'live_sim' | 'async' | 'quiz' | 'milestone';

export type ModuleHealthStatus = 'on_track' | 'at_risk' | 'behind';

export type ModulePerformanceRow = {
  id: string;
  number: string;
  moduleTitle: string;
  format: ModuleFormat;
  /** Program / path label */
  track: string;
  /** Enrollments, pass mix, cohort context */
  cohortLabel: string;
  /** Short stable id for admins */
  moduleCode: string;
  /** Review window or milestone copy */
  targetDate: string;
  /** 0–100 team completion / mastery signal */
  completionPct: number;
  status: ModuleHealthStatus;
};

export type ModulePerformanceTableProps = {
  title?: string;
  subtitle?: string;
  modules?: ModulePerformanceRow[];
  onStatusChange?: (moduleId: string, newStatus: ModuleHealthStatus) => void;
  className?: string;
  /**
   * Omits the outer card shell and title strip — use when the parent section renders
   * the heading (e.g. workspace “Practice pulse” style blocks).
   */
  bare?: boolean;
  /** Analytics window for modal drill-down (days). */
  rangeDays?: number;
};

const DEFAULT_MODULES: ModulePerformanceRow[] = [
  {
    id: 'demo-1',
    number: '01',
    moduleTitle: 'Discovery & qualification',
    format: 'live_sim',
    track: 'Enterprise AE ramp',
    cohortLabel: '18 reps · 72% pass',
    moduleCode: 'MOD-DIS-01',
    targetDate: 'Sprint review · May 12',
    completionPct: 81,
    status: 'on_track',
  },
  {
    id: 'demo-2',
    number: '02',
    moduleTitle: 'Objection handling lab',
    format: 'async',
    track: 'Enterprise AE ramp',
    cohortLabel: '18 reps · 61% pass',
    moduleCode: 'MOD-OBJ-04',
    targetDate: 'Rolling',
    completionPct: 64,
    status: 'at_risk',
  },
  {
    id: 'demo-3',
    number: '03',
    moduleTitle: 'Executive briefing sim',
    format: 'live_sim',
    track: 'Strategic accounts',
    cohortLabel: '9 reps · 88% pass',
    moduleCode: 'MOD-EXE-02',
    targetDate: 'Cert window · Jun 3',
    completionPct: 92,
    status: 'on_track',
  },
  {
    id: 'demo-4',
    number: '04',
    moduleTitle: 'Pricing & packaging quiz',
    format: 'quiz',
    track: 'Enterprise AE ramp',
    cohortLabel: '18 reps · 44% pass',
    moduleCode: 'MOD-PRC-09',
    targetDate: 'Due · Apr 28',
    completionPct: 48,
    status: 'behind',
  },
  {
    id: 'demo-5',
    number: '05',
    moduleTitle: 'Negotiation milestone',
    format: 'milestone',
    track: 'Enterprise AE ramp',
    cohortLabel: '12 reps · 55% pass',
    moduleCode: 'MOD-NEG-03',
    targetDate: 'Checkpoint · May 30',
    completionPct: 55,
    status: 'at_risk',
  },
];

function formatIcon(fmt: ModuleFormat) {
  const shell =
    'flex size-8 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]';
  switch (fmt) {
    case 'live_sim':
      return (
        <div className={shell} aria-hidden>
          <Mic className="size-4" strokeWidth={2} />
        </div>
      );
    case 'async':
      return (
        <div className={shell} aria-hidden>
          <BookOpen className="size-4" strokeWidth={2} />
        </div>
      );
    case 'quiz':
      return (
        <div className={shell} aria-hidden>
          <ClipboardCheck className="size-4" strokeWidth={2} />
        </div>
      );
    case 'milestone':
      return (
        <div className={shell} aria-hidden>
          <FlagMilestone />
        </div>
      );
  }
}

function FlagMilestone() {
  return <Sparkles className="size-4" strokeWidth={2} />;
}

const FORMAT_LABELS: Record<ModuleFormat, string> = {
  live_sim: 'Live simulation',
  async: 'Async / self-paced',
  quiz: 'Quiz & validation',
  milestone: 'Milestone gate',
};

function parseCohortMeta(label: string): { reps: number | null; passPct: number | null } {
  let reps: number | null = null;
  let passPct: number | null = null;
  const repM = label.match(/(\d+)\s*rep/i);
  if (repM) reps = Number.parseInt(repM[1]!, 10);
  const passM = label.match(/(\d+)\s*%/);
  if (passM) passPct = Number.parseInt(passM[1]!, 10);
  return { reps, passPct };
}

function scoreBandLabel(pct: number): string {
  if (pct >= 80) return 'Strong';
  if (pct >= 60) return 'Solid';
  if (pct >= 45) return 'Developing';
  return 'Needs lift';
}

/** Normalized 3-slice mix for cohort pulse (pass vs completion vs headroom). */
function cohortDonutSegments(completionPct: number, passPct: number | null): DonutChartSegment[] {
  let p = Math.min(100, Math.max(0, passPct ?? 0));
  let c = Math.min(100, Math.max(0, Math.round(completionPct)));
  if (p + c > 99) {
    const scale = 99 / (p + c);
    p *= scale;
    c *= scale;
  }
  const r = Math.max(1, 100 - p - c);
  return [
    { value: p, color: 'hsl(142 72% 42%)', label: 'Pass mix' },
    { value: c, color: 'hsl(217 91% 56%)', label: 'Completion' },
    { value: r, color: 'hsl(38 86% 52%)', label: 'Headroom' },
  ];
}

type ModuleDetailBodyProps = {
  module: ModulePerformanceRow;
  rangeDays: number;
  onStatusChange: (moduleId: string, status: ModuleHealthStatus) => void;
};

const PANEL = 'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]';
const SECTION_LABEL =
  'text-[10px] font-bold uppercase tracking-widest text-[color:var(--t2)]';

const ACTIVITY_CHIP: Record<string, string> = {
  simulation:
    'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
  coaching:
    'border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] text-[color:var(--blue)]',
  operations: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-200',
  system: 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)]',
};

function activityLabel(category: string): string {
  if (category === 'simulation') return 'Simulation';
  if (category === 'coaching') return 'Coaching';
  if (category === 'operations') return 'Operations';
  return 'System';
}

function analyticsToRow(detail: ModuleAnalyticsPayload, fallback: ModulePerformanceRow): ModulePerformanceRow {
  return {
    ...fallback,
    moduleTitle: detail.module_title,
    format: detail.format,
    track: detail.course_title,
    cohortLabel: `${detail.rep_count} rep${detail.rep_count === 1 ? '' : 's'} · ${detail.pass_rate}% passed`,
    moduleCode: detail.module_code,
    targetDate: detail.target_date,
    completionPct: detail.completion_pct,
    status: detail.health_status,
    number: String(detail.order_index + 1).padStart(2, '0'),
  };
}

function activityWhenLabel(iso: string): string {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return '';
  const diffMs = Date.now() - then.getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return then.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function ModuleDetailBody({ module: m, rangeDays, onStatusChange }: ModuleDetailBodyProps) {
  const [detail, setDetail] = useState<ModuleAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activityQuery, setActivityQuery] = useState('');
  const [healthSaving, setHealthSaving] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const res = await fetchModuleAnalytics(m.id, rangeDays);
    if (res.error || !res.data) {
      setLoadError(res.error ?? 'Could not load module analytics');
      setDetail(null);
    } else {
      setDetail(res.data);
    }
    setLoading(false);
  }, [m.id, rangeDays]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const view = useMemo(
    () => (detail ? analyticsToRow(detail, m) : m),
    [detail, m],
  );

  const passPct = detail?.pass_rate ?? parseCohortMeta(view.cohortLabel).passPct;
  const reps = detail?.rep_count ?? parseCohortMeta(view.cohortLabel).reps;
  const band = scoreBandLabel(view.completionPct);
  const cohortSegments = useMemo(
    () => cohortDonutSegments(view.completionPct, passPct),
    [view.completionPct, passPct],
  );

  const trendPts = useMemo(() => {
    if (!detail?.score_trend?.length) return [];
    return detail.score_trend.map((p) => Math.round(p.avg_score));
  }, [detail?.score_trend]);

  const activityFeed = useMemo(() => {
    if (!detail?.activity?.length) return [];
    return detail.activity.map((row) => ({
      id: row.id,
      t: activityLabel(row.category),
      b: row.body,
      when: activityWhenLabel(row.occurred_at),
      chip: ACTIVITY_CHIP[row.category] ?? ACTIVITY_CHIP.system!,
    }));
  }, [detail?.activity]);

  const activityFiltered = useMemo(() => {
    const q = activityQuery.trim().toLowerCase();
    if (!q) return activityFeed;
    return activityFeed.filter((row) => row.t.toLowerCase().includes(q) || row.b.toLowerCase().includes(q));
  }, [activityFeed, activityQuery]);

  const coachingBullets = detail?.coaching_focus ?? [];

  const persistHealth = async (status: ModuleHealthStatus) => {
    onStatusChange(m.id, status);
    setHealthSaving(true);
    const res = await patchModuleHealth(m.id, status);
    if (!res.error && detail) {
      setDetail({ ...detail, health_status: status, health_status_source: 'manual' });
    }
    setHealthSaving(false);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Header */}
      <div className="relative shrink-0 border-b border-[color:var(--line2)] bg-[color:var(--s2)] px-5 pb-4 pt-5 sm:px-6 sm:pb-5 sm:pt-6">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[color:color-mix(in_oklab,var(--blue)_55%,transparent)] to-transparent"
          aria-hidden
        />
        <DialogHeader className="space-y-3 text-left">
          <div className="flex items-start gap-3 pr-8 sm:pr-10">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)]">
              {formatIcon(view.format)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={SECTION_LABEL}>Module {view.number}</span>
                {statusBadge(view.status)}
                {detail?.health_status_source === 'manual' ? (
                  <span className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s3)] px-2 py-0.5 text-[10px] font-medium text-[color:var(--t2)]">
                    Manager set
                  </span>
                ) : null}
              </div>
              <DialogTitle className="mt-1.5 text-left text-lg font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-xl">
                {view.moduleTitle}
              </DialogTitle>
              <DialogDescription className="mt-1.5 text-left text-[12px] leading-relaxed text-[color:var(--t2)]">
                <span className="font-medium text-[color:var(--t1)]">{view.track}</span>
                <span className="mx-1.5 text-[color:var(--t3)]">·</span>
                {view.cohortLabel}
              </DialogDescription>
            </div>
          </div>

          <div role="toolbar" aria-label="Module health actions" className="flex flex-wrap gap-1.5">
            {view.status !== 'on_track' ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={healthSaving || loading}
                className="h-8 border-emerald-500/35 bg-emerald-500/10 px-2.5 text-[12px] text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
                onClick={() => void persistHealth('on_track')}
              >
                <Play className="size-3.5" />
                On track
              </Button>
            ) : null}
            {view.status !== 'at_risk' ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={healthSaving || loading}
                className="h-8 border-amber-500/35 bg-amber-500/10 px-2.5 text-[12px] text-amber-800 hover:bg-amber-500/15 dark:text-amber-200"
                onClick={() => void persistHealth('at_risk')}
              >
                <Pause className="size-3.5" />
                At risk
              </Button>
            ) : null}
            {view.status !== 'behind' ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={healthSaving || loading}
                className="h-8 border-rose-500/35 bg-rose-500/10 px-2.5 text-[12px] text-rose-800 hover:bg-rose-500/15 dark:text-rose-200"
                onClick={() => void persistHealth('behind')}
              >
                <Power className="size-3.5" />
                Behind
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loading}
              className="h-8 border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 text-[12px] text-[color:var(--t2)] hover:text-[color:var(--t1)]"
              onClick={() => void loadDetail()}
            >
              <RotateCcw className={cn('size-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </DialogHeader>
      </div>

      {/* Body */}
      <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6 sm:py-6">
        {loading && !detail ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 text-[color:var(--t2)]">
            <Loader2 className="size-6 animate-spin text-[color:var(--blue)]" aria-hidden />
            <p className="text-[13px]">Loading module analytics…</p>
          </div>
        ) : loadError && !detail ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 px-4 py-8 text-center">
            <p className="text-[13px] font-medium text-rose-700 dark:text-rose-300">{loadError}</p>
            <Button type="button" size="sm" variant="outline" className="mt-4" onClick={() => void loadDetail()}>
              Try again
            </Button>
          </div>
        ) : (
        <div className="space-y-5">
          {/* KPI strip */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            {[
              { label: 'Module ID', value: view.moduleCode, mono: true },
              { label: 'Format', value: FORMAT_LABELS[view.format] },
              { label: 'Target', value: view.targetDate, icon: CalendarClock },
              { label: 'Completion', value: `${Math.round(view.completionPct)}%`, accent: true },
            ].map((item) => (
              <div key={item.label} className={cn(PANEL, 'px-3 py-3 sm:px-3.5 sm:py-3.5')}>
                <p className={SECTION_LABEL}>{item.label}</p>
                <p
                  className={cn(
                    'mt-1.5 flex items-start gap-1.5 text-[13px] font-semibold leading-snug text-[color:var(--t1)]',
                    item.mono && 'font-mono text-[12px]',
                    item.accent && 'text-[color:var(--blue)] tabular-nums',
                  )}
                >
                  {item.icon ? <item.icon className="mt-0.5 size-3.5 shrink-0 text-[color:var(--t2)]" aria-hidden /> : null}
                  <span className="min-w-0">{item.value}</span>
                </p>
              </div>
            ))}
          </div>

          {/* Enrollments + readiness */}
          <div className={cn(PANEL, 'p-4 sm:p-5')}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-[13px] font-semibold text-[color:var(--t1)]">
                <Users className="size-4 text-[color:var(--blue)]" strokeWidth={2} aria-hidden />
                Cohort pulse
              </h3>
              <span className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 py-0.5 text-[11px] font-semibold text-[color:var(--t2)]">
                {band}
              </span>
            </div>
            <div className="flex flex-col items-stretch gap-5 sm:flex-row sm:items-center">
              <div className="flex shrink-0 justify-center sm:justify-start">
                <DonutChart
                  data={cohortSegments}
                  totalValue={100}
                  size={148}
                  strokeWidth={18}
                  animationDuration={0.85}
                  animationDelayPerSegment={0.06}
                  highlightOnHover
                  centerContent={
                    <div className="flex flex-col items-center text-center">
                      <span className="text-2xl font-bold tabular-nums leading-none text-[color:var(--t1)]">
                        {reps ?? '—'}
                      </span>
                      <span className="mt-1 text-[10px] font-medium uppercase tracking-wider text-[color:var(--t2)]">
                        reps
                      </span>
                    </div>
                  }
                />
              </div>
              <div className="grid min-w-0 flex-1 grid-cols-3 gap-2">
                {[
                  { label: 'Pass rate', value: passPct != null ? `${passPct}%` : '—' },
                  { label: 'Completed', value: `${Math.round(view.completionPct)}%` },
                  {
                    label: 'Health',
                    value:
                      view.status === 'on_track'
                        ? 'On track'
                        : view.status === 'at_risk'
                          ? 'At risk'
                          : 'Behind',
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-2 py-2.5 text-center"
                  >
                    <p className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--t2)]">
                      {stat.label}
                    </p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-[color:var(--t1)]">{stat.value}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-4 border-t border-[color:var(--line)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] text-[color:var(--t2)]">Team readiness signal</p>
                <span className="text-lg font-bold tabular-nums text-[color:var(--t1)]">
                  {Math.round(view.completionPct)}%
                </span>
              </div>
              <div className="mt-2">{completionMarkerLine(view.completionPct, view.status)}</div>
            </div>
          </div>

          {/* Trend + coaching */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className={cn(PANEL, 'p-4 sm:p-5')}>
              <h3 className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-[color:var(--t1)]">
                <TrendingUp className="size-4 text-[color:var(--blue)]" strokeWidth={2} aria-hidden />
                Score trend
              </h3>
              <div className="flex min-h-[80px] items-end justify-between gap-1.5 px-1 pb-1">
                {trendPts.length === 0 ? (
                  <p className="w-full py-6 text-center text-[12px] text-[color:var(--t2)]">
                    No scored completions in the last {rangeDays} days yet.
                  </p>
                ) : (
                  trendPts.map((v, i) => (
                    <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
                      <div
                        className="w-full max-w-[36px] rounded-md bg-[color:color-mix(in_oklab,var(--blue)_75%,transparent)]"
                        style={{ height: `${Math.max(8, (v / 100) * 48)}px` }}
                        aria-hidden
                      />
                      <span className="text-[9px] font-medium tabular-nums text-[color:var(--t2)]">{v}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className={cn(PANEL, 'p-4 sm:p-5')}>
              <h3 className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-[color:var(--t1)]">
                <Target className="size-4 text-[color:var(--blue)]" strokeWidth={2} aria-hidden />
                Coaching focus
              </h3>
              <ul className="space-y-2 text-[12px] leading-relaxed text-[color:var(--t2)]">
                {coachingBullets.length === 0 ? (
                  <li className="text-[color:var(--t2)]">Coaching insights will appear as reps complete this module.</li>
                ) : (
                  coachingBullets.map((bullet) => (
                    <li key={bullet.text} className="flex gap-2">
                      <span className="mt-1.5 size-1 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
                      {bullet.text}
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>

          {/* Activity */}
          <div className={cn(PANEL, 'overflow-hidden')}>
            <div className="flex flex-col gap-2 border-b border-[color:var(--line)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <h3 className="flex items-center gap-2 text-[13px] font-semibold text-[color:var(--t1)]">
                <Activity className="size-4 text-[color:var(--blue)]" strokeWidth={2} aria-hidden />
                Recent activity
              </h3>
              <div className="relative min-w-0 sm:max-w-[220px] sm:flex-1">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t2)]"
                  aria-hidden
                />
                <Input
                  value={activityQuery}
                  onChange={(e) => setActivityQuery(e.target.value)}
                  placeholder="Filter activity…"
                  className="h-8 border-[color:var(--line2)] bg-[color:var(--s3)] pl-8 text-[12px] text-[color:var(--t1)] placeholder:text-[color:var(--t2)]"
                  aria-label="Filter activity feed"
                />
              </div>
            </div>
            <div className="max-h-[200px] overflow-y-auto overscroll-contain p-2 sm:p-3">
              {activityFiltered.length === 0 ? (
                <p className="py-8 text-center text-[12px] text-[color:var(--t2)]">
                  {activityFeed.length === 0 ? 'No recent activity for this module yet.' : 'No matching activity.'}
                </p>
              ) : (
                <ul className="space-y-1">
                  {activityFiltered.map((row) => (
                    <li key={row.id}>
                      <div className="flex min-h-[44px] items-start gap-2.5 rounded-lg px-2.5 py-2 transition-colors hover:bg-[color:var(--s3)]">
                        <span
                          className={cn(
                            'mt-0.5 inline-flex shrink-0 rounded-md border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide',
                            row.chip,
                          )}
                        >
                          {row.t}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[12px] leading-snug text-[color:var(--t1)]">{row.b}</p>
                          {row.when ? (
                            <p className="mt-0.5 text-[10px] text-[color:var(--t3)]">{row.when}</p>
                          ) : null}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}

function completionMarkerLine(pct: number, status: ModuleHealthStatus) {
  const p = Math.min(100, Math.max(0, pct));
  const dot =
    status === 'on_track' ? 'rgb(16 185 129)' : status === 'at_risk' ? 'rgb(245 158 11)' : 'rgb(244 63 94)';
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div
        className="relative h-px min-w-0 flex-1 max-w-[140px] rounded-full bg-[color:var(--line)]"
        title={`${Math.round(p)}% team signal`}
        aria-hidden
      >
        <div
          className="absolute top-1/2 size-2 -translate-y-1/2 rounded-full border-2 border-[color:var(--s3)] shadow-sm"
          style={{ left: `clamp(0px, calc(${p}% - 4px), calc(100% - 8px))`, backgroundColor: dot }}
        />
      </div>
      <span className="shrink-0 text-right font-mono text-xs font-semibold tabular-nums text-[color:var(--t1)] sm:text-sm">
        {Math.round(p)}%
      </span>
    </div>
  );
}

function statusBadge(status: ModuleHealthStatus) {
  switch (status) {
    case 'on_track':
      return (
        <div className="flex items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 sm:px-3">
          <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">On track</span>
        </div>
      );
    case 'at_risk':
      return (
        <div className="flex items-center justify-center rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 sm:px-3">
          <span className="text-xs font-medium text-amber-700 dark:text-amber-300">At risk</span>
        </div>
      );
    case 'behind':
      return (
        <div className="flex items-center justify-center rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 sm:px-3">
          <span className="text-xs font-medium text-rose-700 dark:text-rose-300">Behind</span>
        </div>
      );
    default:
      return null;
  }
}

/**
 * Workspace “module performance” surface — same interaction pattern as the server-management reference,
 * with sales-training semantics, workspace tokens, and lucide visuals (no OS / flag artwork).
 */
export function ModulePerformanceTable({
  title = 'Module performance',
  subtitle = 'Pass rates and scores by module — tap a row for a quick coaching snapshot.',
  modules: initialModules = DEFAULT_MODULES,
  onStatusChange,
  className,
  bare = false,
  rangeDays = 30,
}: ModulePerformanceTableProps) {
  const resolvedInitial = initialModules ?? DEFAULT_MODULES;
  const [modules, setModules] = useState<ModulePerformanceRow[]>(resolvedInitial);
  const [selected, setSelected] = useState<ModulePerformanceRow | null>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    setModules(initialModules ?? DEFAULT_MODULES);
  }, [initialModules]);

  const handleStatusChange = (moduleId: string, newStatus: ModuleHealthStatus) => {
    onStatusChange?.(moduleId, newStatus);
    setModules((prev) => prev.map((m) => (m.id === moduleId ? { ...m, status: newStatus } : m)));
  };

  useEffect(() => {
    if (!selected) return;
    const next = modules.find((m) => m.id === selected.id);
    if (next) setSelected(next);
  }, [modules, selected]);

  const onTrack = modules.filter((m) => m.status === 'on_track').length;
  const atRisk = modules.filter((m) => m.status === 'at_risk').length;
  const behind = modules.filter((m) => m.status === 'behind').length;

  const rowVariants = reduceMotion
    ? { hidden: { opacity: 0 }, visible: { opacity: 1 } }
    : {
        hidden: { opacity: 0, x: -16, scale: 0.98 },
        visible: {
          opacity: 1,
          x: 0,
          scale: 1,
          transition: { type: 'spring' as const, stiffness: 420, damping: 28, mass: 0.55 },
        },
      };

  const listScroll = (
    <div
      className={cn(
        'overflow-x-hidden',
        /* Bare workspace: height follows rows only — no max-height scrollport (avoids empty band above DNA/team). */
        bare ? 'px-0 py-0' : 'min-h-0 flex-1 overflow-y-auto px-2 py-2 sm:px-3',
      )}
    >
      <div className="min-w-0 space-y-1.5">
        <div className="hidden grid-cols-12 gap-x-2 gap-y-1 rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)] sm:grid">
          <div className="col-span-1">#</div>
          <div className="col-span-4">Module</div>
          <div className="col-span-3">Enrollments</div>
          <div className="col-span-2">Target</div>
          <div className="col-span-1">Score</div>
          <div className="col-span-1 text-right">Health</div>
        </div>

        <motion.div
          className="space-y-2"
          variants={{ visible: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } } }}
          initial="hidden"
          animate="visible"
        >
          {modules.map((m) => (
            <motion.div
              key={m.id}
              variants={rowVariants}
              role="button"
              tabIndex={0}
              aria-label={`${m.moduleTitle}. Click for module summary.`}
              className={cn(
                'group relative cursor-pointer rounded-lg border border-[color:var(--line)] shadow-sm transition-[border-color,background-color,box-shadow] duration-200 ease-out hover:border-[color:var(--bb)] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2',
                bare
                  ? 'bg-[color:var(--s2)] hover:bg-[color:color-mix(in_oklab,var(--s3)_55%,var(--s2)_45%)] focus-visible:ring-offset-[color:var(--bg)]'
                  : 'bg-[color:var(--s3)] hover:bg-[color:var(--s2)]/35 focus-visible:ring-offset-[color:var(--s3)]',
              )}
              onClick={() => setSelected(m)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelected(m);
                }
              }}
            >
              <div className="relative overflow-hidden rounded-[inherit] p-3 sm:px-3 sm:py-2.5">
                <div className="relative grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-center sm:gap-x-2 sm:gap-y-1">
                  <div className="flex items-center justify-between gap-2 sm:col-span-1 sm:block">
                    <span className="text-xl font-bold tabular-nums text-[color:var(--t3)] sm:text-2xl">{m.number}</span>
                    <span className="text-[10px] uppercase tracking-wider text-[color:var(--t3)] sm:hidden">Module</span>
                  </div>
                  <div className="flex min-w-0 items-center gap-2 sm:col-span-4">
                    {formatIcon(m.format)}
                    <span className="truncate text-[13px] font-semibold leading-snug text-[color:var(--t1)]">
                      {m.moduleTitle}
                    </span>
                  </div>
                  <div className="flex min-w-0 items-start gap-2 sm:col-span-3">
                    <div
                      className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)]"
                      aria-hidden
                    >
                      <Layers className="size-3.5" strokeWidth={2} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium text-[color:var(--t2)]">{m.track}</p>
                      <p className="truncate text-[11px] text-[color:var(--t3)]">{m.cohortLabel}</p>
                    </div>
                  </div>
                  <div className="text-xs text-[color:var(--t2)] sm:col-span-2">{m.targetDate}</div>
                  <div className="sm:col-span-1">{completionMarkerLine(m.completionPct, m.status)}</div>
                  <div className="flex justify-end sm:col-span-1">{statusBadge(m.status)}</div>
                </div>
                <div
                  className={cn(
                    'pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-3 pb-2 pt-8 opacity-0 transition-opacity duration-200 ease-out',
                    bare
                      ? 'bg-gradient-to-t from-[color:var(--s2)] via-[color:var(--s2)]/85 to-transparent'
                      : 'bg-gradient-to-t from-[color:var(--s3)] via-[color:var(--s3)]/85 to-transparent',
                    'group-hover:opacity-100 group-focus-visible:opacity-100',
                  )}
                  aria-hidden
                >
                  <span className="text-[10px] font-medium tracking-wide text-[color:var(--t2)]">
                    Click for module summary
                  </span>
                </div>
              </div>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </div>
  );

  const headerCard = !bare ? (
    <div className="shrink-0 border-b border-[color:var(--line)] px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="size-1.5 shrink-0 rounded-full bg-emerald-500/90" aria-hidden />
            <h2 className="text-base font-semibold tracking-tight text-[color:var(--t1)] sm:text-lg">{title}</h2>
          </div>
          <p className="mt-1 max-w-[52ch] text-[12px] leading-relaxed text-[color:var(--t2)]">{subtitle}</p>
        </div>
        <p className="text-right text-[12px] tabular-nums text-[color:var(--t2)]">
          <span className="text-[color:var(--t1)]">{onTrack}</span> on track ·{' '}
          <span className="text-[color:var(--t1)]">{atRisk}</span> at risk ·{' '}
          <span className="text-[color:var(--t1)]">{behind}</span> behind
        </p>
      </div>
    </div>
  ) : null;

  return (
    <div
      className={cn(
        'flex min-w-0 flex-col',
        bare ? 'h-auto min-h-0 w-full shrink-0' : 'h-full min-h-0',
        className,
      )}
    >
      <div
        className={cn(
          'relative flex flex-col',
          bare ? 'min-h-0 overflow-visible' : 'min-h-0 flex-1 overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)]',
        )}
      >
        {headerCard}
        {listScroll}
      </div>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        {selected ? (
          <DialogContent
            showCloseButton
            overlayClassName="bg-black/50 backdrop-blur-md supports-backdrop-filter:backdrop-blur-lg"
            className={cn(
              'flex max-h-[min(90vh,880px)] w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden rounded-2xl border-[color:var(--line2)] bg-[color:var(--s3)] p-0 text-[color:var(--t1)] shadow-[0_24px_80px_rgba(0,0,0,0.45)]',
              '!max-w-[min(96vw,720px)] sm:!max-w-[min(96vw,800px)]',
              'top-[50%] !translate-y-[-50%]',
              '[&_[data-slot=dialog-close]]:top-4 [&_[data-slot=dialog-close]]:right-4 [&_[data-slot=dialog-close]]:rounded-lg [&_[data-slot=dialog-close]]:border [&_[data-slot=dialog-close]]:border-[color:var(--line2)] [&_[data-slot=dialog-close]]:bg-[color:var(--s2)]',
            )}
          >
            <ModuleDetailBody module={selected} rangeDays={rangeDays} onStatusChange={handleStatusChange} />
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}

/** Back-compat name from the integration prompt — prefer `ModulePerformanceTable`. */
export const ServerManagementTable = ModulePerformanceTable;
