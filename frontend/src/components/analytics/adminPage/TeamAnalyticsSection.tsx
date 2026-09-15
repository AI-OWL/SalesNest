'use client';

import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  A_BODY,
  A_FOCUS,
  A_ITEM,
  A_META,
  AllClearNote,
  AnalyticsCard,
  CHART_AXIS,
  CHART_CURSOR,
  CHART_GRID,
  ChartTooltip,
  CountPill,
  EmptyPanel,
  ListPanel,
  ViewMotion,
  SparseChartSummary,
  TrendSparkline,
  ChartAreaGradientDef,
  CHART_AREA_DOT,
  CHART_AREA_ACTIVE_DOT,
  CHART_AREA_STROKE_WIDTH,
  CHART_SPARSE_MIN_POINTS,
  type AnalyticsTone,
} from '@/components/analytics/analyticsUi';
import {
  ADMIN_BAR_TRACK,
  ADMIN_DENSE_GAP,
  ADMIN_DENSE_STACK,
  ADMIN_EMPTY,
  ADMIN_SECTION_TITLE,
  AdminBlock,
  AdminDenseDelta,
  AdminDenseKpi,
  AdminDetailTable,
  AdminHBarChart,
  AdminIndexCell,
  AdminPill,
  AdminSurfacePanel,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { ManagerIndividualPanel } from '@/components/analytics/manager/ManagerIndividualPanel';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { Input } from '@/components/ui/input';
import type { HatchRepProgressRow, HatchTeamHeatmapCell } from '@/features/hatch-admin/api';
import {
  ANALYTICS_MEMBER_STALE_MS,
  analyticsMemberQueryKey,
  loadMemberAnalyticsSlice,
} from '@/lib/analytics/analyticsQuery';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import {
  type ManagerBrief,
  type TrafficTile,
  stageFor,
} from '@/lib/analytics/buildManagerBrief';
import { cn } from '@/lib/utils';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Clock,
  Gauge,
  GraduationCap,
  Search,
  Target,
  TrendingUp,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'framer-motion';

const KPI_TILE_IDS = ['at_risk', 'ready', 'live_score', 'ramp', 'coaching'] as const;

const KPI_META: Record<
  (typeof KPI_TILE_IDS)[number],
  { icon: LucideIcon; shell: string }
> = {
  at_risk: { icon: AlertTriangle, shell: WORKSPACE_KPI_ICON_SHELL.orange },
  ready: { icon: GraduationCap, shell: WORKSPACE_KPI_ICON_SHELL.emerald },
  live_score: { icon: Gauge, shell: WORKSPACE_KPI_ICON_SHELL.sky },
  ramp: { icon: UserPlus, shell: WORKSPACE_KPI_ICON_SHELL.violet },
  coaching: { icon: Target, shell: WORKSPACE_KPI_ICON_SHELL.amber },
};

const STATUS_LABEL: Record<string, string> = {
  enrolled: 'Enrolled',
  in_progress: 'In progress',
  completed: 'Completed',
  graduated: 'Certified',
};

const QUEUE_PRIORITY: Record<
  string,
  { label: string; tone: AnalyticsTone; color: string }
> = {
  talk: { label: 'Talk today', tone: 'red', color: 'var(--r)' },
  unblock: { label: 'Unblock', tone: 'amber', color: 'var(--a)' },
  practice: { label: 'Assign practice', tone: 'info', color: 'var(--blue)' },
};

const TILE_TONE: Record<TrafficTile['tone'], AnalyticsTone> = {
  green: 'green',
  yellow: 'amber',
  red: 'red',
  neutral: 'neutral',
};

function initials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function formatWhen(iso?: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Never';
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 14) return `${days}d ago`;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function idleDays(iso?: string | null): number {
  if (!iso) return 999;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return 999;
  return Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
}

function scoreFill(score: number, tone: string): string {
  if (tone === 'Strongest' || tone === 'Scored') return 'var(--g)';
  if (tone === 'Weakest') return 'var(--a)';
  return 'var(--blue)';
}

function skillBarDetailLines(
  bar: {
    name: string;
    details?: {
      moduleTitle: string;
      avgScore: number;
      sampleCount: number;
      weakestReps: { name: string; score: number }[];
    }[];
  },
  tone: string,
): string[] {
  const details = bar.details ?? [];
  const modules =
    tone === 'Weakest'
      ? details.slice(0, 6)
      : [...details].sort((a, b) => b.avgScore - a.avgScore).slice(0, 6);
  const noun = bar.name === 'Objections' ? 'objection' : 'module';
  return modules.map((d) => {
    const people = d.weakestReps
      .slice(0, 3)
      .map((p) => `${p.name} ${p.score}`)
      .join(' · ');
    return `${d.moduleTitle} · ${noun} avg ${d.avgScore} (${d.sampleCount})${people ? ` · ${people}` : ''}`;
  });
}

type WorkspaceKpis = {
  enrolled_delta?: number | null;
  avg_completion_delta?: number | null;
  sessions_delta?: number | null;
  graduated_delta?: number | null;
} | null;

type Props = {
  reps: HatchRepProgressRow[];
  heatmap: HatchTeamHeatmapCell[];
  completion: { date: string; completion_pct: number; new_completions?: number }[];
  flaggedIds: Set<string>;
  teamFiltered: boolean;
  dateRange: AnalyticsDateRange;
  managerBrief: ManagerBrief | null;
  workspaceKpis?: WorkspaceKpis;
  scoreDistribution?: { label: string; count: number }[];
};

export function TeamAnalyticsSection({
  reps,
  heatmap,
  completion,
  flaggedIds,
  teamFiltered,
  dateRange,
  managerBrief,
  workspaceKpis = null,
  scoreDistribution = [],
}: Props) {
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [rosterQuery, setRosterQuery] = useState('');
  const [rosterFilter, setRosterFilter] = useState<'all' | 'attention' | 'pending'>('all');
  const [openTile, setOpenTile] = useState<TrafficTile['id'] | null>(null);
  const [skillFocus, setSkillFocus] = useState<string | null>(null);

  const memberQuery = useQuery({
    queryKey: analyticsMemberQueryKey(selectedMemberId ?? '', dateRange),
    queryFn: () => loadMemberAnalyticsSlice(selectedMemberId!, dateRange),
    enabled: Boolean(selectedMemberId),
    staleTime: ANALYTICS_MEMBER_STALE_MS,
    placeholderData: keepPreviousData,
  });

  const brief = managerBrief;
  const selectedRep = reps.find((r) => r.user_id === selectedMemberId) ?? null;
  const activeTile = brief?.tiles.find((t) => t.id === openTile) ?? null;

  const attentionIds = useMemo(() => {
    const ids = new Set<string>();
    for (const id of flaggedIds) ids.add(id);
    for (const row of brief?.morningQueue ?? []) {
      if (row.priority === 'talk' || row.priority === 'unblock') ids.add(row.userId);
    }
    return ids;
  }, [flaggedIds, brief?.morningQueue]);

  const trend = useMemo(
    () =>
      completion.map((row) => ({
        label: String(row.date).slice(5),
        completion: Math.round(row.completion_pct),
        newCompletions: Math.max(0, Math.round(row.new_completions ?? 0)),
      })),
    [completion],
  );

  const trendDomainMax = useMemo(() => {
    if (trend.length === 0) return 100;
    const max = Math.max(...trend.map((t) => t.completion), 0);
    if (max <= 0) return 20;
    return Math.min(100, Math.ceil((max * 1.3) / 10) * 10);
  }, [trend]);

  const newCompletionsMax = useMemo(() => {
    const max = Math.max(...trend.map((t) => t.newCompletions), 0);
    return Math.max(3, max + 1);
  }, [trend]);

  const skillBars = useMemo(() => {
    const leak = brief?.skillLeak;
    if (!leak) return [];
    if (leak.strongest.name === leak.weakest.name && !leak.ok) {
      return [
        {
          tone: 'Scored',
          name: leak.strongest.name,
          score: leak.strongest.score,
          details: leak.strongest.details ?? [],
        },
      ];
    }
    return [
      {
        tone: 'Strongest',
        name: leak.strongest.name,
        score: leak.strongest.score,
        details: leak.strongest.details ?? [],
      },
      ...(leak.ok
        ? [{ tone: 'Typical', name: leak.ok.name, score: leak.ok.score, details: leak.ok.details ?? [] }]
        : []),
      {
        tone: 'Weakest',
        name: leak.weakest.name,
        score: leak.weakest.score,
        details: leak.weakest.details ?? [],
      },
    ];
  }, [brief?.skillLeak]);

  const rampDistChart = useMemo(
    () =>
      (brief?.rampDistribution ?? []).map((b) => ({
        name: b.label,
        count: b.count,
      })),
    [brief?.rampDistribution],
  );

  const trendByUser = useMemo(() => {
    const map = new Map<string, ManagerBrief['repTrends'][number]>();
    for (const row of brief?.repTrends ?? []) map.set(row.userId, row);
    return map;
  }, [brief?.repTrends]);

  const kpiMeta = useMemo(() => {
    const callDeltas = (brief?.repTrends ?? [])
      .map((r) => r.wowScoreDelta)
      .filter((d): d is number => d != null);
    const callDelta =
      callDeltas.length > 0
        ? Math.round(callDeltas.reduce((a, b) => a + b, 0) / callDeltas.length)
        : null;

    const callSparkDates = new Map<string, { sum: number; n: number }>();
    for (const row of brief?.repTrends ?? []) {
      for (const p of row.points) {
        if (p.avgScore == null) continue;
        const cur = callSparkDates.get(p.date) ?? { sum: 0, n: 0 };
        cur.sum += p.avgScore;
        cur.n += 1;
        callSparkDates.set(p.date, cur);
      }
    }
    const callSpark = [...callSparkDates.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => Math.round(v.sum / v.n));

    const rampDelta =
      trend.length >= 2
        ? Math.round((trend[trend.length - 1]?.completion ?? 0) - (trend[0]?.completion ?? 0))
        : null;

    return {
      at_risk: {
        delta: null as number | null,
        invert: true,
        spark: undefined as number[] | undefined,
        stroke: 'var(--r)',
      },
      ready: {
        delta: workspaceKpis?.graduated_delta ?? null,
        invert: false,
        spark: undefined as number[] | undefined,
        stroke: 'var(--g)',
      },
      live_score: {
        delta: callDelta,
        invert: false,
        spark: callSpark.length >= 2 ? callSpark : undefined,
        stroke: 'var(--blue)',
      },
      ramp: {
        delta: rampDelta,
        invert: false,
        spark: trend.map((t) => t.completion),
        stroke: 'var(--blue)',
        deltaSuffix: ' pts',
      },
      coaching: {
        delta: null as number | null,
        invert: true,
        spark: undefined as number[] | undefined,
        stroke: 'var(--a)',
      },
    } as const;
  }, [brief?.repTrends, trend, workspaceKpis?.graduated_delta]);

  const stuckByUser = useMemo(() => {
    const map = new Map<string, string>();
    for (const cell of heatmap) {
      const st = (cell.status || '').toLowerCase();
      const health = (cell.workspace_health_status || '').toLowerCase();
      const stuck =
        st === 'failed' || st === 'in_progress' || health === 'behind' || health === 'at_risk';
      if (!stuck) continue;
      if (!map.has(cell.user_id)) {
        map.set(cell.user_id, cell.module_title?.trim() || 'Lesson');
      }
    }
    return map;
  }, [heatmap]);

  const scoreDistChart = useMemo(
    () =>
      scoreDistribution.map((b) => ({
        name: b.label,
        count: b.count,
        full: b.label,
      })),
    [scoreDistribution],
  );

  const roster = useMemo(() => {
    const q = rosterQuery.trim().toLowerCase();
    const rows = reps.filter((r) => {
      if (rosterFilter === 'attention' && !attentionIds.has(r.user_id)) return false;
      if (rosterFilter === 'pending' && !((r.voice_practice_pending ?? 0) > 0)) return false;
      if (!q) return true;
      const name = (r.full_name || r.email || '').toLowerCase();
      const stuck = (stuckByUser.get(r.user_id) || '').toLowerCase();
      return name.includes(q) || stuck.includes(q);
    });
    rows.sort((a, b) => {
      const aAtt = attentionIds.has(a.user_id) ? 0 : 1;
      const bAtt = attentionIds.has(b.user_id) ? 0 : 1;
      if (aAtt !== bAtt) return aAtt - bAtt;
      const aIdle = idleDays(a.last_active_at);
      const bIdle = idleDays(b.last_active_at);
      if (aIdle !== bIdle) return bIdle - aIdle;
      return (a.avg_score ?? 0) - (b.avg_score ?? 0);
    });
    return rows;
  }, [reps, rosterQuery, rosterFilter, attentionIds, stuckByUser]);

  const attentionCount = useMemo(
    () => reps.filter((r) => attentionIds.has(r.user_id)).length,
    [reps, attentionIds],
  );
  const pendingCount = useMemo(
    () => reps.filter((r) => (r.voice_practice_pending ?? 0) > 0).length,
    [reps],
  );

  if (!brief) return null;

  if (selectedRep) {
    return (
      <div className={ADMIN_DENSE_STACK}>
        <button
          type="button"
          onClick={() => setSelectedMemberId(null)}
          className="inline-flex h-9 items-center rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 text-[13px] font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s2)]"
        >
          Back to team
        </button>
        <ManagerIndividualPanel
          rep={selectedRep}
          detail={memberQuery.data?.detail ?? null}
          sessions={memberQuery.data?.sessions ?? []}
          voiceSessions={memberQuery.data?.voice_sessions ?? []}
          heatmap={heatmap}
          loading={memberQuery.isFetching && !memberQuery.data?.detail}
        />
      </div>
    );
  }

  const kpiTiles = brief.tiles.filter((t): t is TrafficTile & { id: (typeof KPI_TILE_IDS)[number] } =>
    (KPI_TILE_IDS as readonly string[]).includes(t.id),
  );

  return (
    <ViewMotion className={ADMIN_DENSE_STACK}>
      {/* Coaching queue — person cards (primary action surface) */}
      <motion.section aria-label="Coaching queue" variants={A_ITEM}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="size-4 text-[color:var(--t2)]" aria-hidden />
            <h2 className={ADMIN_SECTION_TITLE}>Talk to these people today</h2>
            {brief.morningQueue.length > 0 ? (
              <CountPill>{brief.morningQueue.length}</CountPill>
            ) : null}
          </div>
          <p className={cn('hidden sm:block', A_META)}>
            One action each{teamFiltered ? ' · this team' : ''}
          </p>
        </div>

        {brief.morningQueue.length === 0 ? (
          <AnalyticsCard>
            <AllClearNote>Nobody needs you this morning. Use the roster to spot-check.</AllClearNote>
          </AnalyticsCard>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {brief.morningQueue.slice(0, 8).map((row) => {
              const chip = QUEUE_PRIORITY[row.priority] ?? QUEUE_PRIORITY.practice!;
              return (
                <button
                  key={row.userId}
                  type="button"
                  onClick={() => setSelectedMemberId(row.userId)}
                  className={cn(
                    ENTERPRISE_SURFACE_STATIC,
                    'group flex flex-col gap-3 p-5 text-left transition-colors hover:border-[color:var(--line)]',
                    A_FOCUS,
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] text-[11.5px] font-semibold text-[color:var(--t2)]">
                        {initials(row.name)}
                      </span>
                      <span className="text-[14px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
                        {row.name}
                      </span>
                    </div>
                    <span
                      className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.04em]"
                      style={{ color: chip.color }}
                    >
                      {chip.label}
                    </span>
                  </div>
                  <p className={A_BODY}>{row.why}</p>
                  <p className="text-[13px] font-medium text-[color:var(--t1)]">{row.action}</p>
                  <span className="mt-auto flex items-center justify-end gap-1.5 pt-1 text-[13px] font-semibold text-[color:var(--t2)] transition-colors group-hover:text-[color:var(--blue)]">
                    Open
                    <ArrowRight className="size-3.5" aria-hidden />
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </motion.section>

      {/* Readiness KPIs */}
      <motion.section aria-label="Readiness metrics" variants={A_ITEM}>
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className={ADMIN_SECTION_TITLE}>Readiness</h2>
          <p className={A_META}>Select a metric to see the names behind it</p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {kpiTiles.map((tile) => {
            const meta = kpiMeta[tile.id as keyof typeof kpiMeta];
            const visual = KPI_META[tile.id as keyof typeof KPI_META];
            return (
              <AdminDenseKpi
                key={tile.id}
                label={tile.label}
                value={tile.value}
                delta={meta?.delta}
                deltaSuffix={meta && 'deltaSuffix' in meta ? meta.deltaSuffix : undefined}
                invertDelta={meta?.invert}
                hint={tile.hint}
                caption={tile.hint}
                icon={visual?.icon}
                iconShell={visual?.shell}
                active={openTile === tile.id}
                onClick={() => {
                  setOpenTile((cur) => (cur === tile.id ? null : tile.id));
                }}
              />
            );
          })}
        </div>

        <div
          className={cn(
            'grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
            activeTile ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
          )}
        >
          <div className="overflow-hidden">
            {activeTile ? (
              <ListPanel
                icon={Users}
                iconShell={WORKSPACE_KPI_ICON_SHELL.neutral}
                title={activeTile.label}
                description={activeTile.actionHint}
                count={activeTile.people.length}
                className="mt-4"
              >
                {activeTile.people.length === 0 ? (
                  <p className={cn('px-5 py-6 sm:px-6', A_META)}>
                    {activeTile.tone === 'green'
                      ? 'Nothing to do here.'
                      : 'No names for this number yet.'}
                  </p>
                ) : (
                  <ul>
                    {activeTile.people.slice(0, 8).map((p) => (
                      <li
                        key={p.userId}
                        className="border-b border-[color:var(--line2)] last:border-b-0"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedMemberId(p.userId)}
                          className={cn(
                            'group flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors sm:px-6',
                            'hover:bg-[color:var(--s2)]/55',
                            A_FOCUS,
                          )}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-semibold text-[color:var(--t1)]">
                              {p.name}
                            </span>
                            <span className={cn('mt-0.5 block truncate', A_META)}>{p.why}</span>
                          </span>
                          <ArrowRight
                            className="size-4 shrink-0 text-[color:var(--t3)] transition-colors group-hover:text-[color:var(--blue)]"
                            aria-hidden
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </ListPanel>
            ) : null}
          </div>
        </div>
      </motion.section>

      {/* Certification blockers — owner-critical lagging modules */}
      {(brief.lackingCourses?.length ?? 0) > 0 ? (
        <AdminBlock
          title="Certification blockers"
          subtitle="Modules with the most reps stuck — fix content or coach these first"
        >
          <AdminDetailTable
            density="compact"
            columns={[
              { label: '#', className: 'w-10' },
              'Module',
              { label: 'Reps behind', align: 'right' },
              'Who',
            ]}
            empty="No blockers."
            scrollable
            footerLabel={`${Math.min(brief.lackingCourses.length, 8)} modules`}
            rows={brief.lackingCourses.slice(0, 8).map((row, index) => ({
              key: row.moduleTitle,
              cells: [
                <AdminIndexCell key="i" value={index + 1} />,
                <span key="t" className="font-semibold text-[color:var(--t1)]">
                  {row.moduleTitle}
                </span>,
                <span key="c" className="tabular-nums text-[13px] font-semibold text-[color:var(--a)]">
                  {row.behindCount}
                </span>,
                <span key="p" className="line-clamp-1 text-[12.5px] text-[color:var(--t2)]">
                  {row.people
                    .slice(0, 4)
                    .map((p) => p.name)
                    .join(', ')}
                  {row.people.length > 4 ? ` +${row.people.length - 4}` : ''}
                </span>,
              ],
            }))}
          />
        </AdminBlock>
      ) : null}

      {/* Charts — 2×2 equal panels */}
      <div
        className={cn(
          'grid grid-cols-1 md:grid-cols-2 md:auto-rows-fr md:items-stretch',
          ADMIN_DENSE_GAP,
        )}
      >
        <AdminSurfacePanel
          icon={Target}
          iconShell={WORKSPACE_KPI_ICON_SHELL.amber}
          title="Skill mix"
          subtitle={brief.skillLeak?.sentence ?? 'Graded modules fill strongest vs weakest.'}
          className="h-full min-h-[320px]"
        >
          {skillBars.length === 0 ? (
            <EmptyPanel title="No skill mix yet" hint="Graded modules fill this chart." minHeight={0} />
          ) : (
            <>
              <div className="h-[220px] w-full">
                <AdminHBarChart
                  data={skillBars.map((b) => ({
                    name: b.name,
                    full: `${b.name} · ${b.tone}`,
                    score: b.score,
                    extraLines: skillBarDetailLines(b, b.tone),
                  }))}
                  xDomain={[0, 100]}
                  yWidth={88}
                  tooltipValueLabel="Score"
                  tooltipExtraLinesKey="extraLines"
                >
                  <Bar
                    dataKey="score"
                    maxBarSize={14}
                    radius={[0, 6, 6, 0]}
                    background={ADMIN_BAR_TRACK}
                    isAnimationActive={false}
                    cursor="pointer"
                    onClick={(data) => {
                      const row = data as { name?: string; payload?: { name?: string } };
                      const name = row.payload?.name ?? row.name ?? null;
                      if (!name) return;
                      setSkillFocus((cur) => (cur === name ? null : name));
                    }}
                  >
                    {skillBars.map((b) => (
                      <Cell key={b.name} fill={scoreFill(b.score, b.tone)} />
                    ))}
                  </Bar>
                </AdminHBarChart>
              </div>
              {(() => {
                const focused = skillBars.find((b) => b.name === skillFocus);
                if (!focused) {
                  return (
                    <p className={cn('mt-3', A_META)}>
                      Hover or click a bar for modules, objections, and who is behind the score.
                    </p>
                  );
                }
                const rows =
                  focused.tone === 'Weakest'
                    ? focused.details
                    : [...focused.details].sort((a, b) => b.avgScore - a.avgScore);
                const itemLabel = focused.name === 'Objections' ? 'Objection' : 'Module';
                return (
                  <div className="mt-3 space-y-2">
                    <p className="text-[12px] font-medium text-[color:var(--t1)]">
                      {focused.tone} · {focused.name} · {focused.score}
                    </p>
                    <ul className="max-h-[160px] space-y-2 overflow-y-auto pr-1">
                      {rows.slice(0, 8).map((d) => (
                        <li key={d.moduleTitle} className="min-w-0">
                          <p className="truncate text-[12.5px] font-medium text-[color:var(--t1)]">
                            {d.moduleTitle}
                          </p>
                          <p className={cn('mt-0.5', A_META)}>
                            {itemLabel} avg {d.avgScore} · {d.sampleCount} scores
                            {d.weakestReps.length > 0
                              ? ` · ${d.weakestReps
                                  .slice(0, 4)
                                  .map((p) => `${p.name} ${p.score}`)
                                  .join(' · ')}`
                              : ''}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })()}
            </>
          )}
        </AdminSurfacePanel>

        <AdminSurfacePanel
          icon={TrendingUp}
          iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
          title="Ramp completion"
          subtitle="Cumulative % · new modules/day"
          className="h-full min-h-[320px]"
        >
          {trend.length === 0 ? (
            <EmptyPanel title="No ramp yet" hint="Completion shows after reps start modules." minHeight={0} />
          ) : trend.length < CHART_SPARSE_MIN_POINTS ? (
            <SparseChartSummary
              title="Not enough days for a trend chart yet"
              hint={`Full chart at ${CHART_SPARSE_MIN_POINTS}+ days.`}
              rows={[
                {
                  label: 'Latest completion',
                  value: `${trend[trend.length - 1]?.completion ?? 0}%`,
                },
                {
                  label: 'New completions in range',
                  value: String(trend.reduce((sum, t) => sum + t.newCompletions, 0)),
                },
              ]}
            />
          ) : (
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={trend} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <ChartAreaGradientDef id="team-ramp-fill-dense" topOpacity={0.36} />
                  </defs>
                  <CartesianGrid {...CHART_GRID} vertical={false} />
                  <XAxis dataKey="label" {...CHART_AXIS} tickMargin={6} minTickGap={20} />
                  <YAxis
                    yAxisId="pct"
                    domain={[0, trendDomainMax]}
                    tickFormatter={(v) => `${v}%`}
                    {...CHART_AXIS}
                    width={36}
                  />
                  <YAxis
                    yAxisId="new"
                    orientation="right"
                    allowDecimals={false}
                    domain={[0, newCompletionsMax]}
                    {...CHART_AXIS}
                    width={24}
                  />
                  <Tooltip content={<ChartTooltip />} cursor={CHART_CURSOR} />
                  <Legend
                    verticalAlign="top"
                    height={28}
                    iconType="circle"
                    iconSize={7}
                    formatter={(value) => (
                      <span className="text-[12px] text-[color:var(--t2)]">{value}</span>
                    )}
                  />
                  <Bar
                    yAxisId="new"
                    dataKey="newCompletions"
                    name="New completions"
                    fill="var(--g)"
                    fillOpacity={0.5}
                    maxBarSize={10}
                    isAnimationActive={false}
                  />
                  <Area
                    yAxisId="pct"
                    type="monotone"
                    dataKey="completion"
                    name="Cumulative"
                    stroke="var(--blue)"
                    strokeWidth={CHART_AREA_STROKE_WIDTH}
                    fill="url(#team-ramp-fill-dense)"
                    fillOpacity={1}
                    isAnimationActive={false}
                    dot={{ ...CHART_AREA_DOT, fill: 'var(--blue)' }}
                    activeDot={CHART_AREA_ACTIVE_DOT}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </AdminSurfacePanel>

        <AdminSurfacePanel
          icon={BarChart3}
          iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
          title="Score distribution"
          subtitle="How team call scores cluster"
          className="h-full min-h-[320px]"
        >
          {scoreDistChart.every((b) => b.count === 0) || scoreDistChart.length === 0 ? (
            <EmptyPanel title="No scores yet" hint="Scored practice fills this distribution." minHeight={0} />
          ) : (
            <div className="h-[220px] w-full">
              <AdminHBarChart data={scoreDistChart} yWidth={64} tooltipValueLabel="Reps" xAllowDecimals={false}>
                <Bar
                  dataKey="count"
                  maxBarSize={14}
                  radius={[0, 6, 6, 0]}
                  fill="var(--blue)"
                  background={ADMIN_BAR_TRACK}
                  isAnimationActive={false}
                />
              </AdminHBarChart>
            </div>
          )}
        </AdminSurfacePanel>

        <AdminSurfacePanel
          icon={Clock}
          iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
          title="Ramp time"
          subtitle="Days enroll → certify"
          className="h-full min-h-[320px]"
        >
          {rampDistChart.every((b) => b.count === 0) ? (
            <EmptyPanel title="No graduates yet" hint="Buckets fill after reps certify." minHeight={0} />
          ) : (
            <div className="h-[220px] w-full">
              <AdminHBarChart data={rampDistChart} yWidth={52} tooltipValueLabel="Reps">
                <Bar
                  dataKey="count"
                  maxBarSize={14}
                  radius={[0, 6, 6, 0]}
                  fill="var(--blue)"
                  background={ADMIN_BAR_TRACK}
                  isAnimationActive={false}
                />
              </AdminHBarChart>
            </div>
          )}
        </AdminSurfacePanel>
      </div>

      {/* Roster — full width */}
      <AdminBlock
        title="Roster"
        subtitle="Attention first · progress, pending drills, stuck modules"
      >
        <AdminDetailTable
          density="compact"
          scrollable
          primaryColumn={1}
          toolbar={
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'all' as const, label: 'All', count: reps.length },
                    { id: 'attention' as const, label: 'Needs attention', count: attentionCount },
                    { id: 'pending' as const, label: 'Pending drills', count: pendingCount },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRosterFilter(f.id)}
                    className={cn(
                      'rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium transition-colors',
                      rosterFilter === f.id
                        ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                        : 'text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
                      A_FOCUS,
                    )}
                  >
                    {f.label}
                    <span className="ml-1.5 tabular-nums text-[color:var(--t3)]">{f.count}</span>
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:max-w-[240px]">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]"
                  aria-hidden
                />
                <Input
                  type="search"
                  value={rosterQuery}
                  onChange={(e) => setRosterQuery(e.target.value)}
                  placeholder="Search reps"
                  className="h-9 rounded-[10px] border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 text-[13px] shadow-none"
                  aria-label="Search roster"
                />
              </div>
            </div>
          }
          footerLabel={`${roster.length} of ${reps.length} reps · click row for detail`}
          columns={[
            { label: '#', className: 'w-10' },
            'Rep',
            { label: 'Progress', align: 'right' },
            { label: 'Score', align: 'right' },
            { label: 'WoW', align: 'right' },
            'Trend',
            { label: 'Pending', align: 'right' },
            'Stuck on',
            { label: 'Active', align: 'right' },
          ]}
          empty="No reps match that filter."
          rows={roster.map((r, index) => {
            const needs = attentionIds.has(r.user_id);
            const trendRow = trendByUser.get(r.user_id);
            const wow = trendRow?.wowScoreDelta ?? null;
            const sparkValues = trendRow?.points.map((p) => p.avgScore) ?? [];
            const sparkStroke =
              wow == null
                ? 'var(--blue)'
                : wow > 0
                  ? 'var(--g)'
                  : wow < 0
                    ? 'var(--r)'
                    : 'var(--blue)';
            const flagged = flaggedIds.has(r.user_id);
            const displayName =
              r.full_name?.trim() || r.email?.split('@')[0] || 'Rep';
            const stage = stageFor(r, heatmap);
            return {
              key: r.user_id,
              onClick: () => setSelectedMemberId(r.user_id),
              cells: [
                <div key="rank" className="flex items-center gap-2">
                  <span
                    className={cn(
                      'size-1.5 shrink-0 rounded-full',
                      needs
                        ? flagged
                          ? 'bg-[color:var(--r)]'
                          : 'bg-[color:var(--a)]'
                        : 'bg-[color:var(--t3)]',
                    )}
                    title={flagged ? 'Flagged' : needs ? 'Needs attention' : 'On track'}
                    aria-hidden
                  />
                  <AdminIndexCell value={index + 1} />
                </div>,
                <div key="rep" className="flex min-w-0 items-center gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--s2)] text-[10px] font-semibold tracking-wide text-[color:var(--t2)]">
                    {initials(displayName)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[color:var(--t1)]">
                      {displayName}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[color:var(--t2)]">{stage}</p>
                  </div>
                </div>,
                <div key="prog" className="text-right">
                  <p className="tabular-nums text-[13px] font-medium text-[color:var(--t1)]">
                    {Math.round(r.progress_percent ?? 0)}%
                  </p>
                  <p className="mt-0.5 text-[11px] tabular-nums text-[color:var(--t2)]">
                    {r.completed_modules ?? 0}/{r.total_modules ?? 0}
                  </p>
                </div>,
                typeof r.avg_score === 'number' && r.avg_score > 0 ? (
                  <span
                    key="sc"
                    className="text-[13px] font-semibold tabular-nums tracking-[-0.02em]"
                    style={{
                      color:
                        r.avg_score < 60
                          ? 'var(--r)'
                          : r.avg_score < 80
                            ? 'var(--t1)'
                            : 'var(--g)',
                    }}
                  >
                    {Math.round(r.avg_score)}
                  </span>
                ) : (
                  <span key="sc" className="text-[color:var(--t3)]">
                    {ADMIN_EMPTY}
                  </span>
                ),
                <AdminDenseDelta key="wow" value={wow} />,
                <TrendSparkline key="sp" values={sparkValues} stroke={sparkStroke} />,
                <span
                  key="pend"
                  className={cn(
                    'tabular-nums text-[13px] font-medium',
                    (r.voice_practice_pending ?? 0) > 0
                      ? 'text-[color:var(--a)]'
                      : 'text-[color:var(--t3)]',
                  )}
                >
                  {r.voice_practice_pending ?? 0}
                </span>,
                <span key="stuck" className="line-clamp-1 max-w-[14ch] text-[12.5px] text-[color:var(--t2)]">
                  {stuckByUser.get(r.user_id) ?? ADMIN_EMPTY}
                </span>,
                <span key="la" className="text-[12px] tabular-nums text-[color:var(--t2)]">
                  {formatWhen(r.last_active_at)}
                </span>,
              ],
            };
          })}
        />
      </AdminBlock>
    </ViewMotion>
  );
}
