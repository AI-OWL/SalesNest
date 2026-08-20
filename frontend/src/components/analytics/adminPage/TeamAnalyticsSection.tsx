'use client';

import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertTriangle, GraduationCap, PieChart, Users } from 'lucide-react';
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
  CHART_AXIS,
  CHART_CURSOR,
  CHART_GRID,
  ChartTooltip,
  EmptyPanel,
} from '@/components/analytics/analyticsUi';
import {
  ADMIN_BAR_TRACK,
  AdminBlock,
  AdminChartCard,
  AdminDetailTable,
  AdminHBarChart,
  AdminMetricRow,
  AdminPill,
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
import { DEFAULT_ANALYTICS_DATE_RANGE } from '@/lib/analytics/analyticsDateRange';
import { buildManagerBrief } from '@/lib/analytics/buildManagerBrief';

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
};

export function TeamAnalyticsSection({
  reps,
  heatmap,
  completion,
  flaggedIds,
  teamFiltered,
}: Props) {
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [rosterQuery, setRosterQuery] = useState('');

  const memberQuery = useQuery({
    queryKey: analyticsMemberQueryKey(selectedMemberId ?? '', DEFAULT_ANALYTICS_DATE_RANGE),
    queryFn: () => loadMemberAnalyticsSlice(selectedMemberId!, DEFAULT_ANALYTICS_DATE_RANGE),
    enabled: Boolean(selectedMemberId),
    staleTime: ANALYTICS_MEMBER_STALE_MS,
    placeholderData: keepPreviousData,
  });

  const brief = useMemo(() => buildManagerBrief(reps, heatmap), [reps, heatmap]);
  const selectedRep = reps.find((r) => r.user_id === selectedMemberId) ?? null;

  const enrolled = reps.length;
  const graduated = reps.filter(
    (r) => r.enrollment_status === 'graduated' || Boolean(r.graduated_at),
  ).length;
  const certifiedPct = enrolled ? Math.round((graduated / enrolled) * 100) : 0;
  const scored = reps.filter((r) => typeof r.avg_score === 'number' && r.avg_score > 0);
  const avgScore =
    scored.length > 0
      ? Math.round(scored.reduce((s, r) => s + (r.avg_score ?? 0), 0) / scored.length)
      : 0;

  const attentionIds = useMemo(() => {
    const ids = new Set<string>();
    for (const id of flaggedIds) ids.add(id);
    for (const row of brief.morningQueue) {
      if (row.priority === 'talk' || row.priority === 'unblock') ids.add(row.userId);
    }
    return ids;
  }, [flaggedIds, brief.morningQueue]);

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
    const leak = brief.skillLeak;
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
  }, [brief.skillLeak]);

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
    <div className="space-y-6">
      <AdminMetricRow
        metrics={[
          {
            title: 'Headcount',
            value: enrolled.toLocaleString(),
            caption: teamFiltered ? 'This team' : 'Enrolled in training',
            icon: Users,
          },
          {
            title: 'Certified',
            value: enrolled ? `${certifiedPct}%` : '—',
            caption: `${graduated} graduated`,
            icon: GraduationCap,
          },
          {
            title: 'Need a 1:1',
            value: String(attentionIds.size),
            caption: 'Flags, stuck, or idle',
            icon: AlertTriangle,
          },
          {
            title: 'Avg score',
            value: scored.length ? String(avgScore) : '—',
            caption: scored.length ? 'Graded attempts' : 'No scores yet',
            icon: PieChart,
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AdminChartCard
          title="Ramp: completion over time"
          subtitle="Are people finishing the program, or stalling?"
        >
          {trend.length === 0 ? (
            <EmptyPanel title="No ramp yet" hint="Completion shows after reps start modules." minHeight={0} />
          ) : (
            <>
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
                    dot={{ r: 3, strokeWidth: 0, fill: 'var(--blue)' }}
                    activeDot={{ r: 5 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
              {trend.length < 3 && (
                <p className="mt-2 text-[12px] text-[color:var(--t3)]">
                  Only {trend.length} day{trend.length === 1 ? '' : 's'} of data so far — trend will fill in as reps keep training.
                </p>
              )}
            </>
          )}
        </AdminChartCard>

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
              <Bar dataKey="score" maxBarSize={18} radius={[0, 8, 8, 0]} background={ADMIN_BAR_TRACK}>
                {skillBars.map((b) => (
                  <Cell key={b.name} fill={b.fill} />
                ))}
              </Bar>
            </AdminHBarChart>
          )}
        </AdminChartCard>
      </div>

      <AdminBlock
        title="Coaching queue"
        subtitle="Who to talk to before the next standup — not everyone on the roster."
      >
        {brief.morningQueue.length === 0 ? (
          <AllClearNote>Nobody is flagged or stuck. Use the roster if you want to spot-check.</AllClearNote>
        ) : (
          <AdminDetailTable
            columns={['Rep', 'Why', 'Do this']}
            empty="Queue is empty."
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
          columns={['Rep', 'Status', 'Score', 'Last active', 'Attention']}
          empty="No reps match that search."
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
                  '—'
                ),
                formatWhen(r.last_active_at),
                needs ? (
                  <AdminPill key="att" tone={flaggedIds.has(r.user_id) ? 'red' : 'amber'}>
                    {flaggedIds.has(r.user_id) ? 'Flagged' : 'Follow up'}
                  </AdminPill>
                ) : (
                  <span className="text-[color:var(--t3)]">—</span>
                ),
              ],
            };
          })}
        />
      </AdminBlock>
    </div>
  );
}