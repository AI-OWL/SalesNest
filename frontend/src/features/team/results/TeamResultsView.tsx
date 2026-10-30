'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  ChevronRight,
  Gauge,
  Info,
  PhoneCall,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { ANALYTICS_PAGE_ROOT_CLASS } from '@/components/analytics/analyticsUi';
import { AnalyticsDateRangeControl } from '@/components/analytics/AnalyticsDateRangeControl';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  DEFAULT_ANALYTICS_DATE_RANGE,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import {
  fetchCoursesSection,
  fetchTeamResults,
  type TeamResultsPersonRow,
  type TeamResultsSkillCell,
  type TeamResultsSkillRow,
  type TeamResultsTrendPayload,
} from '@/features/hatch-admin/api';

// ─────────────────────────────────────────────────────────────────────────────
// Small shared bits
// ─────────────────────────────────────────────────────────────────────────────

function SectionCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: typeof BarChart3;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 pb-5 pt-5 shadow-sm">
      <div className="mb-3 flex items-center gap-3">
        <span className="flex size-8 items-center justify-center rounded-lg bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]">
          <Icon className="size-3.5 text-[color:var(--blue)]" />
        </span>
        <div>
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">{title}</h2>
          {description ? <p className="text-sn-xs text-[color:var(--t2)]">{description}</p> : null}
        </div>
      </div>
      {children}
    </div>
  );
}

function InfoTip({ text }: { text: string }) {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[color:var(--t3)] transition-colors hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35"
            aria-label="About this page"
          >
            <Info className="size-4" strokeWidth={2} aria-hidden />
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="max-w-[260px] px-2.5 py-1.5">
          <p className="text-xs leading-snug text-popover-foreground">{text}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function formatDate(value: string | null): string {
  if (!value) return 'No practice yet';
  return new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase() || '??';
}

type ReadinessStyle = { bg: string; color: string };
const READINESS_STYLES: Record<string, ReadinessStyle> = {
  'Ready to sell': { bg: 'rgba(48,209,88,0.1)', color: 'var(--g)' },
  Stuck: { bg: 'rgba(255,69,58,0.1)', color: 'var(--r)' },
  'Not started': { bg: 'var(--s3)', color: 'var(--t2)' },
  'In training': { bg: 'rgba(79,142,247,0.12)', color: 'var(--blue)' },
};

// ─────────────────────────────────────────────────────────────────────────────
// Tab strip — matches the app's own pill tab-bar convention (TeamManagerTabBar),
// never a black/dark pill.
// ─────────────────────────────────────────────────────────────────────────────

type ResultsTabId = 'people' | 'skills' | 'training';

const TABS: { id: ResultsTabId; label: string; icon: typeof Users }[] = [
  { id: 'people', label: 'People', icon: Users },
  { id: 'skills', label: 'Skills', icon: Gauge },
  { id: 'training', label: 'Training content', icon: BookOpen },
];

function ResultsTabBar({ active, onChange }: { active: ResultsTabId; onChange: (t: ResultsTabId) => void }) {
  return (
    <div
      role="tablist"
      aria-label="Team Results views"
      className="inline-flex items-center gap-0.5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-0.5"
    >
      {TABS.map((tab) => {
        const selected = active === tab.id;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={cn(
              'inline-flex items-center gap-2 rounded-[8px] px-3.5 py-2 text-sn-sm font-semibold transition-all duration-150',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-1 focus-visible:ring-offset-[color:var(--s1)]',
              selected
                ? 'bg-[color:var(--blue)] text-white shadow-[0_1px_2px_rgba(0,0,0,0.14)]'
                : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
            )}
          >
            <Icon className="size-4 shrink-0 opacity-90" aria-hidden />
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Trend section — "is the team getting better?"
// ─────────────────────────────────────────────────────────────────────────────

function TrendSection({
  trend,
  loading,
}: {
  trend: TeamResultsTrendPayload | undefined;
  loading: boolean;
}) {
  const scoreTone = (() => {
    if (!trend?.delta) return 'neutral' as const;
    return trend.delta > 0 ? ('up' as const) : ('down' as const);
  })();
  const volumeDelta = trend ? trend.current_call_volume - trend.prior_call_volume : null;
  const volumeTone = (() => {
    if (!volumeDelta) return 'neutral' as const;
    return volumeDelta > 0 ? ('up' as const) : ('down' as const);
  })();

  const hasSeries = (trend?.series.length ?? 0) > 0;

  return (
    <SectionCard icon={TrendingIcon} title="Is the team getting better?" description="Team average score and call volume vs. the prior period">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <WorkspaceKpiStatisticCard
          title="Average score"
          valueDisplay={trend?.current_avg_score != null ? String(Math.round(trend.current_avg_score)) : '--'}
          deltaDisplay={
            trend?.has_prior_data && trend.delta != null
              ? `${trend.delta > 0 ? '+' : ''}${trend.delta}`
              : undefined
          }
          tone={scoreTone}
          priorDisplay={
            trend?.has_prior_data
              ? `${trend.prior_avg_score != null ? Math.round(trend.prior_avg_score) : '--'} in prior period`
              : 'Nothing scored in the previous period to compare yet'
          }
          headerIcon={Gauge}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.blue}
          loading={loading}
        />
        <WorkspaceKpiStatisticCard
          title="Call volume"
          valueDisplay={trend ? String(trend.current_call_volume) : '--'}
          deltaDisplay={
            trend?.has_prior_data && volumeDelta != null
              ? `${volumeDelta > 0 ? '+' : ''}${volumeDelta}`
              : undefined
          }
          tone={volumeTone}
          priorDisplay={
            trend?.has_prior_data
              ? `${trend.prior_call_volume} in prior period`
              : 'Nothing scored in the previous period to compare yet'
          }
          headerIcon={PhoneCall}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.violet}
          loading={loading}
        />
      </div>

      <div className="mt-4 h-64 w-full">
        {loading ? (
          <div className="h-full w-full animate-pulse rounded-xl bg-[color:var(--s3)]" />
        ) : hasSeries ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={trend!.series} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="teamResultsScoreFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--line2)" strokeDasharray="3 4" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10, fill: 'var(--t3)' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: string) => new Date(v).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                minTickGap={24}
              />
              <YAxis
                yAxisId="score"
                domain={[0, 100]}
                ticks={[0, 25, 50, 75, 100]}
                tick={{ fontSize: 10, fill: 'var(--t3)' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis yAxisId="volume" orientation="right" hide />
              <RechartsTooltip
                cursor={{ stroke: 'var(--line)' }}
                content={({ active, payload }) => {
                  const p = active ? payload?.[0]?.payload : undefined;
                  if (!p) return null;
                  return (
                    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 shadow-lg">
                      <p className="text-sn-xs text-[color:var(--t2)]">
                        {new Date(p.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                      </p>
                      <p className="text-sn-sm font-bold tabular-nums text-[color:var(--t1)]">
                        {p.avg_score != null ? `${p.avg_score}/100` : 'No scored calls'}
                      </p>
                      <p className="text-sn-xs text-[color:var(--t3)]">{p.call_count} call{p.call_count === 1 ? '' : 's'}</p>
                    </div>
                  );
                }}
              />
              <Bar yAxisId="volume" dataKey="call_count" fill="var(--s4)" radius={[3, 3, 0, 0]} barSize={10} />
              <Area
                yAxisId="score"
                type="monotone"
                dataKey="avg_score"
                stroke="var(--blue)"
                strokeWidth={2.5}
                fill="url(#teamResultsScoreFill)"
                dot={{ r: 3, fill: 'var(--blue)', strokeWidth: 0 }}
                connectNulls
              />
              <Line yAxisId="score" type="monotone" dataKey="avg_score" stroke="transparent" dot={false} legendType="none" />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="text-sn-sm font-medium text-[color:var(--t1)]">No scored calls in this period</p>
            <p className="mt-1 text-sn-xs text-[color:var(--t3)]">Scores will chart here once your team completes calls.</p>
          </div>
        )}
      </div>
    </SectionCard>
  );
}

const TrendingIcon = BarChart3;

// ─────────────────────────────────────────────────────────────────────────────
// People table — "who needs attention, and why"
// ─────────────────────────────────────────────────────────────────────────────

function PeopleTable({ people, loading }: { people: TeamResultsPersonRow[]; loading: boolean }) {
  if (loading) {
    return <div className="h-72 w-full animate-pulse rounded-xl bg-[color:var(--s3)]" />;
  }
  if (people.length === 0) {
    return (
      <div className="px-[18px] py-10 text-center">
        <Users className="mx-auto mb-3 h-9 w-9" style={{ color: 'var(--t3)' }} aria-hidden />
        <p className="text-sn-xs" style={{ color: 'var(--t3)' }}>No reps on this team yet.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="sn-table-05 w-full min-w-[900px] text-sm">
        <thead>
          <tr className="border-b border-[color:var(--line)]" style={{ background: 'var(--s3)' }}>
            {['Rep', 'Score', 'Change', 'Practice calls', 'Last practiced', 'Course progress', 'Readiness', 'Weakest skill', 'Real calls'].map((h) => (
              <th key={h} className="px-[14px] py-2.5 text-left text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {people.map((rep) => {
            const readiness = READINESS_STYLES[rep.readiness_label] ?? READINESS_STYLES['Not started']!;
            const deltaTone = rep.score_delta == null ? null : rep.score_delta > 0 ? 'var(--g)' : rep.score_delta < 0 ? 'var(--r)' : 'var(--t2)';
            return (
              <tr key={rep.user_id} className="border-b border-[color:var(--line)] transition-colors duration-150 last:border-0 hover:bg-[color:var(--s3)]">
                <td className="px-[14px] py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex size-7 shrink-0 items-center justify-center rounded-full text-sn-xs font-bold"
                      style={{ background: 'rgba(79,142,247,0.12)', color: 'var(--blue)' }}
                    >
                      {getInitials(rep.full_name)}
                    </span>
                    <span className="truncate text-sn-xs font-medium" style={{ color: 'var(--t1)' }}>{rep.full_name}</span>
                  </div>
                </td>
                <td className="px-[14px] py-2.5 text-sn-xs tabular-nums" style={{ color: 'var(--t1)' }}>
                  {rep.avg_score != null ? Math.round(rep.avg_score) : <span style={{ color: 'var(--t3)' }}>No calls yet</span>}
                </td>
                <td className="px-[14px] py-2.5 text-sn-xs tabular-nums" style={{ color: deltaTone ?? 'var(--t3)' }}>
                  {rep.score_delta != null ? `${rep.score_delta > 0 ? '+' : ''}${rep.score_delta}` : 'Not enough data'}
                </td>
                <td className="px-[14px] py-2.5 text-sn-xs tabular-nums" style={{ color: 'var(--t2)' }}>{rep.practice_call_count}</td>
                <td className="px-[14px] py-2.5 text-sn-xs" style={{ color: 'var(--t2)' }}>{formatDate(rep.last_practice_at)}</td>
                <td className="px-[14px] py-2.5">
                  <div className="flex max-w-[140px] items-center gap-2.5">
                    <div className="h-[3px] flex-1 overflow-hidden rounded-sm" style={{ background: 'var(--s4)' }}>
                      <div
                        className="h-full rounded-sm transition-all duration-500"
                        style={{ width: `${Math.min(rep.course_progress_percent, 100)}%`, background: rep.course_progress_percent >= 100 ? 'var(--g)' : 'var(--blue)' }}
                      />
                    </div>
                    <span className="w-9 text-right text-sn-xs tabular-nums" style={{ color: 'var(--t2)' }}>{rep.course_progress_percent}%</span>
                  </div>
                </td>
                <td className="px-[14px] py-2.5">
                  <span
                    className="inline-flex flex-col items-start rounded-full px-2 py-0.5 text-sn-xs font-medium"
                    style={{ background: readiness.bg, color: readiness.color }}
                  >
                    {rep.readiness_label}
                  </span>
                  {rep.readiness_detail ? (
                    <div className="mt-0.5 text-sn-xs" style={{ color: 'var(--t3)' }}>{rep.readiness_detail}</div>
                  ) : null}
                </td>
                <td className="px-[14px] py-2.5 text-sn-xs" style={{ color: 'var(--t2)' }}>
                  {rep.weakest_skill ? `${rep.weakest_skill} (${rep.weakest_skill_score})` : 'No calls yet'}
                </td>
                <td className="px-[14px] py-2.5 text-sn-xs tabular-nums" style={{ color: 'var(--t2)' }}>{rep.real_call_count}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Skills grid — "which skill is weak, and who is behind"
// ─────────────────────────────────────────────────────────────────────────────

function skillCellDisplay(cell: TeamResultsSkillCell | undefined): string {
  if (!cell || cell.avg_score == null) return 'No calls';
  return String(Math.round(cell.avg_score));
}

function SkillsGrid({
  rows,
  teamAverage,
  loading,
}: {
  rows: TeamResultsSkillRow[];
  teamAverage: TeamResultsSkillRow | null;
  loading: boolean;
}) {
  if (loading) {
    return <div className="h-72 w-full animate-pulse rounded-xl bg-[color:var(--s3)]" />;
  }
  if (rows.length === 0) {
    return (
      <div className="px-[18px] py-10 text-center">
        <Gauge className="mx-auto mb-3 h-9 w-9" style={{ color: 'var(--t3)' }} aria-hidden />
        <p className="text-sn-xs" style={{ color: 'var(--t3)' }}>No scored calls yet.</p>
      </div>
    );
  }

  const allRows = teamAverage ? [...rows, teamAverage] : rows;

  return (
    <div className="overflow-x-auto">
      <table className="sn-table-05 w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-[color:var(--line)]" style={{ background: 'var(--s3)' }}>
            {['Rep', 'Overall', 'Objection handling', 'Tonality', 'Pacing'].map((h) => (
              <th key={h} className="px-[14px] py-2.5 text-left text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {allRows.map((row) => {
            const isAverage = row.user_id === 'team-average';
            return (
              <tr
                key={row.user_id}
                className={cn(
                  'border-b border-[color:var(--line)] last:border-0',
                  isAverage ? 'bg-[color:var(--s3)]' : 'hover:bg-[color:var(--s3)]',
                )}
              >
                <td className={cn('px-[14px] py-2.5 text-sn-xs', isAverage ? 'font-bold' : 'font-medium')} style={{ color: 'var(--t1)' }}>
                  {row.full_name}
                </td>
                <td className="px-[14px] py-2.5 text-sn-xs tabular-nums" style={{ color: 'var(--t1)' }}>{skillCellDisplay(row.overall)}</td>
                <td className="px-[14px] py-2.5 text-sn-xs tabular-nums" style={{ color: 'var(--t1)' }}>{skillCellDisplay(row.objection_handling)}</td>
                <td className="px-[14px] py-2.5 text-sn-xs tabular-nums" style={{ color: 'var(--t1)' }}>{skillCellDisplay(row.tonality)}</td>
                <td className="px-[14px] py-2.5 text-sn-xs tabular-nums" style={{ color: 'var(--t1)' }}>{skillCellDisplay(row.pacing)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Training content — "which lesson is the problem"
// ─────────────────────────────────────────────────────────────────────────────

function TrainingContentTab({ range }: { range: AnalyticsDateRange }) {
  const { data, isLoading } = useQuery({
    queryKey: ['team-results-courses-section', range],
    queryFn: async () => {
      const res = await fetchCoursesSection(range);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load training content');
      return res.data;
    },
  });

  const lessons = data?.lessons ?? [];
  const dropoffByModule = useMemo(() => {
    const map = new Map<string, number | null>();
    (data?.dropoff_by_module ?? []).forEach((d: { module_id: string; dropoff_pct: number | null }) =>
      map.set(d.module_id, d.dropoff_pct ?? null),
    );
    return map;
  }, [data]);

  if (isLoading) {
    return <div className="h-72 w-full animate-pulse rounded-xl bg-[color:var(--s3)]" />;
  }
  if (lessons.length === 0) {
    return (
      <div className="px-[18px] py-10 text-center">
        <BookOpen className="mx-auto mb-3 h-9 w-9" style={{ color: 'var(--t3)' }} aria-hidden />
        <p className="text-sn-xs" style={{ color: 'var(--t3)' }}>No lessons published yet.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="sn-table-05 w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b border-[color:var(--line)]" style={{ background: 'var(--s3)' }}>
            {['Lesson', 'Pass rate', 'Avg. tries to pass', 'Dropoff'].map((h) => (
              <th key={h} className="px-[14px] py-2.5 text-left text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lessons.map((lesson: Record<string, unknown>) => {
            const moduleId = String(lesson.module_id ?? '');
            const dropoff = dropoffByModule.get(moduleId);
            const passRate = lesson.pass_rate as number | null | undefined;
            const avgAttempts = lesson.avg_attempts as number | null | undefined;
            return (
              <tr key={moduleId} className="border-b border-[color:var(--line)] transition-colors duration-150 last:border-0 hover:bg-[color:var(--s3)]">
                <td className="px-[14px] py-2.5 text-sn-xs font-medium" style={{ color: 'var(--t1)' }}>{String(lesson.title ?? 'Untitled lesson')}</td>
                <td className="px-[14px] py-2.5 text-sn-xs tabular-nums" style={{ color: 'var(--t1)' }}>
                  {passRate != null ? `${passRate}%` : 'No attempts yet'}
                </td>
                <td className="px-[14px] py-2.5 text-sn-xs tabular-nums" style={{ color: 'var(--t1)' }}>
                  {avgAttempts != null ? avgAttempts.toFixed(1) : 'No attempts yet'}
                </td>
                <td className="px-[14px] py-2.5 text-sn-xs tabular-nums" style={{ color: dropoff != null && dropoff > 30 ? 'var(--r)' : 'var(--t2)' }}>
                  {dropoff != null ? `${Math.round(dropoff)}%` : 'Not enough data'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────────────────

export default function TeamResultsView() {
  const [range, setRange] = useState<AnalyticsDateRange>(DEFAULT_ANALYTICS_DATE_RANGE);
  const [tab, setTab] = useState<ResultsTabId>('people');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['team-results', range],
    queryFn: async () => {
      const res = await fetchTeamResults(range);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load team results');
      return res.data;
    },
  });

  const trend = data?.trend;
  const people = data?.people ?? [];
  const skills = data?.skills;

  return (
    <div className={cn('w-full bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY, ANALYTICS_PAGE_ROOT_CLASS)}>
      <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
        <header className="flex flex-col gap-5 border-b border-[color:var(--line2)] pb-6">
          <div className="mb-1 flex items-center gap-1.5 text-sn-xs text-[color:var(--t2)]">
            <Link href="/team" className="inline-flex items-center gap-1 transition-colors hover:text-[color:var(--t1)]">
              <ArrowLeft className="size-3" aria-hidden /> Team
            </Link>
            <ChevronRight className="size-3 opacity-40" aria-hidden />
            <span className="text-[color:var(--t1)]">Team Results</span>
          </div>

          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <h1 className="text-[clamp(1.35rem,2.8vw,1.75rem)] font-bold tracking-[-0.04em] text-[color:var(--t1)]">
                Team Results
              </h1>
              <InfoTip text="Is the team getting better, which rep needs attention and why, which skill is weak, and which lesson is the problem — built from real practice and uploaded calls, never estimated." />
            </div>

            <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
              <AnalyticsDateRangeControl value={range} onChange={setRange} ariaLabel="Team Results time range" />
            </div>
          </div>
        </header>

        {isError ? (
          <div className="mt-5 flex items-start gap-3 rounded-lg border border-red-500/20 bg-red-500/5 px-4 py-3">
            <p className="text-sn-sm text-[color:var(--t1)]">
              Could not load team results.{' '}
              <button type="button" onClick={() => refetch()} className="font-semibold text-[color:var(--blue)] underline-offset-2 hover:underline">
                Retry
              </button>
            </p>
          </div>
        ) : null}

        {isLoading && !data ? (
          <RouteMorphLoading label="Loading team results" variant="embedded" />
        ) : (
          <div className="mt-5 space-y-5">
            <TrendSection trend={trend} loading={isLoading} />

            <div>
              <ResultsTabBar active={tab} onChange={setTab} />
            </div>

            {tab === 'people' ? (
              <SectionCard icon={Users} title="Who needs attention, and why" description="Score trend, readiness, and the weakest skill for every rep on the team">
                <PeopleTable people={people} loading={isLoading} />
              </SectionCard>
            ) : null}

            {tab === 'skills' ? (
              <SectionCard icon={Gauge} title="Which skill is weak, and who is behind" description="Tonality, pacing, and objection handling are the only scores we actually measure">
                <SkillsGrid rows={skills?.rows ?? []} teamAverage={skills?.team_average ?? null} loading={isLoading} />
              </SectionCard>
            ) : null}

            {tab === 'training' ? (
              <SectionCard icon={BookOpen} title="Which lesson is the problem" description="Pass rate, tries-to-pass, and dropoff by lesson">
                <TrainingContentTab range={range} />
              </SectionCard>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
