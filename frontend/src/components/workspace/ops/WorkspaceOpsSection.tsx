'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Info,
  Users,
  Zap,
} from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
import type { CommandCenterResponse, TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import {
  analyticsRangeLabel,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import { scoreHealth } from '@/lib/analytics/voiceAnalyticsDerived';
import {
  CategoryBarChart,
  type CategoryBarSegment,
} from '@/components/ui/category-bar-chart';
import { DonutChart, type DonutChartSegment } from '@/components/ui/donut-chart';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  APP_FILTER_SELECT_CONTENT,
  APP_FILTER_SELECT_ITEM,
  APP_FILTER_SELECT_TRIGGER,
} from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import { CompanyDNACard } from '@/components/workspace/CompanyDNACard';
import { useWorkspaceOpsData, type WorkspaceOpsData } from './useWorkspaceOpsData';

const SCORE_BAND_COLORS: Record<string, string> = {
  'Needs coaching': 'bg-rose-500',
  Solid: 'bg-amber-500',
  Strong: 'bg-emerald-500',
  needs_coaching: 'bg-rose-500',
  solid: 'bg-amber-500',
  strong: 'bg-emerald-500',
};

const STAGE_PIE_COLORS = [
  'hsl(215 16% 55%)',
  'hsl(199 89% 48%)',
  'hsl(38 92% 50%)',
  'hsl(152 69% 40%)',
];

export type WorkspaceOpsSectionProps = {
  dateRange: AnalyticsDateRange;
  dashboard: EnhancedDashboardData;
  cc: CommandCenterResponse;
  teamAnalytics: TeamAnalyticsLite;
  enrolledProgressReps?: readonly HatchRepProgressRow[];
  className?: string;
};

const READINESS_OPS_CARD = cn(
  'rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[0_1px_2px_rgba(15,23,42,0.06),0_0_0_1px_rgba(15,23,42,0.04)]',
  'dark:border-[color:rgba(255,255,255,0.12)] dark:bg-[color:var(--s3)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.28)]',
);

/** Short hover/focus tip — keep copy plain and under ~12 words. */
function CardInfoTip({ label, tip }: { label: string; tip: string }) {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35"
            aria-label={label}
          >
            <Info className="size-3.5" strokeWidth={2} aria-hidden />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[220px] px-2.5 py-1.5">
          <p className="text-xs leading-snug text-popover-foreground">{tip}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function Delta({ value }: { value: number | null | undefined }) {
  if (value == null || !Number.isFinite(value) || value === 0) return null;
  const up = value > 0;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-sn-xs font-medium tabular-nums',
        up
          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
          : 'bg-rose-500/12 text-rose-700 dark:text-rose-400',
      )}
    >
      {up ? '+' : ''}
      {value}
    </span>
  );
}

function MeterBar({
  label,
  used,
  included,
  pct,
}: {
  label: string;
  used: number;
  included: number | null;
  pct: number | null;
}) {
  const hot = pct != null && pct >= 80;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sn-xs">
        <span className="text-[color:var(--t3)]">{label}</span>
        <span className={cn('tabular-nums font-medium', hot ? 'text-amber-600 dark:text-amber-400' : 'text-[color:var(--t2)]')}>
          {used.toLocaleString()}
          {included != null ? ` / ${included.toLocaleString()}` : ''}
        </span>
      </div>
      {pct != null ? (
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[color:var(--s4)]">
          <div
            className={cn('h-full rounded-full transition-[width]', hot ? 'bg-amber-500' : 'bg-[color:var(--blue)]')}
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}

function ActiveRepsCard({ data }: { data: WorkspaceOpsData }) {
  const [pieView, setPieView] = useState<'activity' | 'stages'>('activity');

  const practiced = data.practicedThisWeek;
  const idle = data.idleReps;
  const activePct =
    data.totalReps > 0 ? Math.round((practiced / data.totalReps) * 100) : 0;

  const activitySegments: DonutChartSegment[] = useMemo(() => {
    const rows: DonutChartSegment[] = [];
    if (practiced > 0) {
      rows.push({
        value: practiced,
        color: 'hsl(199 89% 48%)',
        label: 'Practiced',
      });
    }
    if (idle > 0) {
      rows.push({
        value: idle,
        color: 'hsl(25 95% 53%)',
        label: 'Idle',
      });
    }
    if (rows.length === 0) {
      rows.push({ value: 1, color: 'hsl(215 16% 70%)', label: 'No reps' });
    }
    return rows;
  }, [practiced, idle]);

  const stageSegments: DonutChartSegment[] = useMemo(
    () =>
      data.stageCounts
        .filter((s) => s.count > 0)
        .map((s, i) => ({
          value: s.count,
          color: STAGE_PIE_COLORS[i % STAGE_PIE_COLORS.length]!,
          label: s.label,
        })),
    [data.stageCounts],
  );

  if (data.totalReps <= 0) return null;

  const pieData = pieView === 'activity' ? activitySegments : stageSegments;

  const metrics = [
    {
      label: 'Total reps',
      caption: 'Everyone on your roster.',
      value: data.totalReps,
      dot: 'bg-slate-400',
    },
    {
      label: 'Practiced',
      caption: 'Practiced at least once this period.',
      value: practiced,
      dot: 'bg-sky-500',
    },
    {
      label: 'Idle',
      caption: 'No practice this period.',
      value: idle,
      dot: 'bg-orange-500',
    },
    {
      label: 'Active rate',
      caption: 'Share of the roster that practiced.',
      value: `${activePct}%`,
      dot: 'bg-emerald-500',
    },
  ] as const;

  return (
    <section className={cn('flex h-full min-h-[300px] flex-col p-6', READINESS_OPS_CARD)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sky-500/12 text-sky-700 ring-1 ring-inset ring-sky-500/20 dark:text-sky-300">
            <Users className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
              Key metrics
            </p>
            <div className="flex items-center gap-1">
              <h3 className="text-base font-semibold tracking-tight text-[color:var(--t1)]">
                Active reps
              </h3>
              <CardInfoTip
                label="About Active reps"
                tip="Who practiced in this date range."
              />
            </div>
          </div>
        </div>
        <div
          role="tablist"
          aria-label="Chart view"
          className="flex shrink-0 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] p-1"
        >
          {([
            ['activity', 'Activity'],
            ['stages', 'Stages'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={pieView === id}
              onClick={() => setPieView(id)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-[11px] font-semibold transition-colors',
                pieView === id
                  ? 'bg-[color:var(--blue)] text-white shadow-sm'
                  : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 grid flex-1 grid-cols-1 items-center gap-5 sm:grid-cols-[minmax(0,1.15fr)_auto]">
        <div className="grid grid-cols-2 gap-2.5">
          {metrics.map((m) => (
            <div
              key={m.label}
              className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-3"
            >
              <div className="flex items-center gap-1.5">
                <span className={cn('size-1.5 shrink-0 rounded-full', m.dot)} aria-hidden />
                <span className="truncate text-[11px] font-medium uppercase tracking-[0.04em] text-[color:var(--t3)]">
                  {m.label}
                </span>
              </div>
              <p className="mt-2 text-[1.75rem] font-semibold leading-none tabular-nums tracking-tight text-[color:var(--t1)]">
                {m.value}
              </p>
              <p className="mt-1.5 text-[11px] leading-snug text-[color:var(--t3)]">{m.caption}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-col items-center gap-3 justify-self-center">
          <DonutChart
            data={pieData}
            size={140}
            strokeWidth={14}
            centerContent={
              <div className="text-center">
                <p className="text-2xl font-semibold tabular-nums leading-none text-[color:var(--t1)]">
                  {pieView === 'activity' ? practiced : data.totalReps}
                </p>
                <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                  {pieView === 'activity' ? 'active' : 'reps'}
                </p>
              </div>
            }
          />
          <ul className="flex w-full max-w-[168px] flex-col gap-1.5">
            {pieData.map((seg) => (
              <li key={seg.label} className="flex items-center gap-2 text-sn-sm text-[color:var(--t2)]">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: seg.color }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate text-[12px] font-medium">{seg.label}</span>
                <span className="tabular-nums text-[12px] font-semibold text-[color:var(--t1)]">
                  {seg.value}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Link
        href="/team?tab=team"
        className="mt-5 inline-flex w-fit items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-1.5 text-sn-sm font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:var(--s2)]"
      >
        Open team
        <ArrowRight className="size-3.5" aria-hidden />
      </Link>
    </section>
  );
}

function AvgPracticeScoreCard({
  data,
  dateRange,
}: {
  data: WorkspaceOpsData;
  dateRange: AnalyticsDateRange;
}) {
  const [personId, setPersonId] = useState<string>('team');
  const selected = personId === 'team' ? null : data.peopleOptions.find((p) => p.id === personId);
  const score = selected ? selected.avgScore : data.avgScore;
  const sessions = selected ? selected.sessions : data.sessionCount;
  const periodLabel = analyticsRangeLabel(dateRange);

  // A single score is a point-in-time value, not a distribution — a bar stretched
  // to the composition of past sessions (e.g. 100% width, all red, from one call)
  // reads as "the whole team is failing" when it's really "we have one data point."
  // Show the score itself as a gauge (width = score, color = its band) instead.
  const roundedScore = score != null && Number.isFinite(score) ? Math.round(score) : null;
  const band = roundedScore != null ? scoreHealth(roundedScore) : null;
  const bandLabel = band === 'weak' ? 'Needs coaching' : band === 'solid' ? 'Solid' : 'Strong';

  const segments: CategoryBarSegment[] = useMemo(() => {
    if (roundedScore == null) return [];
    return [
      {
        width: roundedScore,
        color: SCORE_BAND_COLORS[bandLabel] ?? 'bg-sky-500',
        label: bandLabel,
      },
    ];
  }, [roundedScore, bandLabel]);

  const deltaNode =
    personId === 'team' && data.scoreDelta != null && data.scoreDelta !== 0 ? (
      <p
        className={cn(
          'text-sm',
          data.scoreDelta > 0
            ? 'text-green-500 dark:text-green-600'
            : 'text-rose-500 dark:text-rose-400',
        )}
      >
        {data.scoreDelta > 0 ? '+' : ''}
        {data.scoreDelta}{' '}
        <span className="text-muted-foreground">vs earlier in range</span>
      </p>
    ) : (
      <p className="text-sm text-muted-foreground">
        {band ? <span className="font-medium text-foreground">{bandLabel}</span> : null}
        {band ? ' · ' : ''}
        {sessions} scored session{sessions === 1 ? '' : 's'}
      </p>
    );

  const bandLegend = [
    { key: 'Needs coaching', color: 'bg-rose-500' },
    { key: 'Solid', color: 'bg-amber-500' },
    { key: 'Strong', color: 'bg-emerald-500' },
  ] as const;

  return (
    <CategoryBarChart
      className={cn('min-h-[280px] shadow-none ring-0', READINESS_OPS_CARD)}
      title="Average practice score"
      titleTooltip="Mean score on graded practice calls. Bar = Strong / Solid / Needs coaching mix."
      value={score != null && Number.isFinite(score) ? Math.round(score) : 'None'}
      valueMeta={deltaNode}
      rangeStartLabel={periodLabel}
      rangeEndLabel={selected ? selected.name : 'Whole team'}
      segments={segments}
      emptyMessage="No scored practice in this range yet."
      headerAction={
        data.peopleOptions.length > 0 ? (
          <Select value={personId} onValueChange={setPersonId}>
            <SelectTrigger
              className={cn(APP_FILTER_SELECT_TRIGGER, 'w-[140px] md:w-[160px]')}
              aria-label="Score scope"
            >
              <SelectValue placeholder="Scope" />
            </SelectTrigger>
            <SelectContent className={APP_FILTER_SELECT_CONTENT}>
              <SelectGroup>
                <SelectItem value="team" className={APP_FILTER_SELECT_ITEM}>
                  Whole team
                </SelectItem>
                {data.peopleOptions.map((p) => (
                  <SelectItem key={p.id} value={p.id} className={APP_FILTER_SELECT_ITEM}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        ) : null
      }
      footer={
        <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          {segments.length > 0 ? (
            <ul className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              {bandLegend.map((b) => (
                <li key={b.key} className="inline-flex items-center gap-1.5 text-[11px] text-[color:var(--t2)]">
                  <span className={cn('size-2 shrink-0 rounded-full', b.color)} aria-hidden />
                  {b.key}
                </li>
              ))}
            </ul>
          ) : (
            <span />
          )}
          <Link
            href={
              selected
                ? `/analytics?rep=${encodeURIComponent(selected.id)}`
                : '/analytics'
            }
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-1.5 text-sn-xs font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:var(--s2)]"
          >
            {selected ? 'View performance' : 'Open analytics'}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      }
    />
  );
}

function PlanUsageCard({ data }: { data: WorkspaceOpsData }) {
  if (!data.plan) return null;
  const p = data.plan;
  return (
    <div className={cn('p-5', READINESS_OPS_CARD)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1">
            <p className="text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">Plan</p>
            <CardInfoTip label="About Plan" tip="Seats and minutes used on your current plan." />
          </div>
          <p className="mt-2 text-sn-lg font-semibold tracking-tight text-[color:var(--t1)]">{p.label}</p>
        </div>
        <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
          <Zap className="size-4" aria-hidden />
        </span>
      </div>
      <div className="mt-4 space-y-3">
        <MeterBar label="Seats" used={p.seatsUsed} included={p.seatsTotal} pct={p.seatsPct} />
        <MeterBar label="Voice minutes" used={p.voiceUsed} included={p.voiceIncluded} pct={p.voicePct} />
        <MeterBar
          label="Call capture minutes"
          used={p.captureUsed}
          included={p.captureIncluded}
          pct={p.capturePct}
        />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href="/settings/billing"
          className="inline-flex items-center gap-1 rounded-full bg-[color:var(--blue)] px-3.5 py-1.5 text-sn-xs font-semibold text-white"
        >
          Add seats
        </Link>
        <Link
          href="/settings/billing"
          className="inline-flex items-center gap-1 rounded-full border border-[color:var(--line2)] px-3.5 py-1.5 text-sn-xs font-medium text-[color:var(--t2)] hover:bg-[color:var(--s2)]"
        >
          Upgrade
        </Link>
      </div>
    </div>
  );
}

/** Scroll-gated fetch, shared by `WorkspaceOpsSection` and `WorkspaceAvgPracticeScoreCard` — each
 * observes its own position in the page, so whichever renders first (they can be far apart) kicks
 * off the shared `useWorkspaceOpsData` queries; React Query then dedupes/caches the rest. */
function useRemoteEnabledOnScroll(): [React.RefObject<HTMLElement | null>, boolean] {
  const ref = useRef<HTMLElement | null>(null);
  const [remoteEnabled, setRemoteEnabled] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setRemoteEnabled(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setRemoteEnabled(true);
          io.disconnect();
        }
      },
      { rootMargin: '120px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return [ref, remoteEnabled];
}

/**
 * Average practice score, lifted out of the ops grid to sit beside Company Information
 * (higher up the page). Keeps its own scroll-gated fetch instead of being forced to load
 * eagerly just because it moved above the fold — see senior-ux-designer skill's
 * "don't eagerly fetch heavy data to satisfy a layout request" rule.
 */
export function WorkspaceAvgPracticeScoreCard({
  dateRange,
  dashboard,
  cc,
  teamAnalytics,
  enrolledProgressReps,
  className,
}: WorkspaceOpsSectionProps) {
  const [ref, remoteEnabled] = useRemoteEnabledOnScroll();
  const data = useWorkspaceOpsData({
    dateRange,
    dashboard,
    cc,
    teamAnalytics,
    enrolledProgressReps,
    remoteEnabled,
  });

  return (
    <div ref={ref as React.RefObject<HTMLDivElement>} className={cn('h-full min-w-0', className)}>
      <AvgPracticeScoreCard data={data} dateRange={dateRange} />
    </div>
  );
}

/**
 * Active reps, lifted out of the ops grid to sit beside Average Practice Score (higher up
 * the page, in place of Company Information — see `WorkspaceDashboard.tsx`). Keeps its own
 * scroll-gated fetch for the same reason `WorkspaceAvgPracticeScoreCard` does.
 */
export function WorkspaceActiveRepsCard({
  dateRange,
  dashboard,
  cc,
  teamAnalytics,
  enrolledProgressReps,
  className,
}: WorkspaceOpsSectionProps) {
  const [ref, remoteEnabled] = useRemoteEnabledOnScroll();
  const data = useWorkspaceOpsData({
    dateRange,
    dashboard,
    cc,
    teamAnalytics,
    enrolledProgressReps,
    remoteEnabled,
  });

  return (
    <div ref={ref as React.RefObject<HTMLDivElement>} className={cn('h-full min-w-0', className)}>
      {data.totalReps > 0 ? <ActiveRepsCard data={data} /> : null}
    </div>
  );
}

export function WorkspaceOpsSection({
  dateRange,
  dashboard,
  cc,
  teamAnalytics,
  enrolledProgressReps,
  className,
}: WorkspaceOpsSectionProps) {
  const [sectionRef, remoteEnabled] = useRemoteEnabledOnScroll();

  const data = useWorkspaceOpsData({
    dateRange,
    dashboard,
    cc,
    teamAnalytics,
    enrolledProgressReps,
    remoteEnabled,
  });

  const showPlan = Boolean(data.plan);
  const topGridCols = showPlan ? 'lg:grid-cols-2' : 'lg:grid-cols-1';

  return (
    <section
      ref={sectionRef as React.RefObject<HTMLElement>}
      aria-label="Workspace operations"
      className={cn('min-w-0 space-y-6 pb-4', className)}
    >
      <div className={cn('grid grid-cols-1 items-stretch gap-5', topGridCols)}>
        <div className="flex h-full min-h-[22rem] min-w-0 flex-1 flex-col">
          <CompanyDNACard />
        </div>
        {showPlan ? <PlanUsageCard data={data} /> : null}
      </div>
    </section>
  );
}
