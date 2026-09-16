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
  ProgressBar,
  ToneChip,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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

function skillDetailsFromHeatmap(
  heatmap: HatchTeamHeatmapCell[],
  skillName: string,
): {
  moduleTitle: string;
  avgScore: number;
  sampleCount: number;
  weakestReps: { name: string; score: number }[];
  kind: 'module';
}[] {
  const byModule = new Map<
    string,
    { scores: number[]; people: Map<string, { name: string; score: number }> }
  >();
  for (const h of heatmap) {
    if (h.score == null || !Number.isFinite(h.score)) continue;
    const key =
      h.format === 'live_sim'
        ? 'Objections'
        : h.format === 'quiz'
          ? 'Product knowledge'
          : h.format === 'milestone'
            ? 'Closing'
            : 'Discovery';
    if (key !== skillName) continue;
    const title = (h.module_title || 'Untitled module').trim() || 'Untitled module';
    const mod = byModule.get(title) ?? {
      scores: [] as number[],
      people: new Map<string, { name: string; score: number }>(),
    };
    mod.scores.push(h.score);
    const prev = mod.people.get(h.user_id);
    if (!prev || h.score < prev.score) {
      mod.people.set(h.user_id, { name: h.rep_name || 'Rep', score: Math.round(h.score) });
    }
    byModule.set(title, mod);
  }
  return [...byModule.entries()]
    .map(([moduleTitle, mod]) => ({
      moduleTitle,
      avgScore: Math.round(mod.scores.reduce((a, b) => a + b, 0) / mod.scores.length),
      sampleCount: mod.scores.length,
      weakestReps: [...mod.people.values()].sort((a, b) => a.score - b.score).slice(0, 4),
      kind: 'module' as const,
    }))
    .sort((a, b) => a.avgScore - b.avgScore);
}

type SkillMixBar = {
  tone: string;
  name: string;
  score: number;
  details: {
    moduleTitle: string;
    avgScore: number;
    sampleCount: number;
    weakestReps: { name: string; score: number }[];
    kind?: 'objection' | 'module' | 'hub';
  }[];
};

function skillScoreTone(score: number): AnalyticsTone {
  if (score < 60) return 'red';
  if (score < 70) return 'amber';
  if (score < 80) return 'info';
  return 'green';
}

function SkillMixMetricTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/30 px-3.5 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">{label}</p>
      <p className="mt-1 text-[20px] font-semibold tabular-nums leading-none tracking-[-0.02em] text-[color:var(--t1)]">
        {value}
      </p>
      {hint ? <p className="mt-1 text-[11px] text-[color:var(--t2)]">{hint}</p> : null}
    </div>
  );
}

function SkillMixDetailDialog({
  bar,
  onClose,
}: {
  bar: SkillMixBar | null;
  onClose: () => void;
}) {
  const open = Boolean(bar);
  if (!bar) return null;
  const isObjections = bar.name === 'Objections';
  const rows =
    bar.tone === 'Weakest'
      ? bar.details
      : [...bar.details].sort((a, b) => b.avgScore - a.avgScore);
  const pillTone: AnalyticsTone =
    bar.tone === 'Weakest' ? 'amber' : bar.tone === 'Strongest' ? 'green' : 'info';
  const hubCount = rows.filter((d) => d.kind === 'hub').length;
  const moduleCount = rows.filter((d) => d.kind !== 'hub').length;
  const caption =
    hubCount > 0
      ? 'Combined Training Hub call analysis and Hatch module averages for your team.'
      : isObjections
        ? 'Average of live simulation and end-of-module voice scores.'
        : 'Hatch module averages for this skill.';
  const lowest = rows[0];

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        className="flex max-h-[min(90vh,820px)] w-[calc(100%-2rem)] max-w-lg flex-col gap-0 overflow-hidden border-[color:var(--line2)] bg-[color:var(--s1)] p-0 sm:max-w-lg"
        overlayClassName="bg-black/60 backdrop-blur-md"
      >
        <div className="shrink-0 border-b border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-5 py-5 sm:px-6">
          <DialogHeader className="space-y-3 text-left">
            <div className="flex items-start gap-3 pr-8">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--bt)]">
                <Target className="size-5 text-[color:var(--blue)]" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <DialogTitle className="text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                  {bar.name}
                </DialogTitle>
                <DialogDescription className="mt-1 text-[13px] leading-relaxed text-[color:var(--t2)]">
                  {caption}
                </DialogDescription>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <AdminPill tone={pillTone}>{bar.tone}</AdminPill>
                  <ToneChip tone={skillScoreTone(bar.score)}>Avg {bar.score}</ToneChip>
                </div>
              </div>
            </div>
          </DialogHeader>
        </div>

        <div className="sn-scrollbar-visible min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-5 py-5 sm:px-6">
          <div className="space-y-4 pb-1">
            <div className="grid grid-cols-2 gap-3">
              <SkillMixMetricTile label="Team avg" value={String(bar.score)} hint="Across this skill" />
              <SkillMixMetricTile
                label="Breakdown"
                value={String(rows.length)}
                hint={
                  hubCount > 0
                    ? `${hubCount} Training Hub · ${moduleCount} module`
                    : isObjections
                      ? 'Live modules'
                      : 'Modules scored'
                }
              />
              <SkillMixMetricTile
                label="Lowest row"
                value={lowest ? String(lowest.avgScore) : '—'}
                hint={lowest?.moduleTitle ?? 'No rows yet'}
              />
              <SkillMixMetricTile
                label="Samples"
                value={String(rows.reduce((n, d) => n + d.sampleCount, 0))}
                hint="Scored attempts in range"
              />
            </div>

            <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 sm:p-5')}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[13px] font-semibold text-[color:var(--t1)]">Skill average</h3>
                  <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
                    {bar.tone === 'Weakest'
                      ? 'This is the weakest skill on the mix chart.'
                      : bar.tone === 'Strongest'
                        ? 'This is the strongest skill on the mix chart.'
                        : 'Typical skill on the mix chart.'}
                  </p>
                </div>
                <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[color:var(--t1)]">
                  {bar.score}
                </span>
              </div>
              <ProgressBar value={bar.score} tone={skillScoreTone(bar.score)} size="md" />
            </section>

            <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 sm:p-5')}>
              <div className="mb-3">
                <h3 className="text-[13px] font-semibold text-[color:var(--t1)]">
                  What is behind this score
                </h3>
                <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
                  {rows.length === 0
                    ? 'No scored rows in this range yet.'
                    : `${rows.length} item${rows.length === 1 ? '' : 's'} · Training Hub calls and Hatch modules.`}
                </p>
              </div>

              {rows.length === 0 ? (
                <p className="text-[13px] text-[color:var(--t2)]">None listed.</p>
              ) : (
                <ul className="space-y-2">
                  {rows.map((d) => {
                    const rowTone = skillScoreTone(d.avgScore);
                    const kindLabel =
                      d.kind === 'hub' ? 'Training Hub' : d.kind === 'objection' ? 'Objection' : 'Hatch module';
                    return (
                      <li
                        key={`${d.kind ?? 'module'}-${d.moduleTitle}`}
                        className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-3.5 py-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold leading-snug text-[color:var(--t1)]">
                              {d.moduleTitle}
                            </p>
                            <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
                              {kindLabel} · {d.sampleCount} score{d.sampleCount === 1 ? '' : 's'}
                            </p>
                          </div>
                          <ToneChip tone={rowTone}>{d.avgScore}</ToneChip>
                        </div>
                        <div className="mt-2.5">
                          <ProgressBar value={d.avgScore} tone={rowTone} size="sm" />
                        </div>
                        {d.weakestReps.length > 0 ? (
                          <ul className="mt-3 space-y-1.5">
                            {d.weakestReps.map((p) => (
                              <li
                                key={`${p.name}-${p.score}`}
                                className="flex items-center justify-between gap-2 text-[12.5px]"
                              >
                                <span className="min-w-0 truncate text-[color:var(--t2)]">{p.name}</span>
                                <span className="shrink-0 font-medium tabular-nums text-[color:var(--t1)]">
                                  {p.score}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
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
    const withFallback = (
      tone: string,
      bar: { name: string; score: number; details?: typeof leak.strongest.details },
    ) => {
      const details =
        bar.details && bar.details.length > 0
          ? bar.details
          : skillDetailsFromHeatmap(heatmap, bar.name);
      return { tone, name: bar.name, score: bar.score, details };
    };
    if (leak.strongest.name === leak.weakest.name && !leak.ok) {
      return [withFallback('Scored', leak.strongest)];
    }
    return [
      withFallback('Strongest', leak.strongest),
      ...(leak.ok ? [withFallback('Typical', leak.ok)] : []),
      withFallback('Weakest', leak.weakest),
    ];
  }, [brief?.skillLeak, heatmap]);

  const focusedSkill = useMemo(() => {
    if (!skillFocus) return null;
    return skillBars.find((b) => b.name === skillFocus) ?? null;
  }, [skillBars, skillFocus]);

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
          subtitle={
            brief.skillLeak?.sentence ??
            'Training Hub call scores plus Hatch module averages.'
          }
          className="h-full min-h-[360px]"
        >
          {skillBars.length === 0 ? (
            <EmptyPanel
              title="No skill mix yet"
              hint="Training Hub calls and Hatch modules fill this chart."
              minHeight={0}
            />
          ) : (
            <>
              <div className="h-[260px] w-full">
                <AdminHBarChart
                  data={skillBars.map((b) => ({
                    name: b.name,
                    full: `${b.name} · ${b.tone}`,
                    score: b.score,
                    extraLines: ['Click for full details'],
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
                    onClick={(_, index) => {
                      const name = skillBars[index]?.name;
                      if (name) setSkillFocus(name);
                    }}
                  >
                    {skillBars.map((b) => (
                      <Cell
                        key={b.name}
                        fill={scoreFill(b.score, b.tone)}
                        cursor="pointer"
                        onClick={() => setSkillFocus(b.name)}
                      />
                    ))}
                  </Bar>
                </AdminHBarChart>
              </div>
              <p className={cn('mt-3', A_META)}>Click a bar for the full breakdown.</p>
              <SkillMixDetailDialog bar={focusedSkill} onClose={() => setSkillFocus(null)} />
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
