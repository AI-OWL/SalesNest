'use client';

import { motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  BookOpen,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  fetchModuleAnalytics,
  patchModuleHealth,
  type ModuleAnalyticsPayload,
} from '@/features/hatch-admin/api';
import {
  getModulePerformanceStatus,
  MODULE_PERFORMANCE_SORT_OPTIONS,
  MODULE_PERFORMANCE_STATUS_LABELS,
  modulePassRatePct,
  sortModulePerformanceRows,
  type ModulePerformanceSort,
  type ModulePerformanceStatus,
} from '@/features/team/getModulePerformanceStatus';
import { cn } from '@/lib/utils';

export type ModuleFormat = 'live_sim' | 'async' | 'quiz' | 'milestone';

/** Manager override values accepted by the analytics health PATCH API. */
export type ModuleHealthOverride = 'on_track' | 'at_risk' | 'behind';

/** @deprecated Prefer ModuleHealthOverride — kept for API callers. */
export type ModuleHealthStatus = ModuleHealthOverride;

export type ModulePerformanceRow = {
  id: string;
  number: string;
  moduleTitle: string;
  format: ModuleFormat;
  /** Program / path label (tertiary under participation). */
  track: string;
  /** Hatch course id when known — used to group / filter the performance table. */
  courseId?: string | null;
  assignedCount: number;
  completedCount: number;
  passedCount: number;
  inProgressCount: number;
  /** Primary participation line, e.g. "12 reps assigned". */
  participationPrimary: string;
  /** Secondary line, e.g. "4 completed · 3 passed". */
  participationSecondary: string;
  moduleCode: string;
  /**
   * Due / requirement copy.
   * FLAG: heatmap has no due date — builders use "Ongoing" (replacing hardcoded "Rolling").
   */
  requirementLabel: string;
  /** Avg score among completed attempts with scores; null → show "0". */
  avgScore: number | null;
  /** Passed ÷ completed attempts; null when no completed attempts → show "0". */
  passRate: number | null;
  status: ModulePerformanceStatus;
};

export type ModulePerformanceTableProps = {
  title?: string;
  subtitle?: string;
  modules?: ModulePerformanceRow[];
  onStatusChange?: (moduleId: string, newStatus: ModuleHealthOverride) => void;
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
    assignedCount: 18,
    completedCount: 14,
    passedCount: 13,
    inProgressCount: 2,
    participationPrimary: '18 reps assigned',
    participationSecondary: '14 completed · 13 passed',
    moduleCode: 'MOD-DIS-01',
    requirementLabel: 'Ongoing',
    avgScore: 81,
    passRate: 93,
    status: 'on_track',
  },
  {
    id: 'demo-2',
    number: '02',
    moduleTitle: 'Objection handling lab',
    format: 'async',
    track: 'Enterprise AE ramp',
    assignedCount: 18,
    completedCount: 0,
    passedCount: 0,
    inProgressCount: 0,
    participationPrimary: '18 reps assigned',
    participationSecondary: '0 completed · 0 passed',
    moduleCode: 'MOD-OBJ-04',
    requirementLabel: 'Ongoing',
    avgScore: null,
    passRate: null,
    status: 'not_started',
  },
  {
    id: 'demo-3',
    number: '03',
    moduleTitle: 'Executive briefing sim',
    format: 'live_sim',
    track: 'Strategic accounts',
    assignedCount: 9,
    completedCount: 9,
    passedCount: 8,
    inProgressCount: 0,
    participationPrimary: '9 reps assigned',
    participationSecondary: '9 completed · 8 passed',
    moduleCode: 'MOD-EXE-02',
    requirementLabel: 'Ongoing',
    avgScore: 88,
    passRate: 89,
    status: 'completed',
  },
  {
    id: 'demo-4',
    number: '04',
    moduleTitle: 'Pricing & packaging quiz',
    format: 'quiz',
    track: 'Enterprise AE ramp',
    assignedCount: 18,
    completedCount: 10,
    passedCount: 4,
    inProgressCount: 3,
    participationPrimary: '18 reps assigned',
    participationSecondary: '10 completed · 4 passed',
    moduleCode: 'MOD-PRC-09',
    requirementLabel: 'Ongoing',
    avgScore: 48,
    passRate: 40,
    status: 'needs_coaching',
  },
  {
    id: 'demo-5',
    number: '05',
    moduleTitle: 'Negotiation milestone',
    format: 'milestone',
    track: 'Enterprise AE ramp',
    assignedCount: 12,
    completedCount: 5,
    passedCount: 3,
    inProgressCount: 4,
    participationPrimary: '12 reps assigned',
    participationSecondary: '5 completed · 3 passed',
    moduleCode: 'MOD-NEG-03',
    requirementLabel: 'Ongoing',
    avgScore: 62,
    passRate: 60,
    status: 'in_progress',
  },
];

function formatIcon(fmt: ModuleFormat) {
  const shell =
    'flex size-7 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]';
  switch (fmt) {
    case 'live_sim':
      return (
        <div className={shell} aria-hidden>
          <Mic className="size-3.5" strokeWidth={2} />
        </div>
      );
    case 'async':
      return (
        <div className={shell} aria-hidden>
          <BookOpen className="size-3.5" strokeWidth={2} />
        </div>
      );
    case 'quiz':
      return (
        <div className={shell} aria-hidden>
          <ClipboardCheck className="size-3.5" strokeWidth={2} />
        </div>
      );
    case 'milestone':
      return (
        <div className={shell} aria-hidden>
          <Sparkles className="size-3.5" strokeWidth={2} />
        </div>
      );
  }
}

const FORMAT_LABELS: Record<ModuleFormat, string> = {
  live_sim: 'Practice',
  async: 'Self paced',
  quiz: 'Knowledge check',
  milestone: 'Milestone',
};

function scoreBandLabel(pct: number | null): string {
  if (pct == null) return 'No score yet';
  if (pct >= 80) return 'Strong';
  if (pct >= 60) return 'Solid';
  if (pct >= 45) return 'Developing';
  return 'Needs lift';
}

/** Normalized 3-slice mix for cohort pulse (pass vs completion vs headroom). */
function cohortDonutSegments(
  completedPct: number,
  passPct: number | null,
): DonutChartSegment[] {
  let p = Math.min(100, Math.max(0, passPct ?? 0));
  let c = Math.min(100, Math.max(0, Math.round(completedPct)));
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
  onStatusChange: (moduleId: string, status: ModuleHealthOverride) => void;
};

const PANEL = 'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]';
const SECTION_LABEL =
  'text-sn-xs font-bold uppercase tracking-widest text-[color:var(--t2)]';

const ACTIVITY_CHIP: Record<string, string> = {
  simulation:
    'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
  coaching:
    'border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] text-[color:var(--blue)]',
  operations: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-200',
  system: 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)]',
};

function activityLabel(category: string): string {
  if (category === 'simulation') return 'Practice';
  if (category === 'coaching') return 'Coaching';
  if (category === 'operations') return 'Operations';
  return 'System';
}

/**
 * Map module analytics payload → table row.
 *
 * Pass rate must match the table: {@link modulePassRatePct}(passed, completed).
 * API `pass_rate` still divides by all assigned (includes unattempted) — ignore it.
 * API `passed_count` means completed completions (no score-based fail split). Prefer the
 * table row’s score-based passed/completed counts so modal and table stay in sync.
 */
function analyticsToRow(detail: ModuleAnalyticsPayload, fallback: ModulePerformanceRow): ModulePerformanceRow {
  const assigned = detail.rep_count;
  const inProgress = detail.in_progress_count;

  // Table aggregation already applied MODULE_PASS_SCORE_THRESHOLD to heatmap cells.
  const completed = fallback.completedCount;
  const passed = fallback.passedCount;
  const avgScore = fallback.avgScore;
  const passRate = modulePassRatePct(passed, completed);

  const requirementLabel =
    detail.target_date && detail.target_date !== 'Rolling' ? detail.target_date : 'Ongoing';

  const status = getModulePerformanceStatus({
    assignedCount: assigned,
    completedCount: completed,
    passedCount: passed,
    inProgressCount: inProgress,
    avgScore,
  });

  return {
    ...fallback,
    moduleTitle: detail.module_title,
    format: detail.format,
    track: detail.course_title,
    assignedCount: assigned,
    completedCount: completed,
    passedCount: passed,
    inProgressCount: inProgress,
    participationPrimary: `${assigned} rep${assigned === 1 ? '' : 's'} assigned`,
    participationSecondary: `${completed} completed · ${passed} passed`,
    moduleCode: detail.module_code,
    requirementLabel,
    avgScore,
    passRate,
    status,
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
  const [healthOverride, setHealthOverride] = useState<ModuleHealthOverride | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const res = await fetchModuleAnalytics(m.id, rangeDays);
    if (res.error || !res.data) {
      setLoadError(res.error ?? 'Could not load module analytics');
      setDetail(null);
    } else {
      setDetail(res.data);
      if (res.data.health_status_source === 'manual') {
        setHealthOverride(res.data.health_status);
      }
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

  const passPct = view.passRate;
  const reps = view.assignedCount;
  const completedPct =
    view.assignedCount > 0
      ? Math.round((view.completedCount / view.assignedCount) * 100)
      : 0;
  const band = scoreBandLabel(view.avgScore);
  const cohortSegments = useMemo(
    () => cohortDonutSegments(completedPct, passPct),
    [completedPct, passPct],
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

  const persistHealth = async (status: ModuleHealthOverride) => {
    onStatusChange(m.id, status);
    setHealthSaving(true);
    const res = await patchModuleHealth(m.id, status);
    if (!res.error) {
      setHealthOverride(status);
      if (detail) {
        setDetail({ ...detail, health_status: status, health_status_source: 'manual' });
      }
    }
    setHealthSaving(false);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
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
                {detail?.health_status_source === 'manual' || healthOverride ? (
                  <span className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-medium text-[color:var(--t2)]">
                    Manager set
                  </span>
                ) : null}
              </div>
              <DialogTitle className="mt-1.5 text-left text-lg font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-xl">
                {view.moduleTitle}
              </DialogTitle>
              <DialogDescription className="mt-1.5 text-left text-sn-xs leading-relaxed text-[color:var(--t2)]">
                <span className="font-medium text-[color:var(--t1)]">{view.track}</span>
                <span className="mx-1.5 text-[color:var(--t3)]">·</span>
                {view.participationPrimary}
                <span className="mx-1.5 text-[color:var(--t3)]">·</span>
                {view.participationSecondary}
              </DialogDescription>
            </div>
          </div>

          <div role="toolbar" aria-label="Module health actions" className="flex flex-wrap gap-1.5">
            {healthOverride !== 'on_track' ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={healthSaving || loading}
                className="h-8 border-emerald-500/35 bg-emerald-500/10 px-2.5 text-sn-xs text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
                onClick={() => void persistHealth('on_track')}
              >
                <Play className="size-3.5" />
                On track
              </Button>
            ) : null}
            {healthOverride !== 'at_risk' ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={healthSaving || loading}
                className="h-8 border-amber-500/35 bg-amber-500/10 px-2.5 text-sn-xs text-amber-800 hover:bg-amber-500/15 dark:text-amber-200"
                onClick={() => void persistHealth('at_risk')}
              >
                <Pause className="size-3.5" />
                At risk
              </Button>
            ) : null}
            {healthOverride !== 'behind' ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={healthSaving || loading}
                className="h-8 border-rose-500/35 bg-rose-500/10 px-2.5 text-sn-xs text-rose-800 hover:bg-rose-500/15 dark:text-rose-200"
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
              className="h-8 border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 text-sn-xs text-[color:var(--t2)] hover:text-[color:var(--t1)]"
              onClick={() => void loadDetail()}
            >
              <RotateCcw className={cn('size-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </DialogHeader>
      </div>

      <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6 sm:py-6">
        {loading && !detail ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 text-[color:var(--t2)]">
            <Loader2 className="size-6 animate-spin text-[color:var(--blue)]" aria-hidden />
            <p className="text-sn-sm">Loading module analytics…</p>
          </div>
        ) : loadError && !detail ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 px-4 py-8 text-center">
            <p className="text-sn-sm font-medium text-rose-700 dark:text-rose-300">{loadError}</p>
            <Button type="button" size="sm" variant="outline" className="mt-4" onClick={() => void loadDetail()}>
              Try again
            </Button>
          </div>
        ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            {[
              { label: 'Module ID', value: view.moduleCode, mono: true },
              { label: 'Format', value: FORMAT_LABELS[view.format] },
              { label: 'Requirement', value: view.requirementLabel, icon: CalendarClock },
              {
                label: 'Average score',
                value: view.avgScore != null ? `${Math.round(view.avgScore)}%` : '0',
                accent: true,
              },
            ].map((item) => (
              <div key={item.label} className={cn(PANEL, 'px-3 py-3 sm:px-3.5 sm:py-3.5')}>
                <p className={SECTION_LABEL}>{item.label}</p>
                <p
                  className={cn(
                    'mt-1.5 flex items-start gap-1.5 text-sn-sm font-semibold leading-snug text-[color:var(--t1)]',
                    item.mono && 'font-mono text-sn-xs',
                    item.accent && 'text-[color:var(--blue)] tabular-nums',
                  )}
                >
                  {item.icon ? <item.icon className="mt-0.5 size-3.5 shrink-0 text-[color:var(--t2)]" aria-hidden /> : null}
                  <span className="min-w-0">{item.value}</span>
                </p>
              </div>
            ))}
          </div>

          <div className={cn(PANEL, 'p-4 sm:p-5')}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sn-sm font-semibold text-[color:var(--t1)]">
                <Users className="size-4 text-[color:var(--blue)]" strokeWidth={2} aria-hidden />
                Team pulse
              </h3>
              <span className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 py-0.5 text-sn-xs font-semibold text-[color:var(--t2)]">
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
                        {reps || ''}
                      </span>
                      <span className="mt-1 text-sn-xs font-medium uppercase tracking-wider text-[color:var(--t2)]">
                        reps
                      </span>
                    </div>
                  }
                />
              </div>
              <div className="grid min-w-0 flex-1 grid-cols-3 gap-2">
                {[
                  { label: 'Pass rate', value: passPct != null ? `${passPct}%` : '0' },
                  { label: 'Completed', value: `${view.completedCount}` },
                  {
                    label: 'Status',
                    value: MODULE_PERFORMANCE_STATUS_LABELS[view.status],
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
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className={cn(PANEL, 'p-4 sm:p-5')}>
              <h3 className="mb-3 flex items-center gap-2 text-sn-sm font-semibold text-[color:var(--t1)]">
                <TrendingUp className="size-4 text-[color:var(--blue)]" strokeWidth={2} aria-hidden />
                Score trend
              </h3>
              <div className="flex min-h-[80px] items-end justify-between gap-1.5 px-1 pb-1">
                {trendPts.length === 0 ? (
                  <p className="w-full py-6 text-center text-sn-xs text-[color:var(--t2)]">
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
              <h3 className="mb-3 flex items-center gap-2 text-sn-sm font-semibold text-[color:var(--t1)]">
                <Target className="size-4 text-[color:var(--blue)]" strokeWidth={2} aria-hidden />
                Coaching focus
              </h3>
              <ul className="space-y-2 text-sn-xs leading-relaxed text-[color:var(--t2)]">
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

          <div className={cn(PANEL, 'overflow-hidden')}>
            <div className="flex flex-col gap-2 border-b border-[color:var(--line)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <h3 className="flex items-center gap-2 text-sn-sm font-semibold text-[color:var(--t1)]">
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
                  className="h-8 border-[color:var(--line2)] bg-[color:var(--s3)] pl-8 text-sn-xs text-[color:var(--t1)] placeholder:text-[color:var(--t2)]"
                  aria-label="Filter activity feed"
                />
              </div>
            </div>
            <div className="max-h-[200px] overflow-y-auto overscroll-contain p-2 sm:p-3">
              {activityFiltered.length === 0 ? (
                <p className="py-8 text-center text-sn-xs text-[color:var(--t2)]">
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
                          <p className="text-sn-xs leading-snug text-[color:var(--t1)]">{row.b}</p>
                          {row.when ? (
                            <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">{row.when}</p>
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

function avgScoreDisplay(score: number | null) {
  if (score == null) {
    return (
      <span className="text-xs font-medium tabular-nums text-[color:var(--t3)]" title="No valid attempts yet">
        —
      </span>
    );
  }
  return (
    <span className="text-xs font-semibold tabular-nums text-[color:var(--t1)] sm:text-sm">
      {Math.round(Math.min(100, Math.max(0, score)))}%
    </span>
  );
}

function passRateDisplay(rate: number | null) {
  if (rate == null) {
    return <span className="text-xs font-medium tabular-nums text-[color:var(--t3)]">0</span>;
  }
  return <span className="text-xs font-semibold tabular-nums text-[color:var(--t1)]">{rate}%</span>;
}

function statusBadge(status: ModulePerformanceStatus) {
  const label = MODULE_PERFORMANCE_STATUS_LABELS[status];
  switch (status) {
    case 'on_track':
    case 'completed':
      return (
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-sn-xs font-medium text-emerald-600 dark:text-emerald-400">
          {label}
        </span>
      );
    case 'needs_coaching':
      return (
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 text-sn-xs font-medium text-rose-700 dark:text-rose-300">
          {label}
        </span>
      );
    case 'in_progress':
      return (
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-sn-xs font-medium text-amber-700 dark:text-amber-300">
          {label}
        </span>
      );
    case 'not_started':
    default:
      return (
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-[color:var(--line2)] bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-medium text-[color:var(--t2)]">
          {label}
        </span>
      );
  }
}

/**
 * Workspace “module performance” surface — same interaction pattern as the server-management reference,
 * with sales-training semantics, workspace tokens, and lucide visuals (no OS / flag artwork).
 *
 * No hover “Click for module summary” overlay — rows open the modal via click / keyboard only.
 */
const MODULE_PAGE_SIZE = 8;

export function ModulePerformanceTable({
  title = 'Module performance',
  subtitle = 'Compare participation, pass rates, and scores to identify coaching opportunities.',
  modules: initialModules = DEFAULT_MODULES,
  onStatusChange,
  className,
  bare = false,
  rangeDays = 30,
}: ModulePerformanceTableProps) {
  const resolvedInitial = initialModules ?? DEFAULT_MODULES;
  const [modules, setModules] = useState<ModulePerformanceRow[]>(resolvedInitial);
  const [selected, setSelected] = useState<ModulePerformanceRow | null>(null);
  const [sort, setSort] = useState<ModulePerformanceSort>('training_order');
  const [courseFilter, setCourseFilter] = useState('all');
  const [page, setPage] = useState(0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    setModules(initialModules ?? DEFAULT_MODULES);
  }, [initialModules]);

  useEffect(() => {
    setPage(0);
  }, [courseFilter, sort, modules.length]);

  const courseOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const m of modules) {
      const id = m.courseId || m.track || 'program';
      if (!seen.has(id)) seen.set(id, m.track || 'Program');
    }
    return [...seen.entries()].map(([id, title]) => ({ id, title }));
  }, [modules]);

  const filteredModules = useMemo(() => {
    if (courseFilter === 'all') return modules;
    return modules.filter((m) => (m.courseId || m.track || 'program') === courseFilter);
  }, [modules, courseFilter]);

  const sortedModules = useMemo(
    () => sortModulePerformanceRows(filteredModules, sort),
    [filteredModules, sort],
  );

  const pageCount = Math.max(1, Math.ceil(sortedModules.length / MODULE_PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pagedModules = useMemo(() => {
    const start = safePage * MODULE_PAGE_SIZE;
    return sortedModules.slice(start, start + MODULE_PAGE_SIZE);
  }, [sortedModules, safePage]);

  const groupedForTrainingOrder = useMemo(() => {
    if (sort !== 'training_order' || courseFilter !== 'all' || courseOptions.length < 2) {
      return null;
    }
    const groups: { id: string; title: string; rows: ModulePerformanceRow[] }[] = [];
    const index = new Map<string, number>();
    for (const m of pagedModules) {
      const id = m.courseId || m.track || 'program';
      const title = m.track || 'Program';
      let gi = index.get(id);
      if (gi == null) {
        gi = groups.length;
        index.set(id, gi);
        groups.push({ id, title, rows: [] });
      }
      groups[gi]!.rows.push(m);
    }
    return groups;
  }, [pagedModules, sort, courseFilter, courseOptions.length]);

  const handleStatusChange = (moduleId: string, _newStatus: ModuleHealthOverride) => {
    onStatusChange?.(moduleId, _newStatus);
    // Table status stays derived from attempts/scores; manager override is modal/API only.
  };

  useEffect(() => {
    if (!selected) return;
    const next = modules.find((m) => m.id === selected.id);
    if (next) setSelected(next);
  }, [modules, selected]);

  const counts = useMemo(() => {
    const tally: Record<ModulePerformanceStatus, number> = {
      not_started: 0,
      in_progress: 0,
      on_track: 0,
      needs_coaching: 0,
      completed: 0,
    };
    for (const m of modules) tally[m.status] += 1;
    return tally;
  }, [modules]);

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

  const sortControl = (
    <div className="flex flex-wrap items-center gap-2">
      {courseOptions.length > 1 ? (
        <Select value={courseFilter} onValueChange={setCourseFilter}>
          <SelectTrigger
            size="sm"
            className="h-7 min-w-[9.5rem] border-[color:var(--line2)] bg-[color:var(--s2)] text-sn-xs text-[color:var(--t1)]"
            aria-label="Filter by course"
          >
            <SelectValue placeholder="All courses" />
          </SelectTrigger>
          <SelectContent className="border-[color:var(--line2)] bg-[color:var(--s2)]">
            <SelectItem value="all">All courses</SelectItem>
            {courseOptions.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      <Select value={sort} onValueChange={(v) => setSort(v as ModulePerformanceSort)}>
        <SelectTrigger
          size="sm"
          className="h-7 min-w-[9.5rem] border-[color:var(--line2)] bg-[color:var(--s2)] text-sn-xs text-[color:var(--t1)]"
          aria-label="Sort modules"
        >
          <SelectValue placeholder="Sort" />
        </SelectTrigger>
        <SelectContent className="border-[color:var(--line2)] bg-[color:var(--s2)]">
          {MODULE_PERFORMANCE_SORT_OPTIONS.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  const listScroll = (
    <div
      className={cn(
        'overflow-x-hidden',
        bare ? 'px-0 py-0' : 'min-h-0 flex-1 overflow-y-auto px-2 py-2 sm:px-3',
      )}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 pb-0.5">
          <p className="text-sn-xs text-[color:var(--t3)]">
            {sortedModules.length} module{sortedModules.length === 1 ? '' : 's'}
            {sortedModules.length > MODULE_PAGE_SIZE
              ? ` · showing ${safePage * MODULE_PAGE_SIZE + 1}–${Math.min(
                  (safePage + 1) * MODULE_PAGE_SIZE,
                  sortedModules.length,
                )}`
              : null}
          </p>
          {sortControl}
        </div>

        <div className="hidden grid-cols-12 gap-x-3 rounded-md border border-[color:var(--line2)] bg-[color:var(--s1)] px-2.5 py-2 text-sn-xs font-medium text-[color:var(--t2)] sm:grid">
          <div className="col-span-1">#</div>
          <div className="col-span-3">Module</div>
          <div className="col-span-3">Participation</div>
          <div className="col-span-1">Pass rate</div>
          <div className="col-span-1">Score</div>
          <div className="col-span-1">Requirement</div>
          <div className="col-span-2 text-right">Status</div>
        </div>

        <motion.div
          className="space-y-1"
          variants={{ visible: { transition: { staggerChildren: 0.04, delayChildren: 0.02 } } }}
          initial="hidden"
          animate="visible"
          key={`module-page-${safePage}`}
        >
          {(groupedForTrainingOrder ?? [{ id: 'flat', title: '', rows: pagedModules }]).map((group) => (
            <div key={group.id} className="space-y-1">
              {group.title ? (
                <p className="px-1 pt-2 text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)] first:pt-0">
                  {group.title}
                </p>
              ) : null}
              {group.rows.map((m) => (
            <motion.div
              key={m.id}
              variants={rowVariants}
              role="button"
              tabIndex={0}
              aria-label={`${m.moduleTitle}. Open module summary.`}
              className={cn(
                'group relative cursor-pointer rounded-md border border-[color:var(--line2)] shadow-sm transition-[border-color,background-color,box-shadow] duration-200 ease-out hover:border-[color:var(--bb)] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2',
                bare
                  ? 'bg-[color:var(--s1)] hover:bg-[color:color-mix(in_oklab,var(--s3)_55%,var(--s1)_45%)] focus-visible:ring-offset-[color:var(--bg)]'
                  : 'bg-[color:var(--s1)] hover:bg-[color:var(--s3)] focus-visible:ring-offset-[color:var(--s3)]',
              )}
              onClick={() => setSelected(m)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelected(m);
                }
              }}
            >
              <div className="relative rounded-[inherit] px-2.5 py-1.5 sm:px-2.5 sm:py-1.5">
                <div className="relative grid grid-cols-1 gap-1.5 sm:grid-cols-12 sm:items-center sm:gap-x-3 sm:gap-y-0">
                  <div className="flex items-center justify-between gap-2 sm:col-span-1 sm:block">
                    <span className="text-lg font-bold tabular-nums leading-none text-[color:var(--t3)] sm:text-xl">
                      {m.number}
                    </span>
                    <span className="text-sn-xs uppercase tracking-wider text-[color:var(--t3)] sm:hidden">Module</span>
                  </div>
                  <div className="flex min-w-0 items-center gap-2 sm:col-span-3">
                    {formatIcon(m.format)}
                    <span className="truncate text-sn-sm font-semibold leading-tight text-[color:var(--t1)]">
                      {m.moduleTitle}
                    </span>
                  </div>
                  <div className="min-w-0 space-y-0.5 sm:col-span-3">
                    <p className="truncate text-sn-xs font-medium leading-5 text-[color:var(--t1)]">
                      {m.participationPrimary}
                    </p>
                    <p className="truncate text-sn-xs leading-5 text-[color:var(--t2)]">
                      {m.participationSecondary}
                    </p>
                  </div>
                  <div className="sm:col-span-1">{passRateDisplay(m.passRate)}</div>
                  <div className="min-w-0 sm:col-span-1">{avgScoreDisplay(m.avgScore)}</div>
                  <div className="truncate text-xs text-[color:var(--t2)] sm:col-span-1">{m.requirementLabel}</div>
                  <div className="flex min-w-0 items-center justify-end gap-1 sm:col-span-2">
                    {statusBadge(m.status)}
                    <ChevronRight
                      className="size-3.5 shrink-0 text-[color:var(--t3)] opacity-60 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                      strokeWidth={2}
                      aria-hidden
                    />
                  </div>
                </div>
              </div>
            </motion.div>
              ))}
            </div>
          ))}
        </motion.div>

        {sortedModules.length > MODULE_PAGE_SIZE ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--line2)] px-0.5 pt-2">
            <p className="text-sn-xs text-[color:var(--t3)]">
              Page {safePage + 1} of {pageCount}
            </p>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1 border-[color:var(--line2)] bg-[color:var(--s1)] px-2 text-sn-xs"
                disabled={safePage <= 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                aria-label="Previous modules page"
              >
                <ChevronLeft className="size-3.5" aria-hidden />
                Prev
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1 border-[color:var(--line2)] bg-[color:var(--s1)] px-2 text-sn-xs"
                disabled={safePage >= pageCount - 1}
                onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                aria-label="Next modules page"
              >
                Next
                <ChevronRight className="size-3.5" aria-hidden />
              </Button>
            </div>
          </div>
        ) : null}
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
          <p className="mt-1 max-w-[52ch] text-sn-xs leading-relaxed text-[color:var(--t2)]">{subtitle}</p>
        </div>
        <p className="text-right text-sn-xs tabular-nums text-[color:var(--t2)]">
          <span className="text-[color:var(--t1)]">{counts.on_track + counts.completed}</span> on track ·{' '}
          <span className="text-[color:var(--t1)]">{counts.needs_coaching}</span> need coaching ·{' '}
          <span className="text-[color:var(--t1)]">{counts.not_started}</span> not started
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
