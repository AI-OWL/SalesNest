'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  BookOpen,
  Building2,
  ClipboardList,
  Gauge,
  Layers,
  MapPin,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';

import { Reveal } from '@/components/analytics/ui/Reveal';
import { TIMELINE } from '@/components/analytics/ui/motion';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { analyticsRangeMetricsCaption } from '@/lib/analytics/analyticsDateRange';
import type { AdminAnalyticsSection } from '@/store/adminAnalyticsStore';
import { cn } from '@/lib/utils';

import {
  fetchAssignments,
  fetchContentHealth,
  fetchEngagement,
  fetchFunnel,
  fetchInsightCard,
  fetchLocationComparison,
  fetchOutcomeProof,
  fetchRamping,
  fetchSkillGaps,
  fetchTeamPerformance,
  fetchThroughput,
  suiteWindowFromRange,
} from './api';
import { SuiteFunnelChart, SuiteLineChart, SuitePieChart } from './suiteCharts';
import { SuiteKpiStrip, type SuiteKpi } from './SuiteKpiStrip';
import {
  READINESS_CARD_SURFACE,
  StatusPill,
  SuiteCardShell,
  SuiteQuietEmpty,
  TrendDelta,
} from './suiteUi';

const TEAM_PAGE_SIZE = 8;

function formatSince(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'your last check in';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export type AnalyticsSuiteProps = {
  section: AdminAnalyticsSection;
  dateRange: AnalyticsDateRange;
  /** Optional workspace KPIs from overview (team/courses). */
  overviewKpis?: {
    enrolled?: number;
    sessions?: number;
    avg_completion?: number;
    graduated?: number;
    enrolled_delta?: number | null;
    sessions_delta?: number | null;
    avg_completion_delta?: number | null;
    graduated_delta?: number | null;
  } | null;
  flaggedCount?: number;
};

export function AnalyticsSuite({
  section,
  dateRange,
  overviewKpis,
  flaggedCount = 0,
}: AnalyticsSuiteProps) {
  const window = suiteWindowFromRange(dateRange);
  const hint = `vs prior ${analyticsRangeMetricsCaption(dateRange).toLowerCase()}`;
  const funnelWindow = window === '7d' || window === '30d' ? '12m' : window;

  const needTeam = section === 'team';
  const needCourses = section === 'courses';
  const needVoice = section === 'voice';
  const needCrm = section === 'crm';
  const needOnboarding = section === 'onboarding';

  const insightQ = useQuery({
    queryKey: ['analytics-suite', 'insight'],
    queryFn: fetchInsightCard,
    staleTime: 60_000,
    enabled: needTeam,
  });
  const funnelQ = useQuery({
    queryKey: ['analytics-suite', 'funnel', funnelWindow],
    queryFn: () => fetchFunnel(funnelWindow),
    staleTime: 90_000,
    enabled: needTeam || needCourses,
  });
  const teamQ = useQuery({
    queryKey: ['analytics-suite', 'team', window],
    queryFn: () => fetchTeamPerformance(window),
    staleTime: 90_000,
    enabled: needTeam,
  });
  const rampQ = useQuery({
    queryKey: ['analytics-suite', 'ramping', window],
    queryFn: () => fetchRamping(window),
    staleTime: 90_000,
    enabled: needTeam || needCourses,
  });
  const throughputQ = useQuery({
    queryKey: ['analytics-suite', 'throughput', window],
    queryFn: () => fetchThroughput(window),
    staleTime: 90_000,
    enabled: needVoice || needTeam,
  });
  const skillsQ = useQuery({
    queryKey: ['analytics-suite', 'skills', window],
    queryFn: () => fetchSkillGaps(window),
    staleTime: 90_000,
    enabled: needVoice || needTeam,
  });
  const outcomeQ = useQuery({
    queryKey: ['analytics-suite', 'outcome', window],
    queryFn: () => fetchOutcomeProof(window),
    staleTime: 90_000,
    enabled: needCrm,
  });
  const engagementQ = useQuery({
    queryKey: ['analytics-suite', 'engagement', window],
    queryFn: () => fetchEngagement(window),
    staleTime: 90_000,
    enabled: needTeam || needCrm,
  });
  const contentQ = useQuery({
    queryKey: ['analytics-suite', 'content', window],
    queryFn: () => fetchContentHealth(window),
    staleTime: 90_000,
    enabled: needOnboarding,
  });
  const assignQ = useQuery({
    queryKey: ['analytics-suite', 'assignments', window],
    queryFn: () => fetchAssignments(window),
    staleTime: 90_000,
    enabled: needCourses || needTeam,
  });
  const locationQ = useQuery({
    queryKey: ['analytics-suite', 'locations', window],
    queryFn: () => fetchLocationComparison(window),
    staleTime: 90_000,
    enabled: needTeam,
  });

  const kpis: SuiteKpi[] = useMemo(() => {
    if (needTeam) {
      const atRisk = (teamQ.data?.reps ?? []).filter((r) => r.status === 'at_risk').length;
      return [
        {
          label: 'Enrolled reps',
          value: String(overviewKpis?.enrolled ?? teamQ.data?.sample_size ?? 0),
          delta: overviewKpis?.enrolled_delta ?? null,
          hint,
        },
        {
          label: 'Practice sessions',
          value: String(overviewKpis?.sessions ?? throughputQ.data?.sessions_started ?? 0),
          delta: overviewKpis?.sessions_delta ?? null,
          hint,
        },
        {
          label: 'Avg completion',
          value:
            overviewKpis?.avg_completion != null
              ? `${Math.round(overviewKpis.avg_completion)}%`
              : 'None',
          delta: overviewKpis?.avg_completion_delta ?? null,
          hint,
        },
        {
          label: 'At risk',
          value: String(flaggedCount || atRisk),
          delta: null,
          hint: 'Needs coaching',
        },
      ];
    }
    if (needCourses) {
      const stages = funnelQ.data?.stages ?? [];
      const certified = stages.find((s) => s.key === 'certified')?.count ?? overviewKpis?.graduated ?? 0;
      return [
        {
          label: 'Enrolled',
          value: String(overviewKpis?.enrolled ?? stages.find((s) => s.key === 'new_hire')?.count ?? 0),
          delta: overviewKpis?.enrolled_delta ?? null,
          hint,
        },
        {
          label: 'Modules halfway',
          value: String(stages.find((s) => s.key === 'modules_50pct')?.count ?? 0),
          delta: null,
          hint: 'In pipeline',
        },
        {
          label: 'Certified',
          value: String(certified),
          delta: overviewKpis?.graduated_delta ?? null,
          hint,
        },
        {
          label: 'Open assignments',
          value: String(assignQ.data?.sample_size ?? 0),
          delta: null,
          hint: 'Practice Desk',
        },
      ];
    }
    if (needVoice) {
      const t = throughputQ.data;
      return [
        {
          label: 'Sessions started',
          value: String(t?.sessions_started ?? 0),
          delta: null,
          hint,
        },
        {
          label: 'Sessions completed',
          value: String(t?.sessions_completed ?? 0),
          delta: null,
          hint,
        },
        {
          label: 'Completion rate',
          value: t?.completion_rate_pct != null ? `${t.completion_rate_pct}%` : 'None',
          delta: t?.completion_delta ?? null,
          hint,
        },
        {
          label: 'Per active rep / wk',
          value:
            t?.avg_sessions_per_active_rep_per_week != null
              ? String(t.avg_sessions_per_active_rep_per_week)
              : 'None',
          delta: null,
          hint: 'Practice cadence',
        },
      ];
    }
    if (needCrm) {
      return [
        {
          label: 'Drops posted',
          value: String(engagementQ.data?.drops_posted ?? 0),
          delta: engagementQ.data?.drops_delta ?? null,
          hint,
        },
        {
          label: 'Cred awarded',
          value: String(engagementQ.data?.cred_awarded ?? 0),
          delta: null,
          hint,
        },
        {
          label: 'Outcome ready',
          value: outcomeQ.data?.ready ? 'Yes' : 'Not yet',
          delta: null,
          hint: outcomeQ.data?.ready
            ? 'Sample met'
            : `Need ${outcomeQ.data?.min_sample_size ?? 15}+ per side`,
        },
        {
          label: 'Follow edges',
          value: String(engagementQ.data?.follow_edges ?? 0),
          delta: null,
          hint: 'Floor network',
        },
      ];
    }
    // onboarding
    const states = contentQ.data?.states ?? [];
    const verified = states.find((s) => s.key === 'verified')?.count ?? 0;
    const disputed = states.find((s) => s.key === 'disputed')?.count ?? 0;
    return [
      {
        label: 'Fields reviewed',
        value: String(contentQ.data?.sample_size ?? 0),
        delta: null,
        hint: 'Company Information',
      },
      {
        label: 'Verified',
        value: String(verified),
        delta: null,
        hint: 'Current',
      },
      {
        label: 'Needs attention',
        value: String(
          (states.find((s) => s.key === 'likely')?.count ?? 0) +
            disputed +
            (states.find((s) => s.key === 'unknown')?.count ?? 0),
        ),
        delta: null,
        hint: 'Stale or unclear',
      },
      {
        label: 'Conflicts',
        value: String(contentQ.data?.unresolved_conflicts ?? 0),
        delta: null,
        hint: 'Unresolved',
      },
    ];
  }, [
    needTeam,
    needCourses,
    needVoice,
    needCrm,
    overviewKpis,
    teamQ.data,
    throughputQ.data,
    funnelQ.data,
    assignQ.data,
    engagementQ.data,
    outcomeQ.data,
    contentQ.data,
    flaggedCount,
    hint,
  ]);

  const kpiLoading =
    (needTeam && teamQ.isPending && !overviewKpis) ||
    (needVoice && throughputQ.isPending) ||
    (needCrm && engagementQ.isPending) ||
    (needOnboarding && contentQ.isPending);

  const statusPie = useMemo(() => {
    const reps = teamQ.data?.reps ?? [];
    const counts = { at_risk: 0, ramping: 0, on_track: 0 };
    for (const r of reps) counts[r.status] += 1;
    return [
      { name: 'At risk', value: counts.at_risk, color: '#f87171' },
      { name: 'Ramping', value: counts.ramping, color: '#fbbf24' },
      { name: 'On track', value: counts.on_track, color: '#34d399' },
    ];
  }, [teamQ.data]);

  const skillPie = useMemo(
    () =>
      (skillsQ.data?.dimensions ?? [])
        .filter((d) => d.below_target_count > 0)
        .map((d) => ({
          name: d.label,
          value: d.below_target_count,
        })),
    [skillsQ.data],
  );

  const contentPie = useMemo(
    () =>
      (contentQ.data?.states ?? []).map((s) => ({
        name: s.label,
        value: s.count,
        color:
          s.key === 'verified'
            ? '#34d399'
            : s.key === 'likely'
              ? '#fbbf24'
              : s.key === 'disputed'
                ? '#f87171'
                : 'color-mix(in oklab, var(--t3) 70%, transparent)',
      })),
    [contentQ.data],
  );

  const archetypePie = useMemo(
    () =>
      (throughputQ.data?.archetypes ?? []).slice(0, 6).map((a) => ({
        name: a.name,
        value: a.count,
      })),
    [throughputQ.data],
  );

  const rampLine = useMemo(
    () =>
      (rampQ.data?.trend ?? []).map((p) => ({
        label: p.date.slice(5),
        value: p.value,
      })),
    [rampQ.data],
  );

  const locationHidden = Boolean(locationQ.data?.hidden) || locationQ.data == null;
  const [teamPage, setTeamPage] = useState(1);
  const teamReps = useMemo(() => teamQ.data?.reps ?? [], [teamQ.data?.reps]);
  const teamPageCount = Math.max(1, Math.ceil(teamReps.length / TEAM_PAGE_SIZE));
  const teamPageRows = useMemo(() => {
    const start = (teamPage - 1) * TEAM_PAGE_SIZE;
    return teamReps.slice(start, start + TEAM_PAGE_SIZE);
  }, [teamReps, teamPage]);

  return (
    <div className="space-y-4 sm:space-y-5">
      <Reveal delay={TIMELINE.infoRow}>
        <SuiteKpiStrip items={kpis} loading={kpiLoading} />
      </Reveal>

      {needTeam ? (
        <>
          <Reveal delay={TIMELINE.infoRow}>
            <section className={cn(READINESS_CARD_SURFACE, 'px-4 py-4 sm:px-5')}>
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset',
                    WORKSPACE_KPI_ICON_SHELL.emerald,
                  )}
                >
                  <TrendingUp className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-sn-sm font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
                    What changed since {insightQ.data ? formatSince(insightQ.data.since) : 'last check in'}
                  </h2>
                  {insightQ.isPending ? (
                    <p className="mt-2 text-sn-sm text-[color:var(--t3)]">Checking recent shifts…</p>
                  ) : insightQ.data?.empty_message || !insightQ.data?.items.length ? (
                    <p className="mt-2 text-sn-sm text-[color:var(--t3)]">
                      {insightQ.data?.empty_message ?? 'No major changes. Steady as usual.'}
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {insightQ.data.items.map((item) => (
                        <li key={item.metric_key} className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
                          <span className="font-medium text-[color:var(--t1)]">{item.label}</span>
                          {': '}
                          {item.sentence}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          </Reveal>

          <div className="grid gap-3 lg:grid-cols-2">
            <SuiteCardShell
              icon={Layers}
              iconTone="sky"
              title="Hire to Ready"
              subtitle="New hire training pipeline"
              defaultOpen
            >
              {funnelQ.data?.empty_message ? (
                <SuiteQuietEmpty message={funnelQ.data.empty_message} />
              ) : (
                <SuiteFunnelChart
                  stages={funnelQ.data?.stages ?? []}
                  emptyMessage="No new hires in this period. Funnel fills when hiring resumes."
                />
              )}
            </SuiteCardShell>

            <SuiteCardShell
              icon={Users}
              iconTone="emerald"
              title="Team status mix"
              subtitle="At risk, ramping, and on track"
              defaultOpen
            >
              <SuitePieChart
                data={statusPie}
                emptyMessage="No team activity yet this period."
              />
            </SuiteCardShell>
          </div>

          <div className="space-y-2.5">
            <SuiteCardShell
              icon={Users}
              iconTone="blue"
              title="Team performance"
              subtitle="Roster by risk and score trend"
              defaultOpen
            >
              {teamQ.data?.empty_message ? (
                <SuiteQuietEmpty message={teamQ.data.empty_message} />
              ) : (
                <div className="space-y-3">
                  <div className="overflow-hidden rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] dark:bg-[color:var(--s3)]/40">
                    <div className="overflow-x-auto">
                      <table className="sn-table-05 w-full min-w-[36rem] text-left text-sn-sm">
                        <thead>
                          <tr className="border-b border-[color:var(--line2)] text-sn-xs text-[color:var(--t3)]">
                            <th className="px-3 py-2.5 font-medium">Rep</th>
                            <th className="px-3 py-2.5 font-medium">Status</th>
                            <th className="px-3 py-2.5 font-medium">Score</th>
                            <th className="px-3 py-2.5 font-medium">Change</th>
                            <th className="px-3 py-2.5 font-medium">Last active</th>
                          </tr>
                        </thead>
                        <tbody>
                          {teamPageRows.map((r) => (
                            <tr
                              key={r.user_id}
                              className="border-b border-[color:var(--line2)] last:border-0"
                            >
                              <td className="px-3 py-3">
                                <Link
                                  href="/team?tab=team"
                                  className="font-medium text-[color:var(--t1)] hover:underline"
                                >
                                  {r.name}
                                </Link>
                              </td>
                              <td className="px-3 py-3">
                                <StatusPill status={r.status} />
                              </td>
                              <td className="px-3 py-3 tabular-nums text-[color:var(--t2)]">
                                {r.score != null ? r.score.toFixed(0) : 'None'}
                              </td>
                              <td className="px-3 py-3">
                                <TrendDelta value={r.score_delta} />
                              </td>
                              <td className="px-3 py-3 text-[color:var(--t3)]">
                                {r.last_active_at
                                  ? new Date(r.last_active_at).toLocaleDateString()
                                  : 'None'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <DataTablePagination
                    currentPage={Math.min(teamPage, teamPageCount)}
                    totalPages={teamPageCount}
                    totalItems={teamReps.length}
                    itemsPerPage={TEAM_PAGE_SIZE}
                    onPageChange={setTeamPage}
                    showWhenEmpty
                  />
                </div>
              )}
            </SuiteCardShell>

            <SuiteCardShell
              icon={Gauge}
              iconTone="amber"
              title="Ramping"
              subtitle="Ramp speed trend and active new hires"
              defaultOpen={!rampQ.data?.hidden}
              hidden={rampQ.data?.hidden === true}
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-baseline gap-3">
                  <p className="text-sn-sm text-[color:var(--t2)]">
                    Avg ramp{' '}
                    <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                      {rampQ.data?.avg_ramp_weeks != null
                        ? `${rampQ.data.avg_ramp_weeks} wks`
                        : 'None'}
                    </span>
                  </p>
                  <TrendDelta value={rampQ.data?.avg_ramp_delta} />
                </div>
                <SuiteLineChart
                  data={rampLine}
                  emptyMessage="Not enough completed ramps for a trend yet."
                  valueSuffix=" wks"
                />
                <ul className="divide-y divide-[color:var(--line2)]">
                  {(rampQ.data?.active_hires ?? []).slice(0, 8).map((h) => (
                    <li key={h.user_id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sn-sm font-medium text-[color:var(--t1)]">
                          {h.name}
                        </p>
                        <p className="text-sn-xs text-[color:var(--t3)]">
                          {h.weeks_elapsed.toFixed(1)} wks of {h.benchmark_weeks} wk target
                          {h.progress_pct != null ? ` · ${h.progress_pct.toFixed(0)}% modules` : ''}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium',
                          h.on_plan
                            ? 'bg-emerald-500/10 text-emerald-700'
                            : 'bg-amber-500/10 text-amber-800',
                        )}
                      >
                        {h.on_plan ? 'On plan' : 'Behind'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </SuiteCardShell>

            <SuiteCardShell
              icon={Target}
              iconTone="orange"
              title="Skill gaps"
              subtitle="Where scored practice is below target"
            >
              {skillsQ.data?.empty_message ? (
                <SuiteQuietEmpty message={skillsQ.data.empty_message} />
              ) : (
                <SuitePieChart
                  data={skillPie}
                  emptyMessage="Not enough scored sessions yet to identify patterns."
                />
              )}
            </SuiteCardShell>

            <SuiteCardShell
              icon={MapPin}
              iconTone="sky"
              title="Location comparison"
              subtitle="Multi location momentum"
              hidden={locationHidden}
            >
              <ul className="divide-y divide-[color:var(--line2)]">
                {(locationQ.data?.locations ?? []).map((loc) => (
                  <li
                    key={loc.dealership_id}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div>
                      <p className="text-sn-sm font-medium text-[color:var(--t1)]">{loc.name}</p>
                      <p className="text-sn-xs text-[color:var(--t3)]">Rank #{loc.risk_rank}</p>
                    </div>
                    <p className="text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
                      {loc.momentum_score != null ? loc.momentum_score : 'None'}
                    </p>
                  </li>
                ))}
              </ul>
            </SuiteCardShell>
          </div>
        </>
      ) : null}

      {needCourses ? (
        <div className="space-y-2.5">
          <div className="grid gap-3 lg:grid-cols-2">
            <SuiteCardShell
              icon={Layers}
              iconTone="sky"
              title="Course pipeline"
              subtitle="Enrollment through certification"
              defaultOpen
            >
              {funnelQ.data?.empty_message ? (
                <SuiteQuietEmpty message={funnelQ.data.empty_message} />
              ) : (
                <SuiteFunnelChart
                  stages={funnelQ.data?.stages ?? []}
                  emptyMessage="No new enrollments in this period."
                />
              )}
            </SuiteCardShell>
            <SuiteCardShell
              icon={Gauge}
              iconTone="amber"
              title="Ramp speed"
              subtitle="Weeks to ready over time"
              defaultOpen
            >
              <SuiteLineChart
                data={rampLine}
                emptyMessage="Not enough course completions for a trend yet."
                valueSuffix=" wks"
              />
            </SuiteCardShell>
          </div>
          <SuiteCardShell
            icon={ClipboardList}
            iconTone="blue"
            title="Assignment tracking"
            subtitle="Active Practice Desk work"
            defaultOpen
          >
            {assignQ.data?.empty_message ? (
              <SuiteQuietEmpty message={assignQ.data.empty_message} />
            ) : (
              <ul className="divide-y divide-[color:var(--line2)]">
                {(assignQ.data?.assignments ?? []).map((a) => (
                  <li key={a.assignment_id} className="py-2.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-sn-sm font-medium text-[color:var(--t1)]">{a.title}</p>
                      <p className="shrink-0 text-sn-xs tabular-nums text-[color:var(--t3)]">
                        {a.completed_count}/{a.total_count}
                      </p>
                    </div>
                    <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
                      Incomplete:{' '}
                      {a.completions
                        .filter((c) => c.status !== 'completed')
                        .map((c) => c.name)
                        .join(', ') || 'None'}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </SuiteCardShell>
        </div>
      ) : null}

      {needVoice ? (
        <div className="space-y-2.5">
          <div className="grid gap-3 lg:grid-cols-2">
            <SuiteCardShell
              icon={Activity}
              iconTone="blue"
              title="Scenario mix"
              subtitle="Which practice personas get used"
              defaultOpen
            >
              {throughputQ.data?.empty_message ? (
                <SuiteQuietEmpty message={throughputQ.data.empty_message} />
              ) : (
                <SuitePieChart
                  data={archetypePie}
                  emptyMessage="No practice activity recorded yet this period."
                />
              )}
            </SuiteCardShell>
            <SuiteCardShell
              icon={Target}
              iconTone="orange"
              title="Skill gaps"
              subtitle="Dimensions with the most reps below target"
              defaultOpen
            >
              {skillsQ.data?.empty_message ? (
                <SuiteQuietEmpty message={skillsQ.data.empty_message} />
              ) : (
                <SuitePieChart
                  data={skillPie}
                  emptyMessage="Not enough scored sessions yet to identify patterns."
                />
              )}
            </SuiteCardShell>
          </div>
          <SuiteCardShell
            icon={Activity}
            iconTone="emerald"
            title="Busy practice times"
            subtitle="When the team actually trains"
          >
            {throughputQ.data?.empty_message ? (
              <SuiteQuietEmpty message={throughputQ.data.empty_message} />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="mb-2 text-sn-xs text-[color:var(--t3)]">Busiest days</p>
                  <SuiteLineChart
                    data={(throughputQ.data?.busy_days ?? []).map((d) => ({
                      label: d.label,
                      value: d.count,
                    }))}
                    emptyMessage="No day of week signal yet."
                  />
                </div>
                <div>
                  <p className="mb-2 text-sn-xs text-[color:var(--t3)]">Busiest hours</p>
                  <SuiteLineChart
                    data={(throughputQ.data?.busy_hours ?? []).map((d) => ({
                      label: d.label.replace(':00', ''),
                      value: d.count,
                    }))}
                    emptyMessage="No hour of day signal yet."
                  />
                </div>
              </div>
            )}
          </SuiteCardShell>
        </div>
      ) : null}

      {needCrm ? (
        <div className="space-y-2.5">
          <div className="grid gap-3 lg:grid-cols-2">
            <SuiteCardShell
              icon={BookOpen}
              iconTone="sky"
              title="Floor engagement"
              subtitle="Drops and network density"
              defaultOpen
            >
              {engagementQ.data?.empty_message ? (
                <SuiteQuietEmpty message={engagementQ.data.empty_message} />
              ) : (
                <div className="space-y-3">
                  <SuitePieChart
                    data={[
                      {
                        name: 'Drops',
                        value: engagementQ.data?.drops_posted ?? 0,
                        color: 'var(--blue)',
                      },
                      {
                        name: 'Cred',
                        value: engagementQ.data?.cred_awarded ?? 0,
                        color: '#34d399',
                      },
                      {
                        name: 'Follows',
                        value: engagementQ.data?.follow_edges ?? 0,
                        color: '#fbbf24',
                      },
                    ]}
                    emptyMessage="No Floor activity yet this period."
                  />
                  {engagementQ.data?.most_reacted_drop ? (
                    <p className="text-sn-xs text-[color:var(--t3)]">
                      Most reacted:{' '}
                      <span className="text-[color:var(--t2)]">
                        “{engagementQ.data.most_reacted_drop}”
                      </span>
                    </p>
                  ) : null}
                  <Link
                    href="/flock"
                    className="inline-flex text-sn-xs font-medium text-[color:var(--blue)] hover:underline"
                  >
                    Open the Floor
                  </Link>
                </div>
              )}
            </SuiteCardShell>
            <SuiteCardShell
              icon={Target}
              iconTone="emerald"
              title="Outcome proof"
              subtitle="Close rate with practice before the call vs without"
              defaultOpen
            >
              {!outcomeQ.data?.ready || outcomeQ.data.empty_message ? (
                <SuiteQuietEmpty
                  message={
                    outcomeQ.data?.empty_message ??
                    'Still gathering enough data to show this comparison reliably.'
                  }
                />
              ) : (
                <SuitePieChart
                  data={[
                    {
                      name: 'Practiced first',
                      value: outcomeQ.data.practiced_close_rate_pct ?? 0,
                      color: '#34d399',
                    },
                    {
                      name: 'No practice',
                      value: outcomeQ.data.no_practice_close_rate_pct ?? 0,
                      color: '#f87171',
                    },
                  ]}
                  emptyMessage="Still gathering enough data to show this comparison reliably."
                />
              )}
            </SuiteCardShell>
          </div>
        </div>
      ) : null}

      {needOnboarding ? (
        <div className="space-y-2.5">
          <div className="grid gap-3 lg:grid-cols-2">
            <SuiteCardShell
              icon={Building2}
              iconTone="blue"
              title="Content health"
              subtitle="Company Information freshness"
              defaultOpen
            >
              {contentQ.data?.all_current ? (
                <SuiteQuietEmpty message="All content is current." />
              ) : (
                <SuitePieChart
                  data={contentPie}
                  emptyMessage="Company Information has not been set up yet."
                />
              )}
            </SuiteCardShell>
            <SuiteCardShell
              icon={ClipboardList}
              iconTone="amber"
              title="Flagged fields"
              subtitle="Review these in Company Information"
              defaultOpen
            >
              {(contentQ.data?.flagged.length ?? 0) === 0 ? (
                <SuiteQuietEmpty message="No flagged fields right now." />
              ) : (
                <ul className="divide-y divide-[color:var(--line2)]">
                  {(contentQ.data?.flagged ?? []).slice(0, 10).map((f) => (
                    <li key={f.field_key} className="flex items-center justify-between gap-3 py-2.5">
                      <p className="text-sn-sm text-[color:var(--t1)]">{f.field_label}</p>
                      <span className="text-sn-xs capitalize text-[color:var(--t3)]">{f.state}</span>
                    </li>
                  ))}
                </ul>
              )}
              <Link
                href="/companydna"
                className="mt-3 inline-flex text-sn-xs font-medium text-[color:var(--blue)] hover:underline"
              >
                Review in Company Information
              </Link>
            </SuiteCardShell>
          </div>
        </div>
      ) : null}
    </div>
  );
}

