'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  CheckCircle2,
  Info,
  Target,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { ADMIN_EMPTY } from '@/components/analytics/adminPage/adminAnalyticsShared';
import {
  analyticsCompareRange,
  analyticsRangeComparisonLead,
  analyticsRangeMetricsCaption,
  isoDateOnly,
  type AnalyticsCompareMode,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import {
  fetchTeamResults,
  type TeamResultsPersonRow,
  type TeamResultsSkillCell,
  type TeamResultsSkillRow,
  type TeamResultsTrendPoint,
} from '@/features/hatch-admin/api';
import { AdminTeamPracticeTab } from '@/components/analytics/adminPage/AdminTeamPracticeTab';
import { AdminTeamSalesTab } from '@/components/analytics/adminPage/AdminTeamSalesTab';
import type { CoursesSectionPayload, HatchRepProgressRow, HatchTeamHeatmapCell } from '@/features/hatch-admin/api';

const COACHING_TARGET = 75;

const MEASURED_SKILLS = [
  { key: 'objection_handling' as const, label: 'Objection handling' },
  { key: 'tonality' as const, label: 'Tone & clarity' },
  { key: 'pacing' as const, label: 'Pacing' },
  { key: 'overall' as const, label: 'Overall practice' },
];

export type TeamTabId = 'skills' | 'practice' | 'sales';

const TEAM_TABS: { id: TeamTabId; label: string }[] = [
  { id: 'skills', label: 'Skills & improvement' },
  { id: 'practice', label: 'Practice & completion' },
  { id: 'sales', label: 'Sales results' },
];

function skillAttr(row: TeamResultsSkillRow, key: (typeof MEASURED_SKILLS)[number]['key']): TeamResultsSkillCell {
  return row[key];
}

function recomputeTeamAverage(rows: TeamResultsSkillRow[]): TeamResultsSkillRow | null {
  if (!rows.length) return null;
  const cell = (attr: (typeof MEASURED_SKILLS)[number]['key']): TeamResultsSkillCell => {
    const vals = rows
      .map((r) => skillAttr(r, attr).avg_score)
      .filter((n): n is number => n != null);
    return {
      avg_score: vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null,
      session_count: rows.reduce((s, r) => s + skillAttr(r, attr).session_count, 0),
    };
  };
  return {
    user_id: 'team-average',
    full_name: 'Team average',
    overall: cell('overall'),
    objection_handling: cell('objection_handling'),
    tonality: cell('tonality'),
    pacing: cell('pacing'),
  };
}

function repOverallImprovementCounts(
  currentRows: TeamResultsSkillRow[],
  priorRows: TeamResultsSkillRow[] | undefined,
): { improved: number; unchanged: number; declined: number; comparable: number } {
  const priorByUser = new Map((priorRows ?? []).map((r) => [r.user_id, r]));
  let improved = 0;
  let unchanged = 0;
  let declined = 0;
  let comparable = 0;
  for (const row of currentRows) {
    const cur = row.overall.avg_score;
    if (cur == null || row.overall.session_count <= 0) continue;
    const priorScore = priorByUser.get(row.user_id)?.overall.avg_score;
    if (priorScore == null) continue;
    comparable += 1;
    const delta = cur - priorScore;
    if (delta > 0) improved += 1;
    else if (delta < 0) declined += 1;
    else unchanged += 1;
  }
  return { improved, unchanged, declined, comparable };
}

function filterByRepIds(
  people: TeamResultsPersonRow[],
  skillRows: TeamResultsSkillRow[],
  repIds: Set<string> | null,
) {
  if (!repIds) {
    return { people, skillRows, teamAverage: null as TeamResultsSkillRow | null };
  }
  const filteredPeople = people.filter((p) => repIds.has(p.user_id));
  const filteredSkills = skillRows.filter((r) => repIds.has(r.user_id));
  return {
    people: filteredPeople,
    skillRows: filteredSkills,
    teamAverage: recomputeTeamAverage(filteredSkills),
  };
}

function weekKey(isoDay: string): string {
  const d = new Date(`${isoDay}T12:00:00`);
  if (Number.isNaN(d.getTime())) return isoDay;
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return isoDateOnly(d);
}

function weeklyAverages(series: TeamResultsTrendPoint[]) {
  const buckets = new Map<string, { sum: number; n: number }>();
  for (const pt of series) {
    if (pt.avg_score == null) continue;
    const key = weekKey(pt.date);
    const cur = buckets.get(key) ?? { sum: 0, n: 0 };
    cur.sum += pt.avg_score;
    cur.n += 1;
    buckets.set(key, cur);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, { sum, n }]) => {
      const d = new Date(`${date}T12:00:00`);
      const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      return { date, label, score: Math.round(sum / n) };
    });
}

function DeltaBadge({ delta, compareOff }: { delta: number | null; compareOff?: boolean }) {
  if (delta == null || delta === 0) {
    return (
      <span className="inline-flex rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-semibold tabular-nums text-[color:var(--t2)]">
        {compareOff ? 'No compare' : ADMIN_EMPTY}
      </span>
    );
  }
  const up = delta > 0;
  return (
    <span
      className={cn(
        'inline-flex rounded-md px-2 py-0.5 text-sn-xs font-semibold tabular-nums ring-1 ring-inset',
        up
          ? 'bg-[color:var(--gt)] text-[color:var(--g)] ring-[color:var(--gb)]'
          : 'bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s1))] text-[color:var(--r)] ring-[color:color-mix(in_oklab,var(--r)_25%,transparent)]',
      )}
    >
      {up ? '+' : ''}
      {Math.round(delta)}
    </span>
  );
}

function CompareBars({ current, prior }: { current: number; prior: number | null }) {
  return (
    <div className="relative h-2.5 min-w-[8rem] flex-1 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--t3)_14%,transparent)]">
      {prior != null ? (
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-[color:color-mix(in_oklab,var(--t3)_28%,var(--s2))]"
          style={{ width: `${Math.min(100, Math.max(0, prior))}%` }}
          aria-hidden
        />
      ) : null}
      <div
        className="absolute inset-y-0 left-0 rounded-full bg-[color:var(--blue)]"
        style={{ width: `${Math.min(100, Math.max(0, current))}%` }}
      />
    </div>
  );
}

function TeamAnalyticsTabBar({ active, onChange }: { active: TeamTabId; onChange: (t: TeamTabId) => void }) {
  return (
    <div
      role="tablist"
      aria-label="Team analytics views"
      className="flex flex-wrap gap-6 border-b border-[color:var(--line2)]"
    >
      {TEAM_TABS.map((tab) => {
        const selected = active === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={cn(
              '-mb-px border-b-2 pb-2.5 text-sn-sm font-semibold transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35',
              selected
                ? 'border-[color:var(--blue)] text-[color:var(--blue)]'
                : 'border-transparent text-[color:var(--t2)] hover:text-[color:var(--t1)]',
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

function InsightCard({
  variant,
  title,
  skill,
  body,
  href,
}: {
  variant: 'strength' | 'coaching';
  title: string;
  skill: string;
  body: string;
  href: string;
}) {
  const isStrength = variant === 'strength';
  return (
    <div
      className={cn(
        'flex h-full flex-col rounded-[14px] border border-[color:var(--line2)] p-4 sm:p-5',
        isStrength ? 'bg-[color:var(--gt)]' : 'bg-[color:var(--at)]',
      )}
    >
      <div className="flex gap-3">
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-full',
            isStrength
              ? 'bg-[color:color-mix(in_oklab,var(--g)_18%,var(--s1))] text-[color:var(--g)]'
              : 'bg-[color:color-mix(in_oklab,var(--a)_16%,var(--s1))] text-[color:var(--a)]',
          )}
          aria-hidden
        >
          {isStrength ? <CheckCircle2 className="size-5" strokeWidth={2.25} /> : <Target className="size-5" strokeWidth={2.25} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">{title}</p>
          <p className="mt-1 text-sn-base font-semibold text-[color:var(--t1)]">{skill}</p>
          <p className="mt-2 text-sn-sm leading-snug text-[color:var(--t1)]">{body}</p>
          <Link
            href={href}
            className="mt-3 inline-flex items-center gap-1 text-sn-sm font-semibold text-[color:var(--blue)] hover:text-[color:var(--blue-h)]"
          >
            Explore skill
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}

function ImprovementSegments({
  improved,
  unchanged,
  declined,
}: {
  improved: number;
  unchanged: number;
  declined: number;
}) {
  const total = Math.max(1, improved + unchanged + declined);
  const segments = [
    { label: 'improved', count: improved, color: 'var(--g)' },
    { label: 'unchanged', count: unchanged, color: 'var(--t3)' },
    { label: 'declined', count: declined, color: 'var(--r)' },
  ].filter((s) => s.count > 0);

  return (
    <div className="space-y-3">
      <div className="flex h-3 overflow-hidden rounded-full">
        {segments.map((s) => (
          <div
            key={s.label}
            className="relative flex items-center justify-center text-[10px] font-bold text-white"
            style={{
              width: `${(s.count / total) * 100}%`,
              background: s.color,
              minWidth: s.count > 0 ? '2.5rem' : 0,
            }}
          >
            {s.count}
          </div>
        ))}
      </div>
      <span className="flex flex-wrap gap-4 text-sn-xs text-[color:var(--t2)]">
        {segments.map((s) => (
          <span key={s.label} className="inline-flex items-center gap-1.5 capitalize">
            <span className="size-2 rounded-full" style={{ background: s.color }} aria-hidden />
            {s.count} {s.label}
          </span>
        ))}
      </span>
    </div>
  );
}

function TeamAnalyticsEmptyPanel({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  return (
    <div
      className={cn(
        ENTERPRISE_SURFACE_STATIC,
        'flex flex-col items-center justify-center px-6 py-14 text-center',
      )}
    >
      <p className="text-sn-base font-semibold text-[color:var(--t1)]">{title}</p>
      <p className="mt-2 max-w-md text-sn-sm text-[color:var(--t2)]">{body}</p>
    </div>
  );
}

export type AdminTeamAnalyticsViewProps = {
  dateRange: AnalyticsDateRange;
  compareMode: AnalyticsCompareMode;
  repIds: Set<string> | null;
  coursesSectionData: CoursesSectionPayload | null;
  coursesLoading?: boolean;
  scopedReps: HatchRepProgressRow[];
  heatmap: HatchTeamHeatmapCell[];
  onTabChange?: (tab: TeamTabId) => void;
};

export function AdminTeamAnalyticsView({
  dateRange,
  compareMode,
  repIds,
  coursesSectionData,
  coursesLoading,
  scopedReps,
  heatmap,
  onTabChange,
}: AdminTeamAnalyticsViewProps) {
  const [tab, setTab] = useState<TeamTabId>('skills');

  const selectTab = (next: TeamTabId) => {
    setTab(next);
    onTabChange?.(next);
  };

  const priorRange = useMemo(
    () => analyticsCompareRange(dateRange, compareMode),
    [dateRange, compareMode],
  );
  const compareOff = compareMode === 'none';

  const resultsQuery = useQuery({
    queryKey: [
      'admin-team-analytics-results',
      dateRange,
      compareMode,
      priorRange,
      repIds ? [...repIds].sort().join(',') : 'all',
    ],
    queryFn: async () => {
      const current = await fetchTeamResults(dateRange);
      if (current.error || !current.data) throw new Error(current.error ?? 'Failed to load team analytics');
      let prior = null;
      if (priorRange) {
        const priorRes = await fetchTeamResults(priorRange);
        prior = priorRes.data ?? null;
      }
      return {
        current: current.data,
        prior,
      };
    },
    staleTime: 60_000,
  });

  const loading = resultsQuery.isPending && !resultsQuery.data;
  const payload = resultsQuery.data?.current;
  const priorPayload = resultsQuery.data?.prior;

  const filtered = useMemo(() => {
    if (!payload) return null;
    const skills = payload.skills;
    const baseAvg = skills.team_average;
    const { people, skillRows, teamAverage } = filterByRepIds(
      payload.people,
      skills.rows,
      repIds,
    );
    return {
      ...payload,
      people,
      skills: {
        rows: skillRows,
        team_average: teamAverage ?? baseAvg,
      },
    };
  }, [payload, repIds]);

  const priorFiltered = useMemo(() => {
    if (!priorPayload) return null;
    const { skillRows, teamAverage } = filterByRepIds(
      priorPayload.people,
      priorPayload.skills.rows,
      repIds,
    );
    return { team_average: teamAverage ?? priorPayload.skills.team_average, rows: skillRows };
  }, [priorPayload, repIds]);

  const skillBreakdown = useMemo(() => {
    const cur = filtered?.skills.team_average;
    const prev = priorFiltered?.team_average;
    if (!cur) return [];
    return MEASURED_SKILLS.map(({ key, label }) => {
      const current = skillAttr(cur, key).avg_score;
      const prior = compareOff ? null : prev ? skillAttr(prev, key).avg_score : null;
      const delta =
        !compareOff && current != null && prior != null
          ? Math.round((current - prior) * 10) / 10
          : null;
      return { key, label, current, prior, delta };
    }).filter((r) => r.current != null);
  }, [filtered, priorFiltered, compareOff]);

  const scoredReps = useMemo(() => {
    const rows = filtered?.skills.rows ?? [];
    return rows.filter((r) => r.overall.avg_score != null && r.overall.session_count > 0);
  }, [filtered?.skills.rows]);

  const excludedCount = useMemo(() => {
    const rows = filtered?.skills.rows ?? [];
    return rows.filter((r) => r.overall.session_count === 0 || r.overall.avg_score == null).length;
  }, [filtered?.skills.rows]);

  const sessionCount = useMemo(
    () => scoredReps.reduce((s, r) => s + r.overall.session_count, 0),
    [scoredReps],
  );

  const improvement = useMemo(() => {
    if (compareOff) {
      return { improved: 0, unchanged: 0, declined: 0, comparable: 0 };
    }
    if (priorFiltered?.rows?.length) {
      return repOverallImprovementCounts(filtered?.skills.rows ?? [], priorFiltered.rows);
    }
    const comparable = (filtered?.people ?? []).filter((p) => p.avg_score != null && p.score_delta != null);
    let improved = 0;
    let declined = 0;
    let unchanged = 0;
    for (const p of comparable) {
      const d = p.score_delta;
      if (d == null || d === 0) unchanged += 1;
      else if (d > 0) improved += 1;
      else declined += 1;
    }
    return { improved, unchanged, declined, comparable: comparable.length };
  }, [compareOff, filtered?.skills.rows, filtered?.people, priorFiltered?.rows]);

  const insights = useMemo(() => {
    if (!skillBreakdown.length) return null;
    const ranked = [...skillBreakdown].sort((a, b) => (b.current ?? 0) - (a.current ?? 0));
    const strongest = ranked[0]!;
    const weakest = ranked[ranked.length - 1]!;
    const improvedOnStrong = compareOff
      ? 0
      : priorFiltered?.rows?.length
        ? improvement.improved
        : (filtered?.people.filter((p) => (p.score_delta ?? 0) > 0).length ?? 0);
    const belowTarget = scoredReps.filter((r) => {
      const cell = skillAttr(r, weakest.key as (typeof MEASURED_SKILLS)[number]['key']);
      return cell.avg_score != null && cell.avg_score < COACHING_TARGET;
    }).length;
    return { strongest, weakest, improvedOnStrong, belowTarget, scoredCount: scoredReps.length };
  }, [skillBreakdown, compareOff, priorFiltered?.rows, improvement.improved, filtered?.people, scoredReps]);

  const weeklyPoints = useMemo(
    () => weeklyAverages(filtered?.trend.series ?? []),
    [filtered?.trend.series],
  );

  const rosterEmpty = repIds != null && scopedReps.length === 0;

  if (loading) {
    return <RouteMorphLoading label="Loading team analytics" variant="embedded" />;
  }

  if (rosterEmpty) {
    return (
      <TeamAnalyticsEmptyPanel
        title="No reps in this team yet"
        body="Choose another team or enroll reps in this program to see practice, skills, and revenue analytics."
      />
    );
  }

  if (resultsQuery.isError) {
    return (
      <div className="rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-sn-sm text-[color:var(--t1)]">
        Could not load team analytics.{' '}
        <button
          type="button"
          onClick={() => resultsQuery.refetch()}
          className="font-semibold text-[color:var(--blue)] underline-offset-2 hover:underline"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <TeamAnalyticsTabBar active={tab} onChange={selectTab} />

      {tab === 'skills' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-6">
            <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 sm:p-5')}>
              <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Team skill breakdown</h2>
              <p className="mt-1 text-sn-xs text-[color:var(--t2)]">Same skills and scoring used in My Progress.</p>
              <div className="mt-4 flex flex-wrap gap-4 text-sn-xs text-[color:var(--t2)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-[color:var(--blue)]" aria-hidden />
                  Current period
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-[color:color-mix(in_oklab,var(--t3)_40%,var(--s2))]" aria-hidden />
                  Previous period
                </span>
              </div>

              {skillBreakdown.length === 0 ? (
                <p className="mt-6 text-sn-sm text-[color:var(--t2)]">No scored practice in this period yet.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-sn-sm">
                    <thead>
                      <tr className="border-b border-[color:var(--line)] text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                        <th className="pb-2 pr-4 font-semibold">Skill</th>
                        <th className="pb-2 pr-4 font-semibold">Average score</th>
                        <th className="pb-2 pr-4 font-semibold">Change</th>
                      </tr>
                    </thead>
                    <tbody>
                      {skillBreakdown.map((row) => (
                        <tr key={row.key} className="border-b border-[color:var(--line)] last:border-0">
                          <td className="py-3 pr-4 font-medium text-[color:var(--t1)]">{row.label}</td>
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-3">
                              <CompareBars current={row.current ?? 0} prior={row.prior} />
                              <span className="w-8 shrink-0 tabular-nums text-[color:var(--t1)]">
                                {row.current != null ? Math.round(row.current) : ADMIN_EMPTY}
                              </span>
                            </div>
                          </td>
                          <td className="py-3">
                            <DeltaBadge delta={row.delta} compareOff={compareOff} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <p className="mt-4 text-sn-xs text-[color:var(--t3)]">
                {scoredReps.length} reps with scored practice · {sessionCount} sessions · Each rep weighted
                equally.
              </p>
            </section>

            <div className="flex flex-col gap-4">
              {insights ? (
                <>
                  <InsightCard
                    variant="strength"
                    title="Team strength"
                    skill={insights.strongest.label}
                    body={`Highest average score: ${Math.round(insights.strongest.current ?? 0)}/100. ${insights.improvedOnStrong} of ${insights.scoredCount || scoredReps.length} scored reps improved.`}
                    href="/analytics/skills"
                  />
                  <InsightCard
                    variant="coaching"
                    title="Coaching opportunity"
                    skill={insights.weakest.label}
                    body={`Lowest average score: ${Math.round(insights.weakest.current ?? 0)}/100. ${insights.belowTarget} of ${insights.scoredCount || scoredReps.length} scored reps below the ${COACHING_TARGET} point coaching target.`}
                    href="/analytics/skills"
                  />
                </>
              ) : (
                <p className="text-sn-sm text-[color:var(--t2)]">Run more scored practice to surface team insights.</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-6">
            <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 sm:p-5')}>
              <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">How scores are changing</h2>
              <p className="mt-1 text-sn-xs text-[color:var(--t2)]">Weekly team average · scored practice</p>
              {weeklyPoints.length < 2 ? (
                <p className="mt-6 text-sn-sm text-[color:var(--t2)]">Not enough history to plot a weekly trend yet.</p>
              ) : (
                <div className="mt-4 h-[200px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={weeklyPoints} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <defs>
                        <linearGradient id="teamScoreFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.22} />
                          <stop offset="100%" stopColor="var(--blue)" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="var(--line)" vertical={false} strokeDasharray="3 3" />
                      <XAxis dataKey="label" tick={{ fill: 'var(--t3)', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fill: 'var(--t3)', fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
                      <Tooltip
                        contentStyle={{
                          background: 'var(--s2)',
                          border: '1px solid var(--line2)',
                          borderRadius: 10,
                          fontSize: 12,
                        }}
                        formatter={(v: number) => [`${v}`, 'Avg score']}
                      />
                      <Area
                        type="monotone"
                        dataKey="score"
                        stroke="var(--blue)"
                        strokeWidth={2}
                        fill="url(#teamScoreFill)"
                        dot={{ r: 3, fill: 'var(--blue)' }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 sm:p-5')}>
              <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Improvement across the team</h2>
              <p className="mt-1 text-sn-xs text-[color:var(--t2)]">Reps with scores in both periods</p>
              {compareOff ? (
                <p className="mt-6 text-sn-sm text-[color:var(--t2)]">
                  Turn on comparison in the header to see who improved versus a prior period.
                </p>
              ) : improvement.comparable === 0 ? (
                <p className="mt-6 text-sn-sm text-[color:var(--t2)]">No comparable reps for this period yet.</p>
              ) : (
                <div className="mt-5">
                  <ImprovementSegments
                    improved={improvement.improved}
                    unchanged={improvement.unchanged}
                    declined={improvement.declined}
                  />
                  <p className="mt-4 text-sn-xs text-[color:var(--t3)]">
                    Overall practice score · {improvement.comparable} comparable reps
                  </p>
                </div>
              )}
            </section>
          </div>

          {excludedCount > 0 ? (
            <p className="inline-flex items-center gap-2 text-sn-xs text-[color:var(--t2)]">
              <Info className="size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
              {excludedCount} rep{excludedCount === 1 ? '' : 's'} have no scored practice and are excluded from score
              averages.
            </p>
          ) : null}

          <p className="text-sn-xs text-[color:var(--t3)]">
            {analyticsRangeMetricsCaption(dateRange)} · Changes shown in score points. Training activity is shown in
            Practice &amp; completion.
          </p>
        </div>
      ) : null}

      {tab === 'practice' ? (
        <AdminTeamPracticeTab
          dateRange={dateRange}
          repIds={repIds}
          teamRosterSize={scopedReps.length}
          trend={filtered?.trend}
          compareOff={compareOff}
          priorTrendVolume={compareOff ? 0 : priorPayload?.trend?.current_call_volume ?? 0}
          people={filtered?.people ?? []}
          coursesSectionData={coursesSectionData}
          coursesLoading={coursesLoading}
          heatmap={heatmap}
        />
      ) : null}

      {tab === 'sales' ? <AdminTeamSalesTab dateRange={dateRange} repIds={repIds} /> : null}
    </div>
  );
}
