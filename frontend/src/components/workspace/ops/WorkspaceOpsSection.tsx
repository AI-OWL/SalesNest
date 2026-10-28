'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Info,
  MessageSquareWarning,
  Target,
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
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import {
  APP_FILTER_SELECT_CONTENT,
  APP_FILTER_SELECT_ITEM,
  APP_FILTER_SELECT_TRIGGER,
  HATCH_LEARN_TABLE_CELL_PAD_CLASS,
  HATCH_LEARN_TABLE_HEAD_TEXT_CLASS,
  HATCH_LEARN_TABLE_THEAD_STICKY_CLASS,
  TABLE_BODY_TEXT_CLASS,
  WORKSPACE_KPI_ICON_SHELL,
} from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import { FlockOverviewPanel } from './FlockOverviewPanel';
import { useWorkspaceOpsData, type OpsSkillGap, type WorkspaceOpsData } from './useWorkspaceOpsData';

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

function OpsCard({
  title,
  info,
  action,
  children,
  className,
}: {
  title: string;
  /** Plain one-liner for the info tip. Prefer this over a subtitle. */
  info?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('flex min-h-0 flex-col p-6', READINESS_OPS_CARD, className)}>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <h3 className="text-base font-semibold tracking-tight text-[color:var(--t1)]">{title}</h3>
          {info ? <CardInfoTip label={`About ${title}`} tip={info} /> : null}
        </div>
        {action}
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </section>
  );
}

function EmptyLine({ children }: { children: React.ReactNode }) {
  return <p className="text-sn-sm leading-relaxed text-[color:var(--t3)]">{children}</p>;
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

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) {
    return <span className="text-sn-xs text-[color:var(--t3)]">None</span>;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const w = 56;
  const h = 18;
  const points = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - ((v - min) / span) * (h - 2) - 1;
      return `${x},${y}`;
    })
    .join(' ');
  const rising = values[values.length - 1]! >= values[0]!;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden className="overflow-visible">
      <polyline
        fill="none"
        stroke={rising ? 'var(--g, #22c55e)' : 'var(--r, #f43f5e)'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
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
      tip: 'Everyone on your roster.',
      value: data.totalReps,
      valueClass: 'text-[color:var(--t1)]',
      chip: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
      accent: 'border-l-slate-400',
      tile: 'bg-slate-50 dark:bg-slate-500/10',
    },
    {
      label: 'Practiced',
      tip: 'Reps with at least one practice this period.',
      value: practiced,
      valueClass: 'text-sky-700 dark:text-sky-300',
      chip: 'bg-sky-500/15 text-sky-800 dark:text-sky-300',
      accent: 'border-l-sky-500',
      tile: 'bg-sky-50 dark:bg-sky-500/10',
    },
    {
      label: 'Idle',
      tip: 'Reps with no practice this period.',
      value: idle,
      valueClass: 'text-orange-700 dark:text-orange-300',
      chip: 'bg-orange-500/15 text-orange-800 dark:text-orange-300',
      accent: 'border-l-orange-500',
      tile: 'bg-orange-50 dark:bg-orange-500/10',
    },
    {
      label: 'Active rate',
      tip: 'Share of the roster that practiced.',
      value: `${activePct}%`,
      valueClass: 'text-emerald-700 dark:text-emerald-300',
      chip: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300',
      accent: 'border-l-emerald-500',
      tile: 'bg-emerald-50 dark:bg-emerald-500/10',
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
              className={cn(
                'rounded-xl border border-[color:var(--line2)] border-l-[3px] px-3.5 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]',
                m.accent,
                m.tile,
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className={cn(
                    'inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em]',
                    m.chip,
                  )}
                >
                  {m.label}
                </span>
                <CardInfoTip label={`About ${m.label}`} tip={m.tip} />
              </div>
              <p
                className={cn(
                  'mt-2.5 text-[1.75rem] font-semibold leading-none tabular-nums tracking-tight',
                  m.valueClass,
                )}
              >
                {m.value}
              </p>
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

  const segments: CategoryBarSegment[] = useMemo(() => {
    if (selected?.scoreBands?.length) {
      return selected.scoreBands
        .filter((b) => b.pct > 0)
        .map((b) => ({
          width: b.pct,
          color: SCORE_BAND_COLORS[b.label] ?? 'bg-sky-500',
          label: b.label,
          count: b.count,
        }));
    }
    return data.scoreBands
      .filter((b) => b.pct > 0)
      .map((b) => ({
        width: b.pct,
        color: SCORE_BAND_COLORS[b.key] ?? SCORE_BAND_COLORS[b.label] ?? 'bg-sky-500',
        label: b.label,
        count: b.count,
      }));
  }, [data.scoreBands, selected]);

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

const PULSE_PAGE_SIZE = 6;
const GAPS_PAGE_SIZE = 4;

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
}

function stageTone(stage: string): string {
  switch (stage) {
    case 'certified':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
    case 'ready_to_certify':
      return 'bg-amber-500/15 text-amber-800 dark:text-amber-300';
    case 'developing':
      return 'bg-sky-500/15 text-sky-800 dark:text-sky-300';
    default:
      return 'bg-slate-500/15 text-slate-700 dark:text-slate-300';
  }
}

function TeamPulseCard({ data }: { data: WorkspaceOpsData }) {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(data.pulseRows.length / PULSE_PAGE_SIZE));
  const pageRows = useMemo(() => {
    const start = (page - 1) * PULSE_PAGE_SIZE;
    return data.pulseRows.slice(start, start + PULSE_PAGE_SIZE);
  }, [data.pulseRows, page]);

  if (data.totalReps <= 0) {
    return (
      <section className={cn('flex min-h-[320px] flex-col p-6', READINESS_OPS_CARD)}>
        <div className="flex items-center gap-1">
          <h3 className="text-lg font-semibold tracking-tight text-[color:var(--t1)]">Team pulse</h3>
          <CardInfoTip
            label="About Team pulse"
            tip="Recent practice and where each rep sits in training."
          />
        </div>
        <EmptyLine>Invite reps to see stage progress and practice activity here.</EmptyLine>
        <Link
          href="/team?tab=team"
          className="mt-5 inline-flex items-center gap-1.5 text-sn-sm font-semibold text-[color:var(--blue)]"
        >
          Open team setup
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </section>
    );
  }

  return (
    <section className={cn('flex min-h-[380px] w-full flex-col overflow-hidden', READINESS_OPS_CARD)}>
      <div className="flex flex-col gap-4 border-b border-[color:var(--line2)] px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex min-w-0 items-center gap-1">
          <h3 className="text-lg font-semibold tracking-tight text-[color:var(--t1)]">Team pulse</h3>
          <CardInfoTip
            label="About Team pulse"
            tip="Recent practice and where each rep sits in training."
          />
        </div>
        <div className="flex items-center gap-4">
          <Link href="/team?tab=team" className="text-sn-sm font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]">
            Nudge
          </Link>
          <Link href="/team?tab=team" className="text-sn-sm font-semibold text-[color:var(--blue)]">
            View team
          </Link>
        </div>
      </div>

      <ul className="flex flex-wrap gap-2 px-6 py-4 sm:px-8">
        {data.stageCounts.map((s) => (
          <li
            key={s.stage}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sn-xs font-medium',
              stageTone(s.stage),
            )}
          >
            <span className="tabular-nums font-semibold">{s.count}</span>
            {s.label}
          </li>
        ))}
      </ul>

      <div className="mx-6 mb-2 min-h-0 flex-1 overflow-hidden rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] dark:bg-[color:var(--s3)]/40 sm:mx-8">
        <div className="overflow-x-auto">
          <table
            className={cn(
              'sn-table-05 sn-data-table w-full min-w-[760px] table-fixed border-collapse text-left text-sn-sm',
              TABLE_BODY_TEXT_CLASS,
            )}
          >
            <colgroup>
              <col className="w-[28%]" />
              <col className="w-[18%]" />
              <col className="w-[26%]" />
              <col className="w-[14%]" />
              <col className="w-[14%]" />
            </colgroup>
            <thead className={HATCH_LEARN_TABLE_THEAD_STICKY_CLASS}>
              <tr>
                <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, HATCH_LEARN_TABLE_HEAD_TEXT_CLASS, 'text-left')}>
                  Rep
                </th>
                <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, HATCH_LEARN_TABLE_HEAD_TEXT_CLASS, 'text-left')}>
                  Stage
                </th>
                <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, HATCH_LEARN_TABLE_HEAD_TEXT_CLASS, 'text-left')}>
                  Last practiced
                </th>
                <th
                  className={cn(
                    HATCH_LEARN_TABLE_CELL_PAD_CLASS,
                    HATCH_LEARN_TABLE_HEAD_TEXT_CLASS,
                    'text-right',
                  )}
                >
                  Avg score
                </th>
                <th
                  className={cn(
                    HATCH_LEARN_TABLE_CELL_PAD_CLASS,
                    HATCH_LEARN_TABLE_HEAD_TEXT_CLASS,
                    'text-right',
                  )}
                >
                  7 day
                </th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((row) => (
                <tr
                  key={row.userId}
                  className="border-b border-[color:var(--line2)] transition-colors hover:bg-[color:var(--s3)]/40 last:border-0"
                >
                  <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'py-3.5 align-middle')}>
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-xs font-bold text-sky-700 dark:text-sky-300">
                        {initials(row.name)}
                      </div>
                      <span className="truncate font-semibold text-[color:var(--t1)]">{row.name}</span>
                    </div>
                  </td>
                  <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'py-3.5 align-middle')}>
                    <span
                      className={cn(
                        'inline-flex rounded-full px-2.5 py-1 text-xs font-semibold',
                        stageTone(row.stage),
                      )}
                    >
                      {row.stageLabel}
                    </span>
                  </td>
                  <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'py-3.5 align-middle text-[color:var(--t2)]')}>
                    {row.lastPracticed}
                  </td>
                  <td
                    className={cn(
                      HATCH_LEARN_TABLE_CELL_PAD_CLASS,
                      'py-3.5 text-right align-middle font-semibold tabular-nums text-[color:var(--t1)]',
                    )}
                  >
                    {row.averageScore != null ? Math.round(row.averageScore) : 'None'}
                  </td>
                  <td
                    className={cn(
                      HATCH_LEARN_TABLE_CELL_PAD_CLASS,
                      'py-3.5 text-right align-middle',
                    )}
                  >
                    <div className="inline-flex w-full justify-end">
                      <Sparkline values={row.trend7d} />
                    </div>
                  </td>
                </tr>
              ))}
              {pageRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'py-10 text-center text-muted-foreground')}
                  >
                    No practice activity yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="px-6 py-4 sm:px-8">
        <DataTablePagination
          currentPage={Math.min(page, pageCount)}
          totalPages={pageCount}
          totalItems={data.pulseRows.length}
          itemsPerPage={PULSE_PAGE_SIZE}
          onPageChange={setPage}
          showWhenEmpty
        />
      </div>
    </section>
  );
}

function gapVisual(source: OpsSkillGap['source'], avgScore: number | null): {
  icon: typeof Target;
  iconTone: string;
  meta: string;
  severity: 'watch' | 'coach' | 'info';
} {
  const coach = avgScore != null && avgScore < 55;
  const watch = avgScore != null && avgScore < 70;
  if (source === 'CRM') {
    return {
      icon: MessageSquareWarning,
      iconTone: cn('ring-1 ring-inset', WORKSPACE_KPI_ICON_SHELL.sky),
      meta: 'CRM',
      severity: 'info',
    };
  }
  if (source === 'Call capture') {
    return {
      icon: Target,
      iconTone: cn('ring-1 ring-inset', WORKSPACE_KPI_ICON_SHELL.amber),
      meta: 'Calls',
      severity: watch ? 'watch' : 'info',
    };
  }
  return {
    icon: Target,
    iconTone: cn(
      'ring-1 ring-inset',
      coach
        ? WORKSPACE_KPI_ICON_SHELL.orange
        : watch
          ? WORKSPACE_KPI_ICON_SHELL.amber
          : WORKSPACE_KPI_ICON_SHELL.blue,
    ),
    meta: 'Practice',
    severity: coach ? 'coach' : watch ? 'watch' : 'info',
  };
}

function SkillGapsCard({
  gaps,
  repOptions,
}: {
  gaps: OpsSkillGap[];
  repOptions: { id: string; name: string }[];
}) {
  const [page, setPage] = useState(1);
  const [repId, setRepId] = useState<string>('all');

  const filtered = useMemo(() => {
    if (repId === 'all') return gaps;
    // When a rep is selected, prefer gaps that affect at least one person;
    // without per-rep IDs on every gap, show practice gaps first as coaching focus.
    return gaps.filter((g) => g.source === 'Practice' || g.repsAffected > 0);
  }, [gaps, repId]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / GAPS_PAGE_SIZE));
  const pageItems = useMemo(() => {
    const start = (page - 1) * GAPS_PAGE_SIZE;
    return filtered.slice(start, start + GAPS_PAGE_SIZE);
  }, [filtered, page]);

  return (
    <section className={cn('flex h-full min-h-[320px] flex-col p-6', READINESS_OPS_CARD)}>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-center gap-1">
          <h3 className="text-lg font-semibold tracking-tight text-[color:var(--t1)]">
            Skill gaps and objections
          </h3>
          <CardInfoTip
            label="About Skill gaps and objections"
            tip="Weak spots from practice and CRM. Tap one to assign training."
          />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Select
            value={repId}
            onValueChange={(v) => {
              setRepId(v);
              setPage(1);
            }}
          >
            <SelectTrigger className={cn(APP_FILTER_SELECT_TRIGGER, 'w-[11rem]')} aria-label="Filter by rep">
              <SelectValue placeholder="All reps" />
            </SelectTrigger>
            <SelectContent className={APP_FILTER_SELECT_CONTENT}>
              <SelectGroup>
                <SelectItem value="all" className={APP_FILTER_SELECT_ITEM}>
                  All reps
                </SelectItem>
                {repOptions.map((r) => (
                  <SelectItem key={r.id} value={r.id} className={APP_FILTER_SELECT_ITEM}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          {gaps.length ? (
            <Link href="/library/create" className="text-sn-sm font-semibold text-[color:var(--blue)]">
              Assign
            </Link>
          ) : null}
        </div>
      </div>

      {!filtered.length ? (
        <EmptyLine>No gaps detected yet for this view.</EmptyLine>
      ) : (
        <ul className="flex min-h-0 flex-1 flex-col gap-1">
          {pageItems.map((g) => {
            const visual = gapVisual(g.source, g.avgScore);
            const Icon = visual.icon;
            const context =
              g.repsAffected > 0
                ? `${g.repsAffected} rep${g.repsAffected === 1 ? '' : 's'}`
                : 'Needs coverage';
            const scoreBit = g.avgScore != null ? ` · avg ${Math.round(g.avgScore)}` : '';
            return (
              <li key={g.id}>
                <Link
                  href={`/library/create?from=workspace&focus=${encodeURIComponent(g.label)}`}
                  className="group flex w-full items-center gap-3.5 rounded-xl px-2 py-3 transition-colors hover:bg-[color:var(--s3)]/50"
                >
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-[10px]',
                      visual.iconTone,
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sn-sm font-medium leading-snug text-foreground">
                      {g.label}
                    </span>
                    <span className="mt-1 block truncate text-sn-xs leading-snug text-muted-foreground">
                      {visual.meta}
                      {' · '}
                      {context}
                      {scoreBit}
                      {visual.severity === 'coach' ? ' · coach soon' : ''}
                      {visual.severity === 'watch' ? ' · watch' : ''}
                    </span>
                  </span>
                  <span className="shrink-0 pl-2 text-sn-xs font-semibold tabular-nums text-[color:var(--t2)]">
                    {g.avgScore != null ? Math.round(g.avgScore) : 'None'}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 border-t border-[color:var(--line2)] pt-3">
        <DataTablePagination
          currentPage={Math.min(page, pageCount)}
          totalPages={pageCount}
          totalItems={filtered.length}
          itemsPerPage={GAPS_PAGE_SIZE}
          onPageChange={setPage}
          showWhenEmpty
        />
      </div>
    </section>
  );
}

function CallCaptureCard({ data }: { data: WorkspaceOpsData }) {
  const { connected, pending, ready } = data.callCapture;
  const sessions = useMemo(() => [...ready, ...pending], [ready, pending]);
  const repOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of sessions) {
      const name = (s.sales_rep_name || '').trim();
      if (!name) continue;
      map.set(name, name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [sessions]);
  const [repFilter, setRepFilter] = useState('all');
  const [page, setPage] = useState(1);
  const PAGE = 4;

  const filtered = useMemo(() => {
    if (repFilter === 'all') return sessions;
    return sessions.filter((s) => (s.sales_rep_name || '').trim() === repFilter);
  }, [sessions, repFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE));
  const pageRows = useMemo(() => {
    const start = (page - 1) * PAGE;
    return filtered.slice(start, start + PAGE);
  }, [filtered, page]);

  if (!connected && !data.callCaptureLoading) {
    return (
      <OpsCard
        title="Call capture"
        info="Link a call source to review live calls here."
        className="min-h-[320px]"
      >
        <Link
          href="/settings/integrations?tab=call-capture"
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-4 py-2.5 text-sn-sm font-semibold text-white"
        >
          Connect a source
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </OpsCard>
    );
  }

  return (
    <OpsCard
      title="Call capture"
      info="Recent live calls ready for review and coaching."
      className="min-h-[320px]"
      action={
        <Link href="/home/call-insights" className="text-sn-sm font-medium text-[color:var(--blue)]">
          Open inbox
        </Link>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Select
          value={repFilter}
          onValueChange={(v) => {
            setRepFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className={cn(APP_FILTER_SELECT_TRIGGER, 'w-[12rem]')} aria-label="Filter call capture by rep">
            <SelectValue placeholder="All reps" />
          </SelectTrigger>
          <SelectContent className={APP_FILTER_SELECT_CONTENT}>
            <SelectGroup>
              <SelectItem value="all" className={APP_FILTER_SELECT_ITEM}>
                All reps
              </SelectItem>
              {repOptions.map((r) => (
                <SelectItem key={r.id} value={r.id} className={APP_FILTER_SELECT_ITEM}>
                  {r.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <span className="rounded-full bg-sky-500/12 px-2.5 py-1 text-sn-xs font-medium tabular-nums text-sky-800 dark:text-sky-300">
          {pending.length} waiting
        </span>
        <span className="rounded-full bg-emerald-500/12 px-2.5 py-1 text-sn-xs font-medium tabular-nums text-emerald-800 dark:text-emerald-300">
          {ready.length} ready
        </span>
      </div>

      {pageRows.length ? (
        <ul className="min-h-0 flex-1 space-y-1">
          {pageRows.map((s) => (
            <li key={s.id}>
              <Link
                href={`/home/call-insights/${encodeURIComponent(s.id)}`}
                className="flex items-center justify-between gap-3 rounded-xl px-2 py-3 text-sn-sm transition-colors hover:bg-[color:var(--s3)]/50"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium text-[color:var(--t1)]">
                    {s.sales_rep_name || 'Rep'}
                  </span>
                  <span className="mt-0.5 block truncate text-sn-xs text-muted-foreground">
                    {s.client_name || s.channel}
                  </span>
                </span>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-2.5 py-1 text-sn-xs font-semibold',
                    s.state === 'RELEASED_TO_ADMIN'
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-500/12 text-amber-800 dark:text-amber-300',
                  )}
                >
                  {s.state === 'RELEASED_TO_ADMIN' ? 'Coach' : 'Review'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sn-sm text-[color:var(--t3)]">No sessions waiting for this filter.</p>
      )}

      <div className="mt-4 border-t border-[color:var(--line2)] pt-3">
        <DataTablePagination
          currentPage={Math.min(page, pageCount)}
          totalPages={pageCount}
          totalItems={filtered.length}
          itemsPerPage={PAGE}
          onPageChange={setPage}
          showWhenEmpty
        />
      </div>
    </OpsCard>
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
  const sectionRef = useRef<HTMLElement | null>(null);
  const [remoteEnabled, setRemoteEnabled] = useState(false);

  // Defer heavy voice/CRM/billing until the ops block is near the viewport so
  // Training improvement and KPIs get bandwidth first.
  useEffect(() => {
    const el = sectionRef.current;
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
      // Smaller margin so KPIs + Training chart get the first wave of bandwidth.
      { rootMargin: '120px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const data = useWorkspaceOpsData({
    dateRange,
    dashboard,
    cc,
    teamAnalytics,
    enrolledProgressReps,
    remoteEnabled,
  });

  const showActiveReps = data.totalReps > 0;
  const showPlan = Boolean(data.plan);

  const topGridCols = useMemo(() => {
    const n = 1 + (showActiveReps ? 1 : 0) + (showPlan ? 1 : 0);
    if (n >= 3) return 'lg:grid-cols-3';
    if (n === 2) return 'lg:grid-cols-2';
    return 'lg:grid-cols-1';
  }, [showActiveReps, showPlan]);

  return (
    <section
      ref={sectionRef}
      aria-label="Workspace operations"
      className={cn('min-w-0 space-y-6 pb-4', className)}
    >
      <div className="mb-1 mt-1">
        <p className="text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
          Team operations
        </p>
        <h2 className="mt-1 text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-lg">
          Practice, training, and coaching at a glance
        </h2>
      </div>

      <div className={cn('grid grid-cols-1 items-stretch gap-5', topGridCols)}>
        {showActiveReps ? <ActiveRepsCard data={data} /> : null}
        <AvgPracticeScoreCard data={data} dateRange={dateRange} />
        {showPlan ? <PlanUsageCard data={data} /> : null}
      </div>

      <div className="grid grid-cols-1 gap-5">
        <TeamPulseCard data={data} />
      </div>

      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-2">
        <SkillGapsCard
          gaps={data.gaps}
          repOptions={data.pulseRows.map((r) => ({ id: r.userId, name: r.name }))}
        />
        <CallCaptureCard data={data} />
      </div>

      <div className="grid grid-cols-1 gap-5">
        <FlockOverviewPanel
          drops={data.flock.drops}
          news={data.flock.news}
          mentionDrops={data.flock.mentionDrops}
          mentionNotifications={data.flock.mentionNotifications}
          loading={data.flockLoading}
        />
      </div>
    </section>
  );
}
