'use client';

import { motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  BookOpen,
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
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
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
  /** Avg score among completed attempts with scores; null → show "—". */
  avgScore: number | null;
  /** Passed ÷ completed attempts; null when no completed attempts → show "—". */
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

const FORMAT_GLYPH: Record<ModuleFormat, LucideIcon> = {
  live_sim: Mic,
  async: BookOpen,
  quiz: ClipboardCheck,
  milestone: Sparkles,
};

function formatIcon(fmt: ModuleFormat) {
  const Glyph = FORMAT_GLYPH[fmt];
  return (
    <div
      className="flex size-7 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]"
      aria-hidden
    >
      <Glyph className="size-3.5" strokeWidth={2} />
    </div>
  );
}

const FORMAT_LABELS: Record<ModuleFormat, string> = {
  live_sim: 'Live simulation',
  async: 'Async / self-paced',
  quiz: 'Quiz & validation',
  milestone: 'Milestone gate',
};

function scoreBandLabel(pct: number | null): string {
  if (pct == null) return 'No score yet';
  if (pct >= 80) return 'Strong';
  if (pct >= 60) return 'Solid';
  if (pct >= 45) return 'Developing';
  return 'Needs lift';
}

type CohortSlice = { key: string; label: string; count: number; bar: string; dot: string };

/**
 * Rep distribution for the cohort bar. `passedCount` is a subset of `completedCount`,
 * so completions split into passed vs below the pass bar; the remainder is unstarted.
 */
function cohortSlices(view: ModulePerformanceRow): CohortSlice[] {
  const passed = Math.max(0, view.passedCount);
  const belowBar = Math.max(0, view.completedCount - passed);
  const inProgress = Math.max(0, view.inProgressCount);
  const notStarted = Math.max(0, view.assignedCount - passed - belowBar - inProgress);
  return [
    { key: 'passed', label: 'Passed', count: passed, bar: 'bg-emerald-500/85', dot: 'bg-emerald-500' },
    {
      key: 'below_bar',
      label: 'Below pass mark',
      count: belowBar,
      bar: 'bg-amber-500/85',
      dot: 'bg-amber-500',
    },
    {
      key: 'in_progress',
      label: 'In progress',
      count: inProgress,
      bar: 'bg-[color:color-mix(in_oklab,var(--blue)_85%,transparent)]',
      dot: 'bg-[color:var(--blue)]',
    },
    {
      key: 'not_started',
      label: 'Not started',
      count: notStarted,
      bar: 'bg-[color:var(--s4)]',
      dot: 'bg-[color:var(--t3)]',
    },
  ];
}

type ModuleDetailBodyProps = {
  module: ModulePerformanceRow;
  rangeDays: number;
  onStatusChange: (moduleId: string, status: ModuleHealthOverride) => void;
};

const PANEL = 'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]';
const SECTION_LABEL =
  'text-[10px] font-bold uppercase tracking-widest text-[color:var(--t2)]';
const PANEL_HEADING =
  'flex items-center gap-2 text-[13px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]';
/** Small blue-tinted glyph frame used beside panel headings. */
const HEADING_GLYPH =
  'flex size-6 shrink-0 items-center justify-center rounded-lg border border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]';

/** Manager health overrides — rendered as a segmented pill row so the current state is always visible. */
const HEALTH_ACTIONS: {
  value: ModuleHealthOverride;
  label: string;
  icon: LucideIcon;
  activeClass: string;
}[] = [
  {
    value: 'on_track',
    label: 'On track',
    icon: Play,
    activeClass:
      'border-emerald-500/45 bg-emerald-500/15 text-emerald-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] dark:text-emerald-300',
  },
  {
    value: 'at_risk',
    label: 'At risk',
    icon: Pause,
    activeClass:
      'border-amber-500/45 bg-amber-500/15 text-amber-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] dark:text-amber-200',
  },
  {
    value: 'behind',
    label: 'Behind',
    icon: Power,
    activeClass:
      'border-rose-500/45 bg-rose-500/15 text-rose-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] dark:text-rose-200',
  },
];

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

  const HeaderGlyph = FORMAT_GLYPH[view.format];
  const passPct = view.passRate;
  const reps = view.assignedCount;
  const completedPct =
    view.assignedCount > 0
      ? Math.round((view.completedCount / view.assignedCount) * 100)
      : 0;
  const band = scoreBandLabel(view.avgScore);
  const slices = useMemo(() => cohortSlices(view), [view]);
  const sliceTotal = slices.reduce((sum, s) => sum + s.count, 0);

  /**
   * API always returns a fixed bucket count, scoring 0 for windows with no scored
   * completions — treat an all-zero series as "no data" rather than flat bars.
   */
  const trendPts = useMemo(() => {
    const points = detail?.score_trend ?? [];
    if (!points.some((p) => p.avg_score > 0)) return [];
    return points.map((p) => ({ score: Math.round(p.avg_score), completions: p.completions }));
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
      <div className="shrink-0 border-b border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-4 sm:px-6 sm:py-5">
        <DialogHeader className="gap-0 text-left">
          <div className="flex items-start gap-3 pr-9 sm:pr-11">
            <div
              className="flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)]"
              aria-hidden
            >
              <HeaderGlyph className="size-4" strokeWidth={2} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className={SECTION_LABEL}>Module {view.number}</span>
                <span className="font-mono text-[10px] font-medium text-[color:var(--t3)]">{view.moduleCode}</span>
              </div>
              <DialogTitle className="mt-1 text-left text-[17px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)] sm:text-lg">
                {view.moduleTitle}
              </DialogTitle>
              <DialogDescription className="mt-1 text-left text-[12px] leading-relaxed text-[color:var(--t2)]">
                {view.track}
                <span className="mx-1.5 text-[color:var(--t3)]">·</span>
                {FORMAT_LABELS[view.format]}
                <span className="mx-1.5 text-[color:var(--t3)]">·</span>
                {view.participationPrimary}
              </DialogDescription>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {statusBadge(view.status)}
                {detail?.health_status_source === 'manual' || healthOverride ? (
                  <span className="inline-flex items-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 py-0.5 text-[11px] font-medium text-[color:var(--t2)]">
                    Manager set
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </DialogHeader>
      </div>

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
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              {
                label: 'Pass rate',
                value: passPct != null ? `${passPct}%` : '—',
                caption:
                  view.completedCount > 0
                    ? `${view.passedCount} of ${view.completedCount} completed`
                    : 'No completions yet',
                accent: true,
              },
              {
                label: 'Average score',
                value: view.avgScore != null ? `${Math.round(view.avgScore)}` : '—',
                caption: band,
              },
              {
                label: 'Completion',
                value: `${completedPct}%`,
                caption: `${view.completedCount} of ${reps} rep${reps === 1 ? '' : 's'}`,
              },
            ].map((kpi) => (
              <div key={kpi.label} className={cn(PANEL, 'px-4 py-3.5')}>
                <p className={SECTION_LABEL}>{kpi.label}</p>
                <p
                  className={cn(
                    'mt-1.5 text-[26px] font-semibold leading-none tabular-nums tracking-[-0.03em]',
                    kpi.accent ? 'text-[color:var(--blue)]' : 'text-[color:var(--t1)]',
                  )}
                >
                  {kpi.value}
                </p>
                <p className="mt-1.5 truncate text-[11px] text-[color:var(--t2)]">{kpi.caption}</p>
              </div>
            ))}
          </div>

          <div className={cn(PANEL, 'p-4 sm:p-5')}>
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <h3 className={PANEL_HEADING}>
                <span className={HEADING_GLYPH} aria-hidden>
                  <Users className="size-3.5" strokeWidth={2} />
                </span>
                Cohort progress
              </h3>
              <span className="text-[11px] font-medium tabular-nums text-[color:var(--t2)]">
                {reps} rep{reps === 1 ? '' : 's'} assigned
              </span>
            </div>
            {sliceTotal === 0 ? (
              <p className="rounded-lg border border-dashed border-[color:var(--line2)] px-3 py-5 text-center text-[12px] text-[color:var(--t2)]">
                No reps are assigned to this module yet.
              </p>
            ) : (
              <>
                <div className="flex h-3 w-full gap-px overflow-hidden rounded-full bg-[color:var(--s4)]">
                  {slices.map((slice) =>
                    slice.count > 0 ? (
                      <div
                        key={slice.key}
                        className={cn('h-full first:rounded-l-full last:rounded-r-full', slice.bar)}
                        style={{ width: `${(slice.count / sliceTotal) * 100}%` }}
                        title={`${slice.label}: ${slice.count}`}
                      />
                    ) : null,
                  )}
                </div>
                <ul className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                  {slices.map((slice) => (
                    <li key={slice.key} className="flex min-w-0 items-center gap-2">
                      <span className={cn('size-2 shrink-0 rounded-full', slice.dot)} aria-hidden />
                      <span className="min-w-0 flex-1 truncate text-[11px] text-[color:var(--t2)]">{slice.label}</span>
                      <span className="shrink-0 text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">
                        {slice.count}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className={cn(PANEL, 'flex flex-col p-4 sm:p-5')}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className={PANEL_HEADING}>
                  <span className={HEADING_GLYPH} aria-hidden>
                    <TrendingUp className="size-3.5" strokeWidth={2} />
                  </span>
                  Score trend
                </h3>
                <span className="text-[10px] font-medium uppercase tracking-wider text-[color:var(--t3)]">
                  Last {rangeDays}d
                </span>
              </div>
              {trendPts.length === 0 ? (
                <p className="flex min-h-[104px] items-center justify-center rounded-lg border border-dashed border-[color:var(--line2)] px-3 text-center text-[12px] leading-relaxed text-[color:var(--t2)]">
                  No scored completions in the last {rangeDays} days yet.
                </p>
              ) : (
                <div className="flex h-[104px] items-end gap-1.5 rounded-lg bg-[color:color-mix(in_oklab,var(--s3)_72%,var(--s2)_28%)] px-2.5 pb-2 pt-2.5">
                  {trendPts.map((pt, i) => (
                    <div key={i} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
                      <span className="text-[9px] font-semibold tabular-nums leading-none text-[color:var(--t2)]">
                        {pt.score || '—'}
                      </span>
                      <div
                        className="w-full max-w-[30px] rounded-t-[5px] bg-[linear-gradient(180deg,color-mix(in_oklab,var(--blue)_92%,transparent)_0%,color-mix(in_oklab,var(--blue)_42%,transparent)_100%)]"
                        style={{ height: `${Math.max(4, (pt.score / 100) * 64)}px` }}
                        title={`${pt.score}% average score · ${pt.completions} completion${pt.completions === 1 ? '' : 's'}`}
                        aria-hidden
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={cn(PANEL, 'p-4 sm:p-5')}>
              <h3 className={cn(PANEL_HEADING, 'mb-3')}>
                <span className={HEADING_GLYPH} aria-hidden>
                  <Target className="size-3.5" strokeWidth={2} />
                </span>
                Coaching focus
              </h3>
              <ul className="space-y-2.5 text-[12px] leading-relaxed text-[color:var(--t2)]">
                {coachingBullets.length === 0 ? (
                  <li className="rounded-lg border border-dashed border-[color:var(--line2)] px-3 py-4 text-center">
                    Coaching insights will appear as reps complete this module.
                  </li>
                ) : (
                  coachingBullets.map((bullet) => (
                    <li key={bullet.text} className="flex gap-2.5">
                      <span
                        className="mt-[6px] size-1.5 shrink-0 rounded-full bg-[color:var(--blue)] ring-2 ring-[color:var(--bt)]"
                        aria-hidden
                      />
                      <span className="min-w-0">{bullet.text}</span>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>

          <div className={cn(PANEL, 'overflow-hidden')}>
            <div className="flex flex-col gap-2 border-b border-[color:var(--line)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <h3 className={PANEL_HEADING}>
                <span className={HEADING_GLYPH} aria-hidden>
                  <Activity className="size-3.5" strokeWidth={2} />
                </span>
                Recent activity
              </h3>
              <div className="relative min-w-0 sm:max-w-[220px] sm:flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t2)]"
                  aria-hidden
                />
                <Input
                  value={activityQuery}
                  onChange={(e) => setActivityQuery(e.target.value)}
                  placeholder="Filter activity…"
                  className="h-8 rounded-full border-[color:var(--line2)] bg-[color:var(--s3)] pl-9 text-[12px] text-[color:var(--t1)] placeholder:text-[color:var(--t2)]"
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
                      <div className="flex min-h-[44px] items-start gap-2.5 rounded-lg px-2.5 py-2 transition-colors duration-150 hover:bg-[color:var(--s3)]">
                        <span
                          className={cn(
                            'mt-0.5 inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide',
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

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-3 sm:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className={cn(SECTION_LABEL, 'mr-1')}>Health</span>
          <div role="group" aria-label="Set module health" className="flex flex-wrap items-center gap-1.5">
            {HEALTH_ACTIONS.map(({ value, label, icon: Icon, activeClass }) => {
              const isActive = healthOverride === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={isActive}
                  disabled={healthSaving || loading || isActive}
                  onClick={() => void persistHealth(value)}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-[background-color,border-color,color] duration-150 ease-out',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]',
                    'disabled:cursor-default',
                    isActive
                      ? activeClass
                      : cn(
                          'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)]',
                          'hover:border-[color:var(--bb)] hover:text-[color:var(--t1)] disabled:opacity-50',
                        ),
                  )}
                >
                  <Icon className="size-3.5" strokeWidth={2} aria-hidden />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadDetail()}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 text-[12px] font-medium text-[color:var(--t2)]',
            'transition-[background-color,border-color,color] duration-150 ease-out hover:border-[color:var(--bb)] hover:text-[color:var(--t1)]',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]',
            'disabled:cursor-default disabled:opacity-50',
          )}
        >
          <RotateCcw className={cn('size-3.5', loading && 'animate-spin')} strokeWidth={2} aria-hidden />
          Refresh
        </button>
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
    return <span className="text-xs font-medium tabular-nums text-[color:var(--t3)]">—</span>;
  }
  return <span className="text-xs font-semibold tabular-nums text-[color:var(--t1)]">{rate}%</span>;
}

function statusBadge(status: ModulePerformanceStatus) {
  const label = MODULE_PERFORMANCE_STATUS_LABELS[status];
  switch (status) {
    case 'on_track':
    case 'completed':
      return (
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
          {label}
        </span>
      );
    case 'needs_coaching':
      return (
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
          {label}
        </span>
      );
    case 'in_progress':
      return (
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
          {label}
        </span>
      );
    case 'not_started':
    default:
      return (
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-[color:var(--line2)] bg-[color:var(--s3)] px-2 py-0.5 text-[11px] font-medium text-[color:var(--t2)]">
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
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    setModules(initialModules ?? DEFAULT_MODULES);
  }, [initialModules]);

  const sortedModules = useMemo(
    () => sortModulePerformanceRows(modules, sort),
    [modules, sort],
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
    <Select value={sort} onValueChange={(v) => setSort(v as ModulePerformanceSort)}>
      <SelectTrigger
        size="sm"
        className="h-7 min-w-[9.5rem] rounded-full pr-2.5 pl-3.5 text-[11px] text-[color:var(--t1)] data-[size=sm]:rounded-full border-[color:var(--line2)] bg-[color:var(--s2)]"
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
  );

  const listScroll = (
    <div
      className={cn(
        'overflow-x-hidden',
        bare ? 'px-0 py-0' : 'min-h-0 flex-1 overflow-y-auto px-2 py-2 sm:px-3',
      )}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 pb-3">
          <p className="text-[11px] text-[color:var(--t3)]">
            {sortedModules.length} module{sortedModules.length === 1 ? '' : 's'}
          </p>
          {sortControl}
        </div>

        <div className="hidden grid-cols-12 gap-x-2 gap-y-0.5 rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)] sm:grid">
          <div className="col-span-1">#</div>
          <div className="col-span-3">Module</div>
          <div className="col-span-2">Participation</div>
          <div className="col-span-1">Pass rate</div>
          <div className="col-span-2">Average score</div>
          <div className="col-span-1">Requirement</div>
          <div className="col-span-2 text-right">Status</div>
        </div>

        <motion.div
          className="space-y-1"
          variants={{ visible: { transition: { staggerChildren: 0.04, delayChildren: 0.02 } } }}
          initial="hidden"
          animate="visible"
        >
          {sortedModules.map((m) => (
            <motion.div
              key={m.id}
              variants={rowVariants}
              role="button"
              tabIndex={0}
              aria-label={`${m.moduleTitle}. Open module summary.`}
              className={cn(
                'group relative cursor-pointer rounded-md border border-[color:var(--line)] shadow-sm transition-[border-color,background-color,box-shadow] duration-200 ease-out hover:border-[color:var(--bb)] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2',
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
              {/* Dense row — no hover text overlay (aria-label covers the action). */}
              <div className="relative rounded-[inherit] px-2.5 py-1.5 sm:px-2.5 sm:py-1.5">
                <div className="relative grid grid-cols-1 gap-1.5 sm:grid-cols-12 sm:items-center sm:gap-x-2 sm:gap-y-0">
                  <div className="flex items-center justify-between gap-2 sm:col-span-1 sm:block">
                    <span className="text-lg font-bold tabular-nums leading-none text-[color:var(--t3)] sm:text-xl">
                      {m.number}
                    </span>
                    <span className="text-[10px] uppercase tracking-wider text-[color:var(--t3)] sm:hidden">Module</span>
                  </div>
                  <div className="flex min-w-0 items-center gap-2 sm:col-span-3">
                    {formatIcon(m.format)}
                    <span className="truncate text-[13px] font-semibold leading-tight text-[color:var(--t1)]">
                      {m.moduleTitle}
                    </span>
                  </div>
                  <div className="min-w-0 sm:col-span-2">
                    <p className="truncate text-[12px] font-medium leading-tight text-[color:var(--t1)]">
                      {m.participationPrimary}
                    </p>
                    <p className="truncate text-[11px] leading-tight text-[color:var(--t2)]">
                      {m.participationSecondary}
                    </p>
                    {m.track ? (
                      <p className="truncate text-[10px] leading-tight text-[color:var(--t3)]">{m.track}</p>
                    ) : null}
                  </div>
                  <div className="sm:col-span-1">{passRateDisplay(m.passRate)}</div>
                  <div className="min-w-0 sm:col-span-2">{avgScoreDisplay(m.avgScore)}</div>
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
              'flex max-h-[min(90vh,880px)] w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden rounded-[20px] border border-[color:var(--line2)] bg-[color:var(--s3)] p-0 text-[color:var(--t1)]',
              'shadow-[0_32px_90px_-12px_rgba(0,0,0,0.55)]',
              '!max-w-[min(96vw,720px)] sm:!max-w-[min(96vw,840px)]',
              'top-[50%] !translate-y-[-50%]',
              '[&_[data-slot=dialog-close]]:top-4 [&_[data-slot=dialog-close]]:right-4 [&_[data-slot=dialog-close]]:rounded-full [&_[data-slot=dialog-close]]:border [&_[data-slot=dialog-close]]:border-[color:var(--line2)] [&_[data-slot=dialog-close]]:bg-[color:var(--s2)]/90 [&_[data-slot=dialog-close]]:text-[color:var(--t2)] [&_[data-slot=dialog-close]]:backdrop-blur-sm [&_[data-slot=dialog-close]]:hover:text-[color:var(--t1)]',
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
