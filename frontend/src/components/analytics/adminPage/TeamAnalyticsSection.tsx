'use client';

import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  ChevronRight,
  Clock,
  Gauge,
  GraduationCap,
  Repeat,
  Target,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AllClearNote,
  A_FOCUS,
  AnalyticsCard,
  CardHeading,
  CHART_AXIS,
  CHART_CURSOR,
  CHART_GRID,
  ChartTooltip,
  EmptyPanel,
  IconWell,
  ListPanel,
  MiniBars,
  ProgressBar,
  ToneChip,
  TONE,
  ViewMotion,
  type AnalyticsTone,
} from '@/components/analytics/analyticsUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  ADMIN_BAR_TRACK,
  ADMIN_TWO_COL_GRID,
  ADMIN_EMPTY,
  AdminBlock,
  AdminChartCard,
  AdminDetailTable,
  AdminHBarChart,
  AdminPill,
  AdminSplitCol,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { TeamRepSkillProfilesBlock } from '@/components/analytics/adminPage/TeamRepSkillProfilesBlock';
import { ManagerIndividualPanel } from '@/components/analytics/manager/ManagerIndividualPanel';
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
  type SnapshotStat,
  type TrafficTile,
} from '@/lib/analytics/buildManagerBrief';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';

const TILE_META: Record<TrafficTile['id'], { icon: LucideIcon; shell: string }> = {
  ready: { icon: GraduationCap, shell: WORKSPACE_KPI_ICON_SHELL.emerald },
  at_risk: { icon: AlertTriangle, shell: WORKSPACE_KPI_ICON_SHELL.orange },
  live_score: { icon: Gauge, shell: WORKSPACE_KPI_ICON_SHELL.sky },
  ramp: { icon: UserPlus, shell: WORKSPACE_KPI_ICON_SHELL.violet },
  coaching: { icon: Target, shell: WORKSPACE_KPI_ICON_SHELL.amber },
};

const SNAP_META: Record<string, { icon: LucideIcon; shell: string }> = {
  practiced: { icon: Activity, shell: WORKSPACE_KPI_ICON_SHELL.sky },
  idle_certified: { icon: Clock, shell: WORKSPACE_KPI_ICON_SHELL.amber },
  drills: { icon: BookOpen, shell: WORKSPACE_KPI_ICON_SHELL.orange },
  repeat: { icon: Repeat, shell: WORKSPACE_KPI_ICON_SHELL.violet },
};

const TILE_TONE: Record<TrafficTile['tone'], AnalyticsTone> = {
  green: 'green',
  yellow: 'amber',
  red: 'red',
  neutral: 'neutral',
};

const STATUS_LABEL: Record<string, string> = {
  enrolled: 'Enrolled',
  in_progress: 'In progress',
  completed: 'Completed',
  graduated: 'Certified',
};

const QUEUE_LABEL: Record<string, string> = {
  talk: '1:1 today',
  unblock: 'Unblock',
  practice: 'Assign practice',
};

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

type Props = {
  reps: HatchRepProgressRow[];
  heatmap: HatchTeamHeatmapCell[];
  completion: { date: string; completion_pct: number }[];
  flaggedIds: Set<string>;
  teamFiltered: boolean;
  dateRange: AnalyticsDateRange;
  managerBrief: ManagerBrief | null;
};

export function TeamAnalyticsSection({
  reps,
  heatmap,
  completion,
  flaggedIds,
  teamFiltered,
  dateRange,
  managerBrief,
}: Props) {
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [rosterQuery, setRosterQuery] = useState('');
  const [openTile, setOpenTile] = useState<TrafficTile['id'] | null>(null);
  const [openSnap, setOpenSnap] = useState<string | null>(null);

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
  const activeSnap: SnapshotStat | null = brief?.snapshot.find((s) => s.id === openSnap) ?? null;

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
      })),
    [completion],
  );

  // Fixed 0-100 domain flattens the line when real completion values are
  // low (e.g. a 4-person team early in ramp). Zoom the axis to the actual
  // data range instead, with headroom so the line never touches the top.
  const trendDomainMax = useMemo(() => {
    if (trend.length === 0) return 100;
    const max = Math.max(...trend.map((t) => t.completion), 0);
    if (max <= 0) return 20;
    return Math.min(100, Math.ceil((max * 1.3) / 10) * 10);
  }, [trend]);

  const skillBars = useMemo(() => {
    const leak = brief?.skillLeak;
    if (!leak) return [];
    const raw = [
      { tone: 'Strongest', name: leak.strongest.name, score: leak.strongest.score, fill: 'var(--g)' },
      { tone: 'Typical', name: leak.ok.name, score: leak.ok.score, fill: 'var(--blue)' },
      { tone: 'Weakest', name: leak.weakest.name, score: leak.weakest.score, fill: 'var(--a)' },
    ];
    // Recharts collapses a vertical bar chart's category axis when two bars
    // share the same name (seen as two "Closing" rows in QA) — this is a
    // symptom of buildManagerBrief sometimes picking the same skill for two
    // buckets. Disambiguate the label defensively so the chart never shows
    // a duplicate row; the real fix still belongs in buildManagerBrief.ts.
    const seen = new Set<string>();
    return raw.map((row) => {
      const label = seen.has(row.name) ? `${row.name} (${row.tone.toLowerCase()})` : row.name;
      seen.add(row.name);
      return { name: label, score: row.score, fill: row.fill };
    });
  }, [brief?.skillLeak]);

  const roster = useMemo(() => {
    const q = rosterQuery.trim().toLowerCase();
    const rows = reps.filter((r) => {
      if (!q) return true;
      const name = (r.full_name || r.email || '').toLowerCase();
      return name.includes(q);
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
  }, [reps, rosterQuery, attentionIds]);

  if (!brief) return null;

  if (selectedRep) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedMemberId(null)}
          className="inline-flex h-9 items-center rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-[13px] font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s2)]"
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

  return (
    <ViewMotion>
      <section aria-label="Readiness" className="min-w-0 space-y-3">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Readiness</h2>
          <p className="mt-1 max-w-[62ch] text-[12px] leading-relaxed text-[color:var(--t2)]">
            Tap a row to see which reps are behind that number.
            {teamFiltered ? ' Filtered to this team.' : null}
          </p>
        </div>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
          <ul>
            {brief.tiles.map((tile) => {
              const meta = TILE_META[tile.id];
              const tone = TILE_TONE[tile.tone];
              const selected = openTile === tile.id;
              return (
                <li key={tile.id} className="border-b border-[color:var(--line2)] last:border-b-0">
                  <button
                    type="button"
                    aria-expanded={selected}
                    onClick={() => {
                      setOpenSnap(null);
                      setOpenTile(selected ? null : tile.id);
                    }}
                    className={cn(
                      'flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors sm:gap-4 sm:px-5',
                      A_FOCUS,
                      selected ? 'bg-[color:var(--bt)]' : 'hover:bg-[color:var(--s2)]',
                    )}
                  >
                    <IconWell icon={meta.icon} shell={meta.shell} className="size-8 shrink-0 [&_svg]:size-4" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-[color:var(--t1)]">{tile.label}</p>
                      <p className="mt-0.5 truncate text-[12px] text-[color:var(--t2)]">{tile.actionHint}</p>
                    </div>
                    <div className="hidden shrink-0 text-right sm:block">
                      <p className="text-[11px] text-[color:var(--t2)]">{tile.hint}</p>
                    </div>
                    <ToneChip tone={tone} className="shrink-0 tabular-nums">
                      {tile.value}
                    </ToneChip>
                    <ChevronRight
                      className={cn(
                        'size-4 shrink-0 text-[color:var(--t2)] transition-transform',
                        selected && 'rotate-90 text-[color:var(--blue)]',
                      )}
                      aria-hidden
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        {activeTile ? (
          <ListPanel
            icon={TILE_META[activeTile.id].icon}
            iconShell={TILE_META[activeTile.id].shell}
            title={activeTile.label}
            description={activeTile.actionHint}
            count={activeTile.people.length}
          >
            {activeTile.people.length === 0 ? (
              <p className="px-5 py-6 text-[13px] text-[color:var(--t2)] sm:px-6">
                {activeTile.tone === 'green' ? 'Nothing to do here.' : 'No names for this number yet.'}
              </p>
            ) : (
              <ul>
                {activeTile.people.map((p) => (
                  <li key={p.userId} className="border-b border-[color:var(--line2)] last:border-b-0">
                    <button
                      type="button"
                      onClick={() => setSelectedMemberId(p.userId)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-[color:var(--s2)] sm:px-6"
                    >
                      <span className="text-[13px] font-medium text-[color:var(--t1)]">{p.name}</span>
                      <span className="text-[12px] text-[color:var(--t2)]">{p.why}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </ListPanel>
        ) : null}
      </section>

      <AdminBlock title="Activity snapshot" subtitle="Weekly pulse: who practiced, who went quiet, what's stuck.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {brief.snapshot.map((snap) => {
            const meta = SNAP_META[snap.id] ?? SNAP_META.practiced!;
            const tone = TILE_TONE[snap.tone];
            return (
              <button
                key={snap.id}
                type="button"
                onClick={() => {
                  setOpenTile(null);
                  setOpenSnap(openSnap === snap.id ? null : snap.id);
                }}
                className={cn(
                  'flex flex-col gap-3 rounded-[12px] border p-4 text-left transition-colors',
                  openSnap === snap.id
                    ? 'border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] bg-[color:var(--bt)]'
                    : 'border-[color:var(--line2)] bg-[color:var(--s1)] hover:bg-[color:var(--s2)]',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[12px] font-medium text-[color:var(--t2)]">{snap.label}</span>
                  <ToneChip tone={tone}>{snap.value}</ToneChip>
                </div>
                <MiniBars
                  data={snap.series.map((s) => ({ label: s.label, value: s.value, display: s.display }))}
                  barClassName={TONE[tone].rail}
                  max={8}
                />
                <p className="text-[11px] text-[color:var(--t2)]">{snap.hint}</p>
              </button>
            );
          })}
        </div>
        {activeSnap ? (
          <ListPanel
            icon={SNAP_META[activeSnap.id]?.icon ?? Activity}
            iconShell={SNAP_META[activeSnap.id]?.shell}
            title={activeSnap.label}
            description={activeSnap.seriesCaption}
            count={activeSnap.people.length}
            className="mt-3"
          >
            {activeSnap.people.length === 0 ? (
              <p className="px-5 py-6 text-[13px] text-[color:var(--t2)] sm:px-6">All clear.</p>
            ) : (
              <ul>
                {activeSnap.people.map((p) => (
                  <li key={p.userId} className="border-b border-[color:var(--line2)] last:border-b-0">
                    <button
                      type="button"
                      onClick={() => setSelectedMemberId(p.userId)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-[color:var(--s2)] sm:px-6"
                    >
                      <span className="text-[13px] font-medium text-[color:var(--t1)]">{p.name}</span>
                      <span className="text-[12px] text-[color:var(--t2)]">{p.why}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </ListPanel>
        ) : null}
      </AdminBlock>

      {brief.skillLeak ? (
        <AnalyticsCard>
          <CardHeading
            icon={Gauge}
            iconShell={WORKSPACE_KPI_ICON_SHELL.neutral}
            title="Skill mix"
            subtitle={brief.skillLeak.sentence}
          />
          <div className="mt-5 space-y-4">
            {(
              [
                { ...brief.skillLeak.weakest, label: 'Weakest', tone: 'amber' as AnalyticsTone },
                { ...brief.skillLeak.ok, label: 'Typical', tone: 'neutral' as AnalyticsTone },
                { ...brief.skillLeak.strongest, label: 'Strongest', tone: 'green' as AnalyticsTone },
              ] as const
            ).map((bar) => (
              <div key={`${bar.label}-${bar.name}`}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3">
                  <span className="flex items-center gap-2 text-[13px] text-[color:var(--t1)]">
                    {bar.name}
                    <ToneChip tone={bar.tone}>{bar.label}</ToneChip>
                  </span>
                  <span className="text-[13px] font-semibold tabular-nums text-[color:var(--t1)]">{bar.score}</span>
                </div>
                <ProgressBar value={bar.score} tone={bar.tone} size="sm" />
              </div>
            ))}
          </div>
        </AnalyticsCard>
      ) : null}

      <div className={ADMIN_TWO_COL_GRID}>
        <AdminSplitCol>
        <AdminChartCard
          title="Ramp: completion over time"
          subtitle="Are people finishing the program, or stalling?"
          footer={
            trend.length > 0 && trend.length < 3 ? (
              <p className="text-[12px] text-[color:var(--t2)]">
                Only {trend.length} day{trend.length === 1 ? '' : 's'} of data so far. Trend will fill in as reps keep training.
              </p>
            ) : null
          }
        >
          {trend.length === 0 ? (
            <EmptyPanel title="No ramp yet" hint="Completion shows after reps start modules." minHeight={0} />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="teamRampFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...CHART_GRID} vertical={false} />
                <XAxis dataKey="label" {...CHART_AXIS} />
                <YAxis domain={[0, trendDomainMax]} {...CHART_AXIS} />
                <Tooltip content={<ChartTooltip valueLabel="Completion" suffix="%" />} cursor={CHART_CURSOR} />
                <Area
                  type="monotone"
                  dataKey="completion"
                  stroke="var(--blue)"
                  strokeWidth={2}
                  fill="url(#teamRampFill)"
                  isAnimationActive={false}
                  dot={{ r: 3, strokeWidth: 0, fill: 'var(--blue)' }}
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </AdminChartCard>
        </AdminSplitCol>

        <AdminSplitCol>
        <AdminChartCard
          title="Where the team is weak"
          subtitle={brief.skillLeak?.sentence ?? 'Strongest, typical, and weakest skill from module scores'}
          legend={[
            { label: 'Strongest', color: 'var(--g)' },
            { label: 'Typical', color: 'var(--blue)' },
            { label: 'Weakest', color: 'var(--a)' },
          ]}
        >
          {skillBars.length === 0 ? (
            <EmptyPanel title="No skill mix yet" hint="Graded modules fill strongest vs weakest." minHeight={0} />
          ) : (
            <AdminHBarChart data={skillBars} xDomain={[0, 100]} yWidth={96} tooltipValueLabel="Score">
              <Bar
                dataKey="score"
                maxBarSize={18}
                radius={[0, 8, 8, 0]}
                background={ADMIN_BAR_TRACK}
                isAnimationActive={false}
              >
                {skillBars.map((b) => (
                  <Cell key={b.name} fill={b.fill} />
                ))}
              </Bar>
            </AdminHBarChart>
          )}
        </AdminChartCard>
        </AdminSplitCol>
      </div>

      <AdminBlock
        title="Coaching queue"
        subtitle="Who to talk to before the next standup, not everyone on the roster."
      >
        {brief.morningQueue.length === 0 ? (
          <AllClearNote>Nobody is flagged or stuck. Use the roster if you want to spot check.</AllClearNote>
        ) : (
          <AdminDetailTable
            columns={['Rep', 'Why', 'Do this']}
            empty="Queue is empty."
            scrollable
            rows={brief.morningQueue.slice(0, 8).map((row) => ({
              key: row.userId,
              onClick: () => setSelectedMemberId(row.userId),
              cells: [
                row.name,
                row.why,
                <AdminPill
                  key="act"
                  tone={row.priority === 'talk' ? 'red' : row.priority === 'unblock' ? 'amber' : 'info'}
                >
                  {QUEUE_LABEL[row.priority] ?? row.action}
                </AdminPill>,
              ],
            }))}
          />
        )}
      </AdminBlock>

      <TeamRepSkillProfilesBlock reps={reps} />

      <AdminBlock
        title="Roster"
        subtitle="Attention first (flagged, stuck, idle). Click a name for the individual view."
        action={
          <Input
            type="search"
            value={rosterQuery}
            onChange={(e) => setRosterQuery(e.target.value)}
            placeholder="Find a rep"
            className="h-9 w-full sm:w-[220px] rounded-[10px] border-[color:var(--line2)] bg-[color:var(--s1)]"
            aria-label="Search roster"
          />
        }
      >
        <AdminDetailTable
          columns={[
            'Rep',
            'Status',
            { label: 'Score', align: 'right' },
            'Last active',
            'Attention',
          ]}
          empty="No reps match that search."
          scrollable
          rows={roster.map((r) => {
            const status = (r.enrollment_status || '').toLowerCase();
            const needs = attentionIds.has(r.user_id);
            return {
              key: r.user_id,
              onClick: () => setSelectedMemberId(r.user_id),
              cells: [
                r.full_name?.trim() || r.email?.split('@')[0] || 'Rep',
                <AdminPill
                  key="st"
                  tone={status === 'graduated' || status === 'completed' ? 'green' : status === 'in_progress' ? 'info' : 'neutral'}
                >
                  {STATUS_LABEL[status] ?? r.enrollment_status}
                </AdminPill>,
                typeof r.avg_score === 'number' && r.avg_score > 0 ? (
                  <span className="tabular-nums">{Math.round(r.avg_score)}</span>
                ) : (
                  ADMIN_EMPTY
                ),
                formatWhen(r.last_active_at),
                needs ? (
                  <AdminPill key="att" tone={flaggedIds.has(r.user_id) ? 'red' : 'amber'}>
                    {flaggedIds.has(r.user_id) ? 'Flagged' : 'Follow up'}
                  </AdminPill>
                ) : (
                  <span className="text-[color:var(--t2)]">{ADMIN_EMPTY}</span>
                ),
              ],
            };
          })}
        />
      </AdminBlock>
    </ViewMotion>
  );
}