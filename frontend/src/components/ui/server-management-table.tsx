'use client';

import { motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  BarChart3,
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
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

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
import { Separator } from '@/components/ui/separator';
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
  onStatusChange: (moduleId: string, status: ModuleHealthStatus) => void;
};

function ModuleDetailBody({ module: m, onStatusChange }: ModuleDetailBodyProps) {
  const { reps, passPct } = parseCohortMeta(m.cohortLabel);
  const band = scoreBandLabel(m.completionPct);
  const trendPts = [58, 62, 64, 70, Math.min(100, m.completionPct + 4), m.completionPct];
  const [activityQuery, setActivityQuery] = useState('');
  const cohortSegments = useMemo(
    () => cohortDonutSegments(m.completionPct, passPct),
    [m.completionPct, passPct],
  );

  const activityFeed = useMemo(
    () => [
      {
        id: 'sim',
        t: 'Simulation',
        b: `${m.moduleTitle.slice(0, 42)}${m.moduleTitle.length > 42 ? '…' : ''} · scored run`,
        chip: 'border-emerald-500/30 bg-emerald-500/[0.08] text-emerald-700 dark:text-emerald-300',
      },
      {
        id: 'coach',
        t: 'Coaching',
        b: 'Weakest reps clustering on delivery depth for this path',
        chip: 'border-[color:var(--line2)] bg-[color:var(--blue)]/10 text-[color:var(--blue)]',
      },
      {
        id: 'ops',
        t: 'Operations',
        b: `${m.cohortLabel} · completion ${Math.round(m.completionPct)}%`,
        chip: 'border-amber-500/30 bg-amber-500/[0.08] text-amber-800 dark:text-amber-200',
      },
      {
        id: 'sys',
        t: 'System',
        b: `Module ref ${m.moduleCode} · row ${m.id.slice(0, 12)}${m.id.length > 12 ? '…' : ''}`,
        chip: 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t3)]',
      },
    ],
    [m],
  );

  const activityFiltered = useMemo(() => {
    const q = activityQuery.trim().toLowerCase();
    if (!q) return activityFeed;
    return activityFeed.filter((row) => row.t.toLowerCase().includes(q) || row.b.toLowerCase().includes(q));
  }, [activityFeed, activityQuery]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="shrink-0 border-b border-[color:var(--line)] px-6 pb-5 pt-6 sm:px-8 sm:pb-6 sm:pt-7">
        <DialogHeader className="space-y-4 text-left">
          <div className="flex items-start gap-4 pr-10 sm:pr-12">
            <span className="pt-1 text-3xl font-bold tabular-nums leading-none text-[color:var(--t3)] sm:text-4xl">
              {m.number}
            </span>
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]">
              {formatIcon(m.format)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">Module detail</p>
              <DialogTitle className="mt-1 text-left text-xl font-semibold tracking-tight text-[color:var(--t1)] sm:text-2xl">
                {m.moduleTitle}
              </DialogTitle>
              <DialogDescription className="mt-2 max-w-[62ch] text-left text-[13px] leading-relaxed text-[color:var(--t2)]">
                <span className="font-medium text-[color:var(--t1)]">{m.track}</span>
                <span className="text-[color:var(--line)]"> · </span>
                {m.cohortLabel}
              </DialogDescription>
            </div>
          </div>
          <div role="toolbar" aria-label="Module health actions" className="flex flex-wrap gap-2 pt-1">
            {m.status !== 'on_track' ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-9 border-emerald-500/40 bg-emerald-500/10 px-3 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
                onClick={() => onStatusChange(m.id, 'on_track')}
              >
                <Play className="size-3.5" />
                Healthy
              </Button>
            ) : null}
            {m.status !== 'at_risk' ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-9 border-amber-500/40 bg-amber-500/10 px-3 text-amber-900 hover:bg-amber-500/15 dark:text-amber-200"
                onClick={() => onStatusChange(m.id, 'at_risk')}
              >
                <Pause className="size-3.5" />
                Flag risk
              </Button>
            ) : null}
            {m.status !== 'behind' ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-9 border-rose-500/40 bg-rose-500/10 px-3 text-rose-800 hover:bg-rose-500/15 dark:text-rose-200"
                onClick={() => onStatusChange(m.id, 'behind')}
              >
                <Power className="size-3.5" />
                Behind
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9 border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[color:var(--t1)]"
              onClick={() => {
                onStatusChange(m.id, 'at_risk');
                window.setTimeout(() => onStatusChange(m.id, 'on_track'), 600);
              }}
            >
              <RotateCcw className="size-3.5" />
              Recalibrate
            </Button>
          </div>
        </DialogHeader>
      </div>

      <Separator className="shrink-0 bg-[color:var(--line)]" />

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-6 sm:px-8 sm:py-8 [scrollbar-color:hsl(var(--border))_transparent]">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-8">
          <div className="space-y-6">
            <div>
              <h3 className="mb-3 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
                <BarChart3 className="size-4 text-[color:var(--blue)]" strokeWidth={2} aria-hidden />
                Snapshot
              </h3>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-2 sm:gap-3">
                <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/35 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">Module id</p>
                  <p className="mt-1.5 font-mono text-sm font-semibold text-[color:var(--t1)]">{m.moduleCode}</p>
                </div>
                <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/35 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">Format</p>
                  <p className="mt-1.5 text-sm font-medium text-[color:var(--t1)]">{FORMAT_LABELS[m.format]}</p>
                </div>
                <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/35 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">Milestone</p>
                  <p className="mt-1.5 flex items-start gap-2 text-sm font-medium text-[color:var(--t1)]">
                    <CalendarClock className="mt-0.5 size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
                    {m.targetDate}
                  </p>
                </div>
                <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/35 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">Health</p>
                  <div className="mt-2">{statusBadge(m.status)}</div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/20 p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
                  <Users className="size-4 text-[color:var(--blue)]" strokeWidth={2} aria-hidden />
                  Cohort context
                </h3>
                <p className="text-[11px] text-[color:var(--t3)]">Pass · completion · headroom</p>
              </div>
              <div className="flex flex-col items-stretch gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex justify-center sm:justify-start">
                  <DonutChart
                    data={cohortSegments}
                    totalValue={100}
                    size={168}
                    strokeWidth={20}
                    animationDuration={0.85}
                    animationDelayPerSegment={0.06}
                    highlightOnHover
                    centerContent={
                      <div className="flex flex-col items-center text-center">
                        <span className="text-2xl font-bold tabular-nums leading-none text-[color:var(--t1)]">
                          {reps ?? '—'}
                        </span>
                        <span className="mt-1 text-[10px] font-medium uppercase tracking-wider text-[color:var(--t3)]">
                          reps in view
                        </span>
                      </div>
                    }
                  />
                </div>
                <div className="grid min-w-0 flex-1 grid-cols-3 gap-2 sm:max-w-md">
                  <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)]/60 px-2 py-2.5 text-center">
                    <p className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">Pass</p>
                    <p className="mt-1 text-base font-semibold tabular-nums text-[color:var(--t1)]">
                      {passPct != null ? `${passPct}%` : '—'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)]/60 px-2 py-2.5 text-center">
                    <p className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">Done</p>
                    <p className="mt-1 text-base font-semibold tabular-nums text-[color:var(--t1)]">
                      {Math.round(m.completionPct)}%
                    </p>
                  </div>
                  <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)]/60 px-2 py-2.5 text-center">
                    <p className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">Band</p>
                    <p className="mt-1 text-xs font-semibold leading-tight text-[color:var(--t1)]">{band}</p>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h3 className="mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
                <TrendingUp className="size-4 text-[color:var(--blue)]" strokeWidth={2} aria-hidden />
                Readiness
              </h3>
              <p className="mb-3 text-[11px] leading-relaxed text-[color:var(--t3)]">
                One-line pulse for managers — no duplicate hero metric beside the donut.
              </p>
              <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-4 py-3 sm:px-5 sm:py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span className="text-2xl font-semibold tabular-nums tracking-tight text-[color:var(--t1)] sm:text-3xl">
                      {Math.round(m.completionPct)}%
                    </span>
                    <span className="text-[12px] text-[color:var(--t3)]">blended for this module</span>
                  </div>
                  {statusBadge(m.status)}
                </div>
                <div className="mt-4 max-w-md">{completionMarkerLine(m.completionPct, m.status)}</div>
              </div>
            </div>

            <div>
              <h3 className="mb-3 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
                <Target className="size-4 text-[color:var(--blue)]" strokeWidth={2} aria-hidden />
                Relative strength (illustrative)
              </h3>
              <div className="flex h-24 items-end justify-between gap-1.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-3 pb-2 pt-3 sm:gap-2 sm:px-4">
                {trendPts.map((v, i) => (
                  <div key={i} className="flex flex-1 flex-col items-center gap-2">
                    <div
                      className="w-full max-w-[44px] rounded-md bg-[color:var(--blue)]/85"
                      style={{ height: `${Math.max(10, (v / 100) * 56)}px` }}
                      aria-hidden
                    />
                    <span className="text-[10px] font-medium tabular-nums text-[color:var(--t3)]">{v}</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-[color:var(--t3)]">Synthetic week-over-week shape for layout preview.</p>
            </div>
          </div>

          <div className="space-y-6 border-t border-[color:var(--line)] pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0 xl:pl-10">
            <div>
              <h3 className="mb-3 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
                <Activity className="size-4 text-[color:var(--blue)]" strokeWidth={2} aria-hidden />
                What good looks like
              </h3>
              <ul className="space-y-2.5 text-[13px] leading-relaxed text-[color:var(--t2)]">
                <li className="flex gap-2">
                  <span className="mt-2 size-1 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
                  Reps complete the module within the target window with stable scores week to week.
                </li>
                <li className="flex gap-2">
                  <span className="mt-2 size-1 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
                  Live sims show fewer stalls on discovery and objection beats tied to this unit.
                </li>
                <li className="flex gap-2">
                  <span className="mt-2 size-1 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
                  Managers see cohort health move from at-risk to on-track after one coaching cycle.
                </li>
              </ul>
            </div>

            <div>
              <h3 className="mb-3 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
                Suggested next steps
              </h3>
              <ul className="list-disc space-y-2 pl-5 text-[13px] leading-relaxed text-[color:var(--t2)] marker:text-[color:var(--t3)]">
                <li>Review the bottom 20% of reps on this module in your next 1:1 block.</li>
                <li>Schedule a focused sim if pass mix is under 55% for two consecutive snapshots.</li>
                <li>Re-run enablement assets if async completion lags live sim attendance.</li>
              </ul>
            </div>

            <div>
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <h3 className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">Activity</h3>
                <p className="text-[11px] text-[color:var(--t3)]">Filter synthetic feed — fixed row height</p>
              </div>
              <div className="overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/15">
                <div className="flex flex-col gap-2 border-b border-[color:var(--line)] p-3 sm:flex-row sm:items-center sm:gap-3 sm:px-4">
                  <div className="relative min-w-0 flex-1">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 z-[1] size-4 -translate-y-1/2 text-[color:var(--t3)]"
                      aria-hidden
                    />
                    <Input
                      value={activityQuery}
                      onChange={(e) => setActivityQuery(e.target.value)}
                      placeholder="Filter by channel or copy…"
                      className="h-9 border-[color:var(--line2)] bg-[color:var(--s3)] pl-9 text-[13px] text-[color:var(--t1)] placeholder:text-[color:var(--t3)]"
                      aria-label="Filter activity feed"
                    />
                  </div>
                  <span className="shrink-0 text-[11px] tabular-nums text-[color:var(--t3)]">
                    {activityFiltered.length}/{activityFeed.length} rows
                  </span>
                </div>
                <div className="max-h-[min(38vh,260px)] min-h-[132px] overflow-y-auto overscroll-contain p-2 [scrollbar-color:hsl(var(--border))_transparent] sm:p-3">
                  {activityFiltered.length === 0 ? (
                    <p className="py-10 text-center text-[12px] text-[color:var(--t3)]">Nothing matches that filter.</p>
                  ) : (
                    <ul className="space-y-1">
                      {activityFiltered.map((row) => (
                        <li key={row.id}>
                          <div className="flex min-h-[52px] items-start gap-3 rounded-lg px-3 py-2.5 transition-colors duration-200 hover:bg-[color:var(--s2)]/50 focus-within:bg-[color:var(--s2)]/40">
                            <span
                              className={cn(
                                'mt-0.5 inline-flex shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                                row.chip,
                              )}
                            >
                              {row.t}
                            </span>
                            <p className="min-w-0 flex-1 text-[13px] leading-snug text-[color:var(--t1)]">{row.b}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s3)] p-4">
              <p className="text-[11px] leading-relaxed text-[color:var(--t3)]">
                This drawer is a <span className="font-medium text-[color:var(--t2)]">local preview</span>. Hook it to
                your LMS or warehouse IDs to replace synthetic activity and trend bars.
              </p>
            </div>
          </div>
        </div>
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
  subtitle = 'Enrollment throughput and pass mix · select a row for quick posture (local preview)',
  modules: initialModules = DEFAULT_MODULES,
  onStatusChange,
  className,
  bare = false,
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
          <div className="col-span-3">Cohort</div>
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
                    Click for module summary · local preview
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
              'flex min-h-0 max-h-[calc(100dvh-2rem)] w-[calc(100vw-1.25rem)] flex-col gap-0 overflow-hidden rounded-2xl border-[color:var(--line2)] bg-[color:var(--s3)] p-0 text-[color:var(--t1)] shadow-2xl ring-1 ring-black/25',
              '!max-w-[min(80rem,calc(100vw-1.25rem))] sm:!max-w-[min(80rem,calc(100vw-2rem))]',
              'top-4 !translate-y-0 sm:top-6',
              '[&_[data-slot=dialog-close]]:top-3.5 [&_[data-slot=dialog-close]]:right-3.5 sm:[&_[data-slot=dialog-close]]:top-5 sm:[&_[data-slot=dialog-close]]:right-6',
            )}
          >
            <ModuleDetailBody module={selected} onStatusChange={handleStatusChange} />
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}

/** Back-compat name from the integration prompt — prefer `ModulePerformanceTable`. */
export const ServerManagementTable = ModulePerformanceTable;
