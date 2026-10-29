'use client';

import {
  Activity,
  AlertCircle,
  BookOpen,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  ClipboardCheck,
  Clock,
  Layers,
  Loader2,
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
  APP_FILTER_SELECT_CONTENT,
  APP_FILTER_SELECT_ITEM,
  APP_FILTER_SELECT_TRIGGER,
  WORKSPACE_KPI_ICON_SHELL,
} from '@/components/hatch/hatchUiTokens';
import {
  fetchModuleAnalytics,
  fetchRepDetailedProgress,
  patchModuleHealth,
  type HatchRepDetailedProgressPayload,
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

/** One rep's rollup across their assigned modules — for the "By rep" report-card view. */
export type RepPerformanceRow = {
  id: string;
  name: string;
  courseId?: string | null;
  track: string;
  totalModules: number;
  completedModules: number;
  passedModules: number;
  inProgressModules: number;
  avgScore: number | null;
  passRate: number | null;
  status: ModulePerformanceStatus;
  modules: {
    moduleId: string;
    moduleTitle: string;
    orderIndex: number;
    status: 'passed' | 'in_progress' | 'not_started';
    score: number | null;
    format?: ModuleFormat;
  }[];
};

export type ModulePerformanceTableProps = {
  title?: string;
  subtitle?: string;
  modules?: ModulePerformanceRow[];
  /** Per-rep rollup for the "By rep" view toggle — omit to hide that view entirely. */
  repRows?: RepPerformanceRow[];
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

const FORMAT_ICON: Record<
  ModuleFormat,
  { Icon: typeof Mic; tone: string }
> = {
  live_sim: { Icon: Mic, tone: WORKSPACE_KPI_ICON_SHELL.sky },
  async: { Icon: BookOpen, tone: WORKSPACE_KPI_ICON_SHELL.violet },
  quiz: { Icon: ClipboardCheck, tone: WORKSPACE_KPI_ICON_SHELL.amber },
  milestone: { Icon: Sparkles, tone: WORKSPACE_KPI_ICON_SHELL.emerald },
};

function formatIcon(fmt: ModuleFormat) {
  const { Icon, tone } = FORMAT_ICON[fmt];
  return (
    <div
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset',
        tone,
      )}
      aria-hidden
    >
      <Icon className="size-3.5" strokeWidth={2} />
    </div>
  );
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

  const formatMeta = FORMAT_ICON[view.format];
  const FormatIcon = formatMeta.Icon;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="relative shrink-0 border-b border-[color:var(--line2)] bg-[color:var(--s2)] px-5 pb-4 pt-5 sm:px-6 sm:pb-5 sm:pt-6">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[color:color-mix(in_oklab,var(--blue)_55%,transparent)] to-transparent"
          aria-hidden
        />
        <DialogHeader className="space-y-3 text-left">
          <div className="flex items-start gap-3 pr-8 sm:pr-10">
            <div
              className={cn(
                'flex size-11 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
                formatMeta.tone,
              )}
              aria-hidden
            >
              <FormatIcon className="size-5" strokeWidth={2} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={SECTION_LABEL}>Module {view.number}</span>
                <span className="text-sn-xs font-medium text-[color:var(--t3)]">
                  {FORMAT_LABELS[view.format]}
                </span>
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

function scoreTone(pct: number): string {
  if (pct >= 80) return 'text-emerald-700 dark:text-emerald-400';
  if (pct >= 60) return 'text-amber-700 dark:text-amber-400';
  return 'text-rose-700 dark:text-rose-400';
}

function avgScoreDisplay(score: number | null) {
  if (score == null) {
    return (
      <span className="text-sn-sm font-medium tabular-nums text-[color:var(--t3)]" title="No scored attempts yet">
        —
      </span>
    );
  }
  const n = Math.round(Math.min(100, Math.max(0, score)));
  return (
    <span className={cn('text-sn-sm font-semibold tabular-nums', scoreTone(n))}>{n}%</span>
  );
}

function passRateDisplay(rate: number | null) {
  if (rate == null) {
    return <span className="text-sn-sm font-medium tabular-nums text-[color:var(--t3)]">0%</span>;
  }
  return (
    <span className={cn('text-sn-sm font-semibold tabular-nums', scoreTone(rate))}>{rate}%</span>
  );
}

function statusBadge(status: ModulePerformanceStatus) {
  const label = MODULE_PERFORMANCE_STATUS_LABELS[status];
  const base =
    'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-sn-xs font-medium ring-1 ring-inset';
  switch (status) {
    case 'completed':
      return (
        <span className={cn(base, 'bg-sky-500/10 text-sky-700 ring-sky-500/25 dark:text-sky-300')}>
          <Check className="size-3" strokeWidth={2.5} aria-hidden />
          {label}
        </span>
      );
    case 'on_track':
      return (
        <span className={cn(base, 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-400')}>
          <Check className="size-3" strokeWidth={2.5} aria-hidden />
          {label}
        </span>
      );
    case 'needs_coaching':
      return (
        <span className={cn(base, 'bg-rose-500/10 text-rose-700 ring-rose-500/25 dark:text-rose-300')}>
          <AlertCircle className="size-3" strokeWidth={2.25} aria-hidden />
          {label}
        </span>
      );
    case 'in_progress':
      return (
        <span className={cn(base, 'bg-amber-500/10 text-amber-800 ring-amber-500/30 dark:text-amber-300')}>
          <Clock className="size-3" strokeWidth={2.25} aria-hidden />
          {label}
        </span>
      );
    case 'not_started':
    default:
      return (
        <span className={cn(base, 'bg-[color:var(--s3)] text-[color:var(--t2)] ring-[color:var(--line2)]')}>
          <CircleDashed className="size-3" strokeWidth={2.25} aria-hidden />
          {label}
        </span>
      );
  }
}

function formatRepDate(iso: string | null | undefined): string {
  if (!iso) return '0';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '0';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * Rep report-card drill-down — opened from a "By rep" row.
 * Per-module started/completed timestamps aren't in the heatmap the table is built from,
 * so this fetches the rep's detailed progress on open (same lazy pattern as module drill-down).
 */
function RepDetailBody({ rep }: { rep: RepPerformanceRow }) {
  const [detail, setDetail] = useState<HatchRepDetailedProgressPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const res = await fetchRepDetailedProgress(rep.id);
    if (res.error || !res.data) {
      setLoadError(res.error ?? 'Could not load rep progress');
      setDetail(null);
    } else {
      setDetail(res.data);
    }
    setLoading(false);
  }, [rep.id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const completion = Math.round(
    detail?.progress_percent ?? (rep.totalModules ? (rep.completedModules / rep.totalModules) * 100 : 0),
  );
  const modules = detail?.modules?.length
    ? [...detail.modules].sort((a, b) => a.order_index - b.order_index)
    : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="relative shrink-0 border-b border-[color:var(--line2)] bg-[color:var(--s2)] px-5 pb-4 pt-5 sm:px-6 sm:pb-5 sm:pt-6">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[color:color-mix(in_oklab,var(--blue)_55%,transparent)] to-transparent"
          aria-hidden
        />
        <DialogHeader className="space-y-3 text-left">
          <div className="flex items-start gap-3 pr-8 sm:pr-10">
            <div
              className={cn(
                'flex size-11 shrink-0 items-center justify-center rounded-xl text-sn-sm font-bold tracking-wide ring-1 ring-inset',
                WORKSPACE_KPI_ICON_SHELL.blue,
              )}
              aria-hidden
            >
              {rep.name
                .split(' ')
                .map((p) => p[0])
                .filter(Boolean)
                .slice(0, 2)
                .join('')
                .toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sn-xs font-bold uppercase tracking-widest text-[color:var(--t2)]">
                  Rep report card
                </span>
                {statusBadge(rep.status)}
              </div>
              <DialogTitle className="mt-1.5 text-left text-lg font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-xl">
                {rep.name}
              </DialogTitle>
              <DialogDescription className="mt-1.5 text-left text-sn-xs leading-relaxed text-[color:var(--t2)]">
                <span className="font-medium text-[color:var(--t1)]">{rep.track}</span>
                <span className="mx-1.5 text-[color:var(--t3)]">·</span>
                {rep.completedModules}/{rep.totalModules} modules complete
                {detail?.enrolled_at ? (
                  <>
                    <span className="mx-1.5 text-[color:var(--t3)]">·</span>
                    Enrolled {formatRepDate(detail.enrolled_at)}
                  </>
                ) : null}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>
      </div>

      <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6 sm:py-6">
        {loading && !detail ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 text-[color:var(--t2)]">
            <Loader2 className="size-6 animate-spin text-[color:var(--blue)]" aria-hidden />
            <p className="text-sn-sm">Loading rep progress…</p>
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
                { label: 'Completion', value: `${completion}%`, accent: true },
                { label: 'Avg score', value: rep.avgScore != null ? `${rep.avgScore}%` : '0' },
                { label: 'Pass rate', value: rep.passRate != null ? `${rep.passRate}%` : '0' },
                {
                  label: 'Last active',
                  value: formatRepDate(detail?.completed_at ?? detail?.started_at ?? detail?.enrolled_at),
                  icon: CalendarClock,
                },
              ].map((item) => (
                <div key={item.label} className={cn(PANEL, 'px-3 py-3 sm:px-3.5 sm:py-3.5')}>
                  <p className={SECTION_LABEL}>{item.label}</p>
                  <p
                    className={cn(
                      'mt-1.5 flex items-start gap-1.5 text-sn-sm font-semibold leading-snug text-[color:var(--t1)]',
                      item.accent && 'text-[color:var(--blue)] tabular-nums',
                    )}
                  >
                    {item.icon ? <item.icon className="mt-0.5 size-3.5 shrink-0 text-[color:var(--t2)]" aria-hidden /> : null}
                    <span className="min-w-0">{item.value}</span>
                  </p>
                </div>
              ))}
            </div>

            <div className={cn(PANEL, 'overflow-hidden')}>
              <div className="flex items-center gap-2 border-b border-[color:var(--line)] px-4 py-3 sm:px-5">
                <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">Modules &amp; timeframe</h3>
              </div>
              {!modules ? (
                <p className="px-5 py-8 text-center text-sn-xs text-[color:var(--t2)]">
                  No module history yet for this rep.
                </p>
              ) : (
                <ul className="divide-y divide-[color:var(--line2)]">
                  {modules.map((m) => {
                    const score =
                      m.milestone_call_score ?? m.assessment_quiz_score ?? null;
                    const lagging =
                      m.status !== 'completed' &&
                      (score != null ? score < 60 : false);
                    const perfStatus =
                      m.status === 'completed'
                        ? 'completed'
                        : m.status === 'in_progress'
                          ? 'in_progress'
                          : 'not_started';
                    return (
                      <li key={m.module_id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">
                            {m.module_title}
                          </p>
                          <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">
                            {m.started_at ? `Started ${formatRepDate(m.started_at)}` : 'Not started'}
                            {m.completed_at ? ` · Completed ${formatRepDate(m.completed_at)}` : ''}
                            {lagging ? (
                              <span className="ml-1.5 font-semibold text-[color:var(--a)]">· Lagging</span>
                            ) : null}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {score != null ? avgScoreDisplay(score) : null}
                          {statusBadge(perfStatus)}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Workspace “module performance” surface — same interaction pattern as the server-management reference,
 * with sales-training semantics, workspace tokens, and lucide visuals (no OS / flag artwork).
 *
 * No hover “Click for module summary” overlay — rows open the modal via click / keyboard only.
 */

/** Rep-performance analog of {@link NEEDS_ATTENTION_STATUS_RANK} — kept local since it's rep-only. */
const REP_NEEDS_ATTENTION_RANK: Record<ModulePerformanceStatus, number> = {
  needs_coaching: 0,
  in_progress: 1,
  not_started: 2,
  on_track: 3,
  completed: 4,
};

function sortRepPerformanceRows(rows: RepPerformanceRow[], sort: ModulePerformanceSort): RepPerformanceRow[] {
  const next = [...rows];
  if (sort === 'training_order') {
    next.sort((a, b) => a.name.localeCompare(b.name));
    return next;
  }
  next.sort((a, b) => {
    const rankDiff = REP_NEEDS_ATTENTION_RANK[a.status] - REP_NEEDS_ATTENTION_RANK[b.status];
    if (rankDiff !== 0) return rankDiff;
    const pa = a.passRate;
    const pb = b.passRate;
    if (pa != null && pb != null && pa !== pb) return pa - pb;
    if (pa == null && pb != null) return 1;
    if (pa != null && pb == null) return -1;
    const sa = a.avgScore;
    const sb = b.avgScore;
    if (sa != null && sb != null && sa !== sb) return sa - sb;
    if (sa == null && sb != null) return 1;
    if (sa != null && sb == null) return -1;
    return a.name.localeCompare(b.name);
  });
  return next;
}

function TablePanelSearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative w-full max-w-[220px]">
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

type ModulePerformanceView = 'modules' | 'reps';

function ViewToggle({
  view,
  onChange,
}: {
  view: ModulePerformanceView;
  onChange: (v: ModulePerformanceView) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Module performance view"
      className="flex shrink-0 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] p-1"
    >
      {([
        ['modules', 'By module'],
        ['reps', 'By rep'],
      ] as const).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={view === id}
          onClick={() => onChange(id)}
          className={cn(
            'rounded-full px-3.5 py-1.5 text-[11px] font-semibold transition-colors',
            view === id
              ? 'bg-[color:var(--blue)] text-white shadow-sm'
              : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Shared initials chip for the rep column — same chrome as {@link RepDetailBody}'s avatar. */
function repInitials(name: string): string {
  return name
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

const TH = 'px-4 py-2.5 text-left text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]';
const TD = 'px-4 py-3 align-top';

/** Rows per page — the table is scoped to one course at a time, so this rarely needs more than a page or two. */
const PAGE_SIZE = 8;

export function ModulePerformanceTable({
  title = 'Module performance',
  subtitle = 'Compare participation, pass rates, and scores to identify coaching opportunities.',
  modules: initialModules = DEFAULT_MODULES,
  repRows,
  onStatusChange,
  className,
  bare = false,
  rangeDays = 30,
}: ModulePerformanceTableProps) {
  const resolvedInitial = initialModules ?? DEFAULT_MODULES;
  const [modules, setModules] = useState<ModulePerformanceRow[]>(resolvedInitial);
  const [selected, setSelected] = useState<ModulePerformanceRow | null>(null);
  const [selectedRep, setSelectedRep] = useState<RepPerformanceRow | null>(null);
  const [sort, setSort] = useState<ModulePerformanceSort>('training_order');
  // Seeded from the initial modules so the table shows a course on first paint
  // instead of flashing empty for a render while the effect below picks one.
  const [courseFilter, setCourseFilter] = useState(() =>
    resolvedInitial[0] ? resolvedInitial[0].courseId || resolvedInitial[0].track || 'program' : '',
  );
  const [search, setSearch] = useState('');
  const [view, setView] = useState<ModulePerformanceView>('modules');
  const [page, setPage] = useState(1);
  const hasRepView = Boolean(repRows?.length);

  useEffect(() => {
    setModules(initialModules ?? DEFAULT_MODULES);
  }, [initialModules]);

  useEffect(() => {
    if (!hasRepView && view === 'reps') setView('modules');
  }, [hasRepView, view]);

  const courseOptions = useMemo(() => {
    const seen = new Map<string, string>();
    const source = view === 'reps' ? (repRows ?? []) : modules;
    for (const m of source) {
      const id = m.courseId || m.track || 'program';
      if (!seen.has(id)) seen.set(id, m.track || 'Program');
    }
    return [...seen.entries()].map(([id, courseTitle]) => ({ id, title: courseTitle }));
  }, [modules, repRows, view]);

  // The table is always scoped to one course — default to the first one, and
  // re-pick if the current selection disappears (e.g. switching to the rep view).
  useEffect(() => {
    if (courseOptions.length === 0) {
      if (courseFilter) setCourseFilter('');
      return;
    }
    if (!courseOptions.some((c) => c.id === courseFilter)) {
      setCourseFilter(courseOptions[0]!.id);
    }
  }, [courseOptions, courseFilter]);

  const q = search.trim().toLowerCase();

  const filteredModules = useMemo(() => {
    if (!courseFilter) return [];
    let rows = modules.filter((m) => (m.courseId || m.track || 'program') === courseFilter);
    if (q) rows = rows.filter((m) => m.moduleTitle.toLowerCase().includes(q));
    return rows;
  }, [modules, courseFilter, q]);

  const sortedModules = useMemo(
    () => sortModulePerformanceRows(filteredModules, sort),
    [filteredModules, sort],
  );

  const filteredReps = useMemo(() => {
    if (!courseFilter) return [];
    let rows = (repRows ?? []).filter((r) => (r.courseId || r.track || 'program') === courseFilter);
    if (q) rows = rows.filter((r) => r.name.toLowerCase().includes(q));
    return rows;
  }, [repRows, courseFilter, q]);

  const sortedReps = useMemo(() => sortRepPerformanceRows(filteredReps, sort), [filteredReps, sort]);

  const activeCount = view === 'reps' ? sortedReps.length : sortedModules.length;
  const pageCount = Math.max(1, Math.ceil(activeCount / PAGE_SIZE));

  useEffect(() => {
    setPage(1);
  }, [courseFilter, q, sort, view]);

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const pagedModules = useMemo(
    () => sortedModules.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [sortedModules, page],
  );
  const pagedReps = useMemo(
    () => sortedReps.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [sortedReps, page],
  );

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
    for (const m of filteredModules) tally[m.status] += 1;
    return tally;
  }, [filteredModules]);

  const dialogContentClass = cn(
    'flex max-h-[min(90vh,880px)] w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden rounded-2xl border-[color:var(--line2)] bg-[color:var(--s3)] p-0 text-[color:var(--t1)] shadow-[0_24px_80px_rgba(0,0,0,0.45)]',
    '!max-w-[min(96vw,720px)] sm:!max-w-[min(96vw,800px)]',
    'top-[50%] !translate-y-[-50%]',
    '[&_[data-slot=dialog-close]]:top-4 [&_[data-slot=dialog-close]]:right-4 [&_[data-slot=dialog-close]]:rounded-lg [&_[data-slot=dialog-close]]:border [&_[data-slot=dialog-close]]:border-[color:var(--line2)] [&_[data-slot=dialog-close]]:bg-[color:var(--s2)]',
  );

  return (
    <div className={cn('flex min-w-0 flex-col', className)}>
      {bare ? null : (
        <div className="mb-3 flex items-start gap-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--blue)]">
            {view === 'reps' ? <Users className="size-4" aria-hidden /> : <Layers className="size-4" aria-hidden />}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">{title}</h3>
            <p className="mt-1 text-sn-xs leading-relaxed text-[color:var(--t2)]">
              {view === 'reps'
                ? 'Select a rep to see their modules, pass rate, and timeframe.'
                : `${subtitle} · ${counts.on_track + counts.completed} on track · ${counts.needs_coaching} need coaching · ${counts.not_started} not started`}
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-3 sm:flex-row sm:flex-wrap sm:items-center">
        {courseOptions.length > 0 ? (
          <Select value={courseFilter} onValueChange={setCourseFilter}>
            <SelectTrigger
              className={cn(APP_FILTER_SELECT_TRIGGER, 'min-w-[11rem] font-semibold')}
              aria-label="Course"
            >
              <SelectValue placeholder="Select a course" />
            </SelectTrigger>
            <SelectContent className={APP_FILTER_SELECT_CONTENT}>
              {courseOptions.map((c) => (
                <SelectItem key={c.id} value={c.id} className={APP_FILTER_SELECT_ITEM}>
                  {c.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        {hasRepView ? <ViewToggle view={view} onChange={setView} /> : null}
        <TablePanelSearch
          value={search}
          onChange={setSearch}
          placeholder={view === 'reps' ? 'Search reps' : 'Search modules'}
        />
        <Select value={sort} onValueChange={(v) => setSort(v as ModulePerformanceSort)}>
          <SelectTrigger
            className={cn(APP_FILTER_SELECT_TRIGGER, 'min-w-[10rem]')}
            aria-label={view === 'reps' ? 'Sort reps' : 'Sort modules'}
          >
            <SelectValue placeholder="Sort" />
          </SelectTrigger>
          <SelectContent className={APP_FILTER_SELECT_CONTENT}>
            {MODULE_PERFORMANCE_SORT_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value} className={APP_FILTER_SELECT_ITEM}>
                {view === 'reps' && opt.value === 'training_order' ? 'Alphabetical' : opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="mt-3 overflow-hidden rounded-xl border border-[color:var(--line2)]">
        {view === 'reps' ? (
          sortedReps.length === 0 ? (
            <div className="px-4 py-10 text-center text-sn-sm text-[color:var(--t3)]">
              No reps match the current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="sn-table-05 w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-[color:var(--line)] bg-[color:var(--s3)]">
                    <th className={TH}>Rep</th>
                    <th className={TH}>Modules</th>
                    <th className={TH}>Pass rate</th>
                    <th className={TH}>Score</th>
                    <th className={TH}>In progress</th>
                    <th className={TH}>Status</th>
                    <th className={TH} aria-hidden />
                  </tr>
                </thead>
                <tbody>
                  {pagedReps.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedRep(r)}
                      className="cursor-pointer border-b border-[color:var(--line)] transition-colors last:border-0 hover:bg-[color:var(--s3)]"
                    >
                      <td className={TD}>
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={cn(
                              'flex size-8 shrink-0 items-center justify-center rounded-full text-sn-xs font-bold tracking-wide ring-1 ring-inset',
                              WORKSPACE_KPI_ICON_SHELL.blue,
                            )}
                            aria-hidden
                          >
                            {repInitials(r.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">{r.name}</p>
                            <p className="truncate text-sn-xs text-[color:var(--t3)]">{r.track}</p>
                          </div>
                        </div>
                      </td>
                      <td className={TD}>
                        <p className="text-sn-sm font-medium tabular-nums text-[color:var(--t1)]">
                          {r.completedModules}/{r.totalModules}
                        </p>
                        <p className="text-sn-xs text-[color:var(--t3)]">{r.passedModules} passed</p>
                      </td>
                      <td className={TD}>{passRateDisplay(r.passRate)}</td>
                      <td className={TD}>{avgScoreDisplay(r.avgScore)}</td>
                      <td className={TD}>
                        <span className="text-sn-sm tabular-nums text-[color:var(--t2)]">{r.inProgressModules}</span>
                      </td>
                      <td className={TD}>{statusBadge(r.status)}</td>
                      <td className={cn(TD, 'text-right')}>
                        <ChevronRight className="ml-auto size-4 text-[color:var(--t3)]" aria-hidden />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : sortedModules.length === 0 ? (
          <div className="px-4 py-10 text-center text-sn-sm text-[color:var(--t3)]">
            No modules match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="sn-table-05 w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-[color:var(--line)] bg-[color:var(--s3)]">
                  <th className={TH}>Module</th>
                  <th className={TH}>Participation</th>
                  <th className={TH}>Pass rate</th>
                  <th className={TH}>Score</th>
                  <th className={TH}>Requirement</th>
                  <th className={TH}>Status</th>
                  <th className={TH} aria-hidden />
                </tr>
              </thead>
              <tbody>
                {pagedModules.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => setSelected(m)}
                    className="cursor-pointer border-b border-[color:var(--line)] transition-colors last:border-0 hover:bg-[color:var(--s3)]"
                  >
                    <td className={TD}>
                      <div className="flex min-w-0 items-center gap-3">
                        {formatIcon(m.format)}
                        <div className="min-w-0">
                          <p className="truncate text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                            Module {m.number} · {m.track}
                          </p>
                          <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">{m.moduleTitle}</p>
                          <p className="truncate text-sn-xs text-[color:var(--t3)]">{FORMAT_LABELS[m.format]}</p>
                        </div>
                      </div>
                    </td>
                    <td className={TD}>
                      <p className="text-sn-sm font-medium text-[color:var(--t1)]">{m.participationPrimary}</p>
                      <p className="text-sn-xs text-[color:var(--t3)]">{m.participationSecondary}</p>
                    </td>
                    <td className={TD}>{passRateDisplay(m.passRate)}</td>
                    <td className={TD}>{avgScoreDisplay(m.avgScore)}</td>
                    <td className={TD}>
                      <span className="text-sn-sm text-[color:var(--t2)]">{m.requirementLabel}</span>
                    </td>
                    <td className={TD}>{statusBadge(m.status)}</td>
                    <td className={cn(TD, 'text-right')}>
                      <ChevronRight className="ml-auto size-4 text-[color:var(--t3)]" aria-hidden />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pageCount > 1 ? (
        <div className="mt-3 flex shrink-0 items-center justify-between gap-3">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sn-xs font-medium text-[color:var(--t2)] transition-colors',
              'hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:pointer-events-none disabled:opacity-40',
            )}
            aria-label="Previous page"
          >
            <ChevronLeft className="size-3.5" aria-hidden />
            Prev
          </button>
          <span className="text-sn-xs tabular-nums text-[color:var(--t2)]">
            {page} / {pageCount} · {activeCount} {view === 'reps' ? 'reps' : 'modules'}
          </span>
          <button
            type="button"
            disabled={page >= pageCount}
            onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sn-xs font-medium text-[color:var(--t2)] transition-colors',
              'hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:pointer-events-none disabled:opacity-40',
            )}
            aria-label="Next page"
          >
            Next
            <ChevronRight className="size-3.5" aria-hidden />
          </button>
        </div>
      ) : null}

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        {selected ? (
          <DialogContent
            showCloseButton
            overlayClassName="bg-black/50 backdrop-blur-md supports-backdrop-filter:backdrop-blur-lg"
            className={dialogContentClass}
          >
            <ModuleDetailBody module={selected} rangeDays={rangeDays} onStatusChange={handleStatusChange} />
          </DialogContent>
        ) : null}
      </Dialog>

      <Dialog open={Boolean(selectedRep)} onOpenChange={(open) => !open && setSelectedRep(null)}>
        {selectedRep ? (
          <DialogContent showCloseButton overlayClassName="bg-black/50 backdrop-blur-md supports-backdrop-filter:backdrop-blur-lg" className={dialogContentClass}>
            <RepDetailBody rep={selectedRep} />
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}

/** Back-compat name from the integration prompt — prefer `ModulePerformanceTable`. */
export const ServerManagementTable = ModulePerformanceTable;
