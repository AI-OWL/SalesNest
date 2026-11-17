'use client';

import { useMemo, type ReactNode } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useReducedMotion } from 'framer-motion';
import {
  Area,
  AreaChart,
  CartesianGrid,
  LabelList,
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
import { Skeleton } from '@/components/analytics/ui/Skeleton';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { ScrollPop } from '@/components/ui/scroll-pop';
import {
  analyticsCompareRange,
  analyticsRangeMetricsCaption,
  isoDateOnly,
  type AnalyticsCompareMode,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import type { TeamAnalyticsTabId } from '@/lib/analytics/analyticsUrlState';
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

export type TeamTabId = TeamAnalyticsTabId;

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

function skillMoveCounts(
  currentRows: TeamResultsSkillRow[],
  priorRows: TeamResultsSkillRow[] | undefined,
  key: (typeof MEASURED_SKILLS)[number]['key'],
): { improved: number; comparable: number } {
  const priorByUser = new Map((priorRows ?? []).map((r) => [r.user_id, r]));
  let improved = 0;
  let comparable = 0;
  for (const row of currentRows) {
    const cell = skillAttr(row, key);
    if (cell.avg_score == null || cell.session_count <= 0) continue;
    const priorScore = priorByUser.get(row.user_id);
    const prev = priorScore ? skillAttr(priorScore, key).avg_score : null;
    if (prev == null) continue;
    comparable += 1;
    if (cell.avg_score > prev) improved += 1;
  }
  return { improved, comparable };
}

function repsBelowTarget(
  rows: TeamResultsSkillRow[],
  key: (typeof MEASURED_SKILLS)[number]['key'],
): { below: number; scored: number } {
  let below = 0;
  let scored = 0;
  for (const row of rows) {
    const cell = skillAttr(row, key);
    if (cell.avg_score == null || cell.session_count <= 0) continue;
    scored += 1;
    if (cell.avg_score < COACHING_TARGET) below += 1;
  }
  return { below, scored };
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
  if (compareOff || delta == null) {
    return (
      <span className="inline-flex min-w-[2.25rem] justify-center rounded-lg bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-semibold tabular-nums text-[color:var(--t3)]">
        —
      </span>
    );
  }
  if (delta === 0) {
    return (
      <span className="inline-flex min-w-[2.25rem] justify-center rounded-lg bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-semibold tabular-nums text-[color:var(--t2)]">
        0
      </span>
    );
  }
  const up = delta > 0;
  return (
    <span
      className={cn(
        'inline-flex min-w-[2.25rem] justify-center rounded-lg px-2 py-0.5 text-sn-xs font-semibold tabular-nums',
        up
          ? 'bg-[color:var(--gt)] text-[color:var(--g)]'
          : 'bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s1))] text-[color:var(--r)]',
      )}
    >
      {up ? '+' : ''}
      {Math.round(delta)}
    </span>
  );
}

function clampScore(n: number) {
  return Math.min(100, Math.max(0, n));
}

function CompareBars({ current, prior }: { current: number; prior: number | null }) {
  return (
    <div className="flex min-w-[8rem] flex-1 flex-col justify-center gap-1" aria-hidden>
      <div className="h-3 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))]">
        <div
          className="h-full rounded-full bg-[color:var(--blue)]"
          style={{ width: `${clampScore(current)}%` }}
        />
      </div>
      {prior != null ? (
        <div className="h-2 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--t3)_12%,transparent)]">
          <div
            className="h-full rounded-full bg-[color:color-mix(in_oklab,var(--t3)_55%,var(--s2))]"
            style={{ width: `${clampScore(prior)}%` }}
          />
        </div>
      ) : null}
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
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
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
  body: ReactNode;
  href: string;
}) {
  const isStrength = variant === 'strength';
  return (
    <div
      className={cn(
        'flex h-full gap-3 rounded-[14px] border border-[color:var(--line2)] p-5',
        isStrength ? 'bg-[color:var(--gt)]' : 'bg-[color:var(--at)]',
      )}
    >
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
        <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{title}</p>
        <p className="mt-0.5 text-[1.35rem] font-semibold leading-tight tracking-[-0.02em] text-[color:var(--t1)]">{skill}</p>
        <div className="mt-2 space-y-1 text-sn-sm leading-snug text-[color:var(--t2)]">{body}</div>
        <Link
          href={href}
          className="mt-3 inline-flex items-center gap-1 rounded-md text-sn-sm font-semibold text-[color:var(--blue)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
        >
          Explore skill
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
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
    { label: 'improved', count: improved, color: 'var(--g)', ink: 'white' },
    { label: 'unchanged', count: unchanged, color: 'color-mix(in oklab, var(--t3) 72%, var(--s2))', ink: 'var(--t1)' },
    { label: 'declined', count: declined, color: 'var(--r)', ink: 'white' },
  ];
  const filled = segments.filter((s) => s.count > 0);

  return (
    <div className="space-y-3">
      <div className="flex h-9 overflow-hidden rounded-lg" role="img" aria-label={`${improved} improved, ${unchanged} unchanged, ${declined} declined`}>
        {filled.map((s) => (
          <div
            key={s.label}
            className="flex items-center justify-center text-sn-sm font-semibold tabular-nums"
            style={{
              width: `${(s.count / total) * 100}%`,
              background: s.color,
              color: s.ink,
              minWidth: '2.25rem',
            }}
          >
            {s.count}
          </div>
        ))}
      </div>
      <span className="flex flex-wrap gap-4 text-sn-xs text-[color:var(--t2)]">
        {segments.map((s) => (
          <span key={s.label} className="inline-flex items-center gap-1.5 capitalize">
            <span className="size-2.5 rounded-sm" style={{ background: s.color }} aria-hidden />
            {s.count} {s.label}
          </span>
        ))}
      </span>
    </div>
  );
}

function TeamResultsSkeleton() {
  return (
    <div className="space-y-5" aria-hidden>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5')}>
          <Skeleton className="h-4 w-44" />
          <Skeleton className="mt-3 h-3 w-56" />
          <div className="mt-6 space-y-4">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-7 w-full" />
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-36 w-full rounded-[14px]" />
          <Skeleton className="h-36 w-full rounded-[14px]" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-64 w-full rounded-[14px]" />
        <Skeleton className="h-64 w-full rounded-[14px]" />
      </div>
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
  teamId: string;
  repIds: Set<string> | null;
  teamScopeLoading?: boolean;
  coursesSectionData: CoursesSectionPayload | null;
  coursesLoading?: boolean;
  scopedReps: HatchRepProgressRow[];
  heatmap: HatchTeamHeatmapCell[];
  tab?: TeamTabId;
  /** When true, parent owns Skills / Practice / Sales tabs (Team Analytics header). */
  hideTabBar?: boolean;
  onTabChange?: (tab: TeamTabId) => void;
};

export function AdminTeamAnalyticsView({
  dateRange,
  compareMode,
  teamId,
  repIds,
  teamScopeLoading = false,
  coursesSectionData,
  coursesLoading,
  scopedReps,
  heatmap,
  tab = 'skills',
  hideTabBar = false,
  onTabChange,
}: AdminTeamAnalyticsViewProps) {
  const reduceMotion = useReducedMotion() ?? false;

  const selectTab = (next: TeamTabId) => {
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
      teamId,
    ],
    queryFn: async () => {
      const current = await fetchTeamResults(dateRange, teamId);
      if (current.error || !current.data) throw new Error(current.error ?? 'Failed to load team analytics');
      let prior = null;
      if (priorRange) {
        const priorRes = await fetchTeamResults(priorRange, teamId);
        prior = priorRes.data ?? null;
      }
      return {
        current: current.data,
        prior,
      };
    },
    enabled: !teamScopeLoading,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const loading =
    teamScopeLoading || (resultsQuery.isPending && !resultsQuery.data);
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
    });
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
    const ranked = skillBreakdown
      .filter((r) => r.current != null)
      .sort((a, b) => (b.current ?? 0) - (a.current ?? 0));
    if (!ranked.length) return null;
    const strongest = ranked[0]!;
    const weakest = [...ranked].reverse().find((r) => r.key !== strongest.key) ?? null;
    const rows = filtered?.skills.rows ?? [];
    const strengthMove = compareOff ? null : skillMoveCounts(rows, priorFiltered?.rows, strongest.key);
    const coaching = weakest ? repsBelowTarget(rows, weakest.key) : null;
    return { strongest, weakest, strengthMove, coaching };
  }, [skillBreakdown, compareOff, filtered?.skills.rows, priorFiltered?.rows]);

  const weeklyPoints = useMemo(
    () => weeklyAverages(filtered?.trend.series ?? []),
    [filtered?.trend.series],
  );

  const rosterEmpty = !teamScopeLoading && repIds != null && scopedReps.length === 0;

  const refreshing =
    teamScopeLoading || (resultsQuery.isFetching && Boolean(resultsQuery.data));

  if (rosterEmpty && !loading) {
    return (
      <TeamAnalyticsEmptyPanel
        title="No reps in this team yet"
        body="Choose another team or enroll reps in this program to see practice, skills, and revenue analytics."
      />
    );
  }

  const resultsMissing = !payload;
  const showResultsSkeleton = resultsMissing && loading && tab !== 'sales';
  const showResultsError = resultsMissing && resultsQuery.isError && tab !== 'sales';

  return (
    <div className={cn('space-y-6 transition-opacity duration-200', refreshing && 'opacity-[0.88]')}>
      {hideTabBar ? null : <TeamAnalyticsTabBar active={tab} onChange={selectTab} />}

      {showResultsSkeleton ? (
        <>
          <RouteMorphLoading label="Loading team analytics" variant="embedded" />
          <TeamResultsSkeleton />
        </>
      ) : null}

      {showResultsError ? (
        <div className="rounded-[14px] border border-[color:color-mix(in_oklab,var(--r)_28%,transparent)] bg-[color:color-mix(in_oklab,var(--r)_8%,var(--s1))] px-4 py-3 text-sn-sm text-[color:var(--t1)]">
          Could not load team analytics.{' '}
          <button
            type="button"
            onClick={() => resultsQuery.refetch()}
            className="font-semibold text-[color:var(--blue)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
          >
            Retry
          </button>
        </div>
      ) : null}

      {tab === 'skills' && !showResultsSkeleton && !showResultsError ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(16rem,0.9fr)]">
            <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5')}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Team skill breakdown</h2>
                  <p className="mt-1 text-sn-xs text-[color:var(--t2)]">Same skills and scoring used in My Progress.</p>
                </div>
                <div className="flex flex-wrap gap-4 text-sn-xs text-[color:var(--t2)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[color:var(--blue)]" aria-hidden />
                    Current period
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[color:color-mix(in_oklab,var(--t3)_45%,var(--s2))]" aria-hidden />
                    Previous period
                  </span>
                </div>
              </div>

              {!skillBreakdown.some((row) => row.current != null) ? (
                <p className="mt-6 text-sn-sm text-[color:var(--t2)]">No scored practice in this period yet.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <div className="min-w-[520px]">
                    <div className="grid grid-cols-[minmax(8.5rem,0.85fr)_minmax(12rem,1.5fr)_4.75rem] gap-x-4 border-b border-[color:var(--line)] pb-2 text-sn-xs font-medium text-[color:var(--t3)]">
                      <span>Skill</span>
                      <span>Average score</span>
                      <span>Change</span>
                    </div>
                    {skillBreakdown.map((row) => (
                      <div
                        key={row.key}
                        className="grid grid-cols-[minmax(8.5rem,0.85fr)_minmax(12rem,1.5fr)_4.75rem] items-center gap-x-4 border-b border-[color:var(--line)] py-3 last:border-0"
                      >
                        <span className="font-medium text-[color:var(--t1)]">{row.label}</span>
                        <div className="flex items-center gap-3">
                          <CompareBars current={row.current ?? 0} prior={row.current == null ? null : row.prior} />
                          <span className="w-8 shrink-0 text-right tabular-nums text-[color:var(--t1)]">
                            {row.current != null ? Math.round(row.current) : '—'}
                          </span>
                        </div>
                        <DeltaBadge delta={row.delta} compareOff={compareOff || row.current == null} />
                      </div>
                    ))}
                    <div className="grid grid-cols-[minmax(8.5rem,0.85fr)_minmax(12rem,1.5fr)_4.75rem] gap-x-4 pt-2">
                      <span />
                      <div className="pr-11">
                        <div className="flex justify-between text-[10px] tabular-nums text-[color:var(--t3)]">
                          {[0, 20, 40, 60, 80, 100].map((n) => (
                            <span key={n}>{n}</span>
                          ))}
                        </div>
                        <p className="mt-1 text-center text-[10px] text-[color:var(--t3)]">Score (0–100)</p>
                      </div>
                    </div>
                  </div>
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
                    href="/analytics/skills"
                    body={
                      <>
                        <p>Highest average score: {Math.round(insights.strongest.current ?? 0)}/100</p>
                        {insights.strengthMove && insights.strengthMove.comparable > 0 ? (
                          <p>
                            {insights.strengthMove.improved} of {insights.strengthMove.comparable} scored reps improved.
                          </p>
                        ) : null}
                      </>
                    }
                  />
                  {insights.weakest && insights.coaching ? (
                    <InsightCard
                      variant="coaching"
                      title="Coaching opportunity"
                      skill={insights.weakest.label}
                      href="/analytics/skills"
                      body={
                        <>
                          <p>Lowest average score: {Math.round(insights.weakest.current ?? 0)}/100</p>
                          <p>
                            {insights.coaching.below} of {insights.coaching.scored} scored reps below the {COACHING_TARGET}-point coaching target.
                          </p>
                        </>
                      }
                    />
                  ) : null}
                </>
              ) : (
                <p className="text-sn-sm text-[color:var(--t2)]">Run more scored practice to surface team insights.</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ScrollPop delayMs={0} className="h-full min-w-0">
            <section className={cn(ENTERPRISE_SURFACE_STATIC, 'h-full p-5')}>
              <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">How scores are changing</h2>
              <p className="mt-1 text-sn-xs text-[color:var(--t2)]">Weekly team average · scored practice</p>
              {weeklyPoints.length < 2 ? (
                <p className="mt-6 text-sn-sm text-[color:var(--t2)]">Not enough history to plot a weekly trend yet.</p>
              ) : (
                <div className="mt-4 h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={weeklyPoints} margin={{ top: 18, right: 8, left: -12, bottom: 0 }}>
                      <defs>
                        <linearGradient id="teamScoreFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.22} />
                          <stop offset="100%" stopColor="var(--blue)" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="var(--line)" vertical={false} strokeDasharray="3 3" />
                      <XAxis dataKey="label" tick={{ fill: 'var(--t3)', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis
                        domain={[0, 100]}
                        ticks={[0, 25, 50, 75, 100]}
                        tick={{ fill: 'var(--t3)', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={28}
                      />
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
                        isAnimationActive={!reduceMotion}
                        dot={{ r: 3.5, fill: 'var(--s1)', stroke: 'var(--blue)', strokeWidth: 2 }}
                      >
                        <LabelList
                          dataKey="score"
                          position="top"
                          offset={8}
                          style={{ fill: 'var(--t1)', fontSize: 11, fontWeight: 600 }}
                        />
                      </Area>
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
            </ScrollPop>

            <ScrollPop delayMs={70} className="h-full min-w-0">
            <section className={cn(ENTERPRISE_SURFACE_STATIC, 'h-full p-5')}>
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
            </ScrollPop>
          </div>

          <ScrollPop delayMs={140}>
            <div className="space-y-1.5">
              <p className="inline-flex items-start gap-2 text-sn-xs text-[color:var(--t2)]">
                <Info className="mt-0.5 size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
                {excludedCount > 0
                  ? `${excludedCount} rep${excludedCount === 1 ? '' : 's'} have no scored practice and are excluded from score averages.`
                  : 'Every rep in this view has scored practice, so all of them are included in the averages.'}
              </p>
              <p className="text-sn-xs text-[color:var(--t3)]">
                {analyticsRangeMetricsCaption(dateRange)}. Changes shown in score points. Training activity is shown in
                Practice &amp; completion.
              </p>
            </div>
          </ScrollPop>
        </div>
      ) : null}

      {tab === 'practice' && !showResultsSkeleton && !showResultsError ? (
        <AdminTeamPracticeTab
          dateRange={dateRange}
          teamId={teamId}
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
