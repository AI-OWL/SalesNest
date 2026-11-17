'use client';

import { useMemo, useRef, useState, useEffect } from 'react';
import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  BarChart2,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import { AnalyticsDateRangeControl } from '@/components/analytics/AnalyticsDateRangeControl';
import { ANALYTICS_PAGE_ROOT_CLASS } from '@/components/analytics/analyticsUi';
import { AnalyticsEmptyState } from '@/components/analytics/AnalyticsEmptyState';
import { TeamSkillRadar } from '@/features/hatch-admin/components/TeamSkillRadar';
import { useWorkspaceOnboardingPhase } from '@/hooks/useWorkspaceOnboardingPhase';
import { buildCommandCenterResponse, buildTeamFocus } from '@/features/hatch-admin/lib/commandCenterBuilder';
import { useHatchCommandCenterData } from '@/features/hatch-admin/hooks/useHatchCommandCenterData';
import { useQuery } from '@tanstack/react-query';
import { useAdminTeams, type AdminTeam } from '@/hooks/useAdminTeams';
import { fetchTeam } from '@/features/teams/api';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import {
  SKILL_RADAR_DIMENSIONS,
  type SkillRadarDimension,
  type SkillRadarRepSeries,
} from '@/features/hatch-admin/types/commandCenterTypes';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { cn } from '@/lib/utils';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import type { MetricExplain } from '@/components/ui/metric-detail-panel';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { TeamInsightBanner } from '@/app/(shell)/(workspace)/analytics/skills/teamSkillsAnalyticsPanels';
import { enrichSkillRadarReps } from '@/app/(shell)/(workspace)/analytics/skills/teamSkillsRepUtils';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function repSkillAvg(rep: SkillRadarRepSeries): number {
  return Math.round(
    SKILL_RADAR_DIMENSIONS.reduce((s, d) => s + rep.dimensions[d], 0) /
      SKILL_RADAR_DIMENSIONS.length,
  );
}

/** Prefer Hatch progress avg_score when present; fall back to radar synthesis. */
function repSkillScore(rep: SkillRadarRepSeries): number {
  if (rep.observed_skill_score != null && Number.isFinite(rep.observed_skill_score)) {
    return Math.round(rep.observed_skill_score);
  }
  return repSkillAvg(rep);
}

function teamDimAverages(reps: SkillRadarRepSeries[]): Record<SkillRadarDimension, number> {
  const out = {} as Record<SkillRadarDimension, number>;
  for (const dim of SKILL_RADAR_DIMENSIONS) {
    out[dim] = reps.length
      ? Math.round(reps.reduce((s, r) => s + r.dimensions[dim], 0) / reps.length)
      : 0;
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// Team Selector
// ─────────────────────────────────────────────────────────────────────────────

function TeamSelector({
  teams,
  selected,
  onSelect,
  loading,
}: {
  teams: AdminTeam[];
  selected: AdminTeam;
  onSelect: (t: AdminTeam) => void;
  loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={loading}
        className={cn(
          'flex min-w-[180px] items-center justify-between gap-2 rounded-lg border px-3 py-2',
          'bg-[color:var(--s2)] text-sn-xs font-semibold text-[color:var(--t1)] transition-colors',
          open ? 'border-[color:var(--blue)]/40' : 'border-[color:var(--line2)] hover:border-[color:var(--line2)]',
        )}
      >
        <div className="flex items-center gap-2">
          <span className="size-2 rounded-full flex-shrink-0" style={{ background: selected.color }} />
          {loading ? 'Loading teams…' : selected.name}
        </div>
        <ChevronDown className={cn('size-3.5 text-[color:var(--t3)] transition-transform', open && 'rotate-180')} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.12 }}
            className="absolute left-0 top-[calc(100%+6px)] z-50 w-56 overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-2xl"
          >
            <div className="border-b border-[color:var(--line)] px-3 py-2 text-sn-xs font-bold uppercase tracking-widest text-[color:var(--t3)]">
              Your teams
            </div>
            {teams.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => { onSelect(t); setOpen(false); }}
                className={cn(
                  'flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sn-xs font-medium transition-colors',
                  selected.id === t.id
                    ? 'bg-[color:color-mix(in_oklab,var(--blue)_8%,transparent)] text-[color:var(--t1)]'
                    : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
                )}
              >
                <span className="size-2 rounded-full flex-shrink-0" style={{ background: t.color }} />
                <span className="flex-1">{t.name}</span>
                <span className="text-sn-xs text-[color:var(--t3)]">{t.repCount} reps</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

type SkillKpiCardDef = {
  title: string;
  valueDisplay: string;
  priorDisplay: string;
  headerIcon: LucideIcon;
  headerIconShellClassName: string;
  explain: MetricExplain;
};

// ─────────────────────────────────────────────────────────────────────────────
// Main page
// ─────────────────────────────────────────────────────────────────────────────

export type TeamSkillsAnalyticsViewProps = {
  /** Drop page chrome and use the parent Team dropdown. */
  embedded?: boolean;
  /** Hatch cohort id, or `all`. */
  teamId?: string;
};

export default function TeamSkillsAnalyticsView({
  embedded = false,
  teamId,
}: TeamSkillsAnalyticsViewProps = {}) {
  const [selectedTeam, setSelectedTeam] = useState<AdminTeam>({
    id: 'all',
    name: 'Everyone',
    color: '#4f8ef7',
    repCount: 0,
  });
  const { teams, orgTeamId, loading: teamsLoading } = useAdminTeams();

  const {
    enhancedDashboard, dashboard, loading, initialized, error,
    fetchEnhancedDashboard, teamAnalytics, enrolledProgressReps,
    dateRange, setDateRange, refetchWorkspaceData, workspaceDataVersion,
  } = useHatchCommandCenterData();

  useEffect(() => {
    if (!teams.length) return;
    if (teamId && teamId !== orgTeamId) {
      const match = teams.find((t) => t.id === teamId);
      if (match && match.id !== selectedTeam.id) setSelectedTeam(match);
      return;
    }
    if (teamId === orgTeamId && selectedTeam.id !== orgTeamId) {
      setSelectedTeam(teams.find((t) => t.id === orgTeamId) ?? teams[0]!);
      return;
    }
    if (!embedded && !teams.some((t) => t.id === selectedTeam.id)) {
      setSelectedTeam(teams[0]!);
    }
  }, [teams, selectedTeam.id, teamId, embedded, orgTeamId]);

  const customTeamMembersQuery = useQuery({
    queryKey: ['skills-analytics-team-members', selectedTeam.id],
    queryFn: async () => {
      const res = await fetchTeam(selectedTeam.id);
      if (res.error || !res.data) throw new Error(res.error || 'Failed to load team');
      return new Set((res.data.members ?? []).map((m) => String(m.user_id)));
    },
    enabled: selectedTeam.id !== orgTeamId,
    staleTime: 30_000,
  });

  const effectiveDashboard = useMemo((): EnhancedDashboardData | null => {
    if (enhancedDashboard) return enhancedDashboard;
    if (!dashboard) return null;
    return {
      ...dashboard,
      team_stats: { total_enrolled: 0, in_progress: 0, completed: 0, graduated: 0, avg_progress_percent: 0 },
      course_summary: { id: null, title: null, status: null, module_count: 0, has_content: false },
    };
  }, [dashboard, enhancedDashboard]);

  const cc = useMemo(() => {
    if (!effectiveDashboard) return null;
    return buildCommandCenterResponse(effectiveDashboard, teamAnalytics, enrolledProgressReps);
  }, [effectiveDashboard, teamAnalytics, enrolledProgressReps]);

  const liveReps = useMemo(() => cc?.skill_radar_reps ?? [], [cc]);
  const displayReps = useMemo(
    () => enrichSkillRadarReps(liveReps, enrolledProgressReps),
    [liveReps, enrolledProgressReps],
  );
  const filteredReps = useMemo(() => {
    if (selectedTeam.id === orgTeamId) return displayReps;
    const memberIds = customTeamMembersQuery.data;
    if (!memberIds) return displayReps;
    return displayReps.filter((r) => r.user_id && memberIds.has(String(r.user_id)));
  }, [displayReps, selectedTeam.id, orgTeamId, customTeamMembersQuery.data]);
  const displayTeamFocus = buildTeamFocus(filteredReps);

  const dimAvg = useMemo(() => teamDimAverages(filteredReps), [filteredReps]);
  const teamAvg = useMemo(() => {
    if (!filteredReps.length) return 0;
    return Math.round(filteredReps.reduce((s, r) => s + repSkillScore(r), 0) / filteredReps.length);
  }, [filteredReps]);

  const strongestDim = useMemo(() => {
    const sorted = [...SKILL_RADAR_DIMENSIONS].sort((a, b) => dimAvg[b] - dimAvg[a]);
    return sorted[0] ?? null;
  }, [dimAvg]);

  const weakestDim = displayTeamFocus?.weakest[0]?.name ?? null;
  const activeInProgram = effectiveDashboard?.team_stats.in_progress ?? 0;

  const skillKpiCards = useMemo((): SkillKpiCardDef[] => {
    const strongestScore = strongestDim ? dimAvg[strongestDim as SkillRadarDimension] : null;
    const focusPct = displayTeamFocus?.weakest[0]?.pct;
    const dimensionRows = [...SKILL_RADAR_DIMENSIONS]
      .sort((a, b) => dimAvg[b] - dimAvg[a])
      .map((d) => ({ label: d, value: String(Math.round(dimAvg[d])), share: dimAvg[d] }));
    const repRows = [...filteredReps]
      .map((r) => ({ name: r.name, score: repSkillScore(r) }))
      .sort((a, b) => a.score - b.score)
      .map((r) => ({ label: r.name, value: String(r.score), share: r.score }));

    return [
      {
        title: 'Team avg skill',
        valueDisplay: String(teamAvg),
        priorDisplay: 'Out of 100',
        headerIcon: BarChart2,
        headerIconShellClassName: WORKSPACE_KPI_ICON_SHELL.sky,
        explain: {
          meaning: 'How well your team performs on practice calls, on average, out of 100.',
          calculation: 'Each rep gets a score across 8 call skills (like clarity and objection handling). This averages every rep’s score.',
          breakdownTitle: 'By rep (lowest first)',
          breakdown: repRows,
          emptyBreakdown: 'No scored practice calls yet.',
        },
      },
      {
        title: 'Reps tracked',
        valueDisplay: String(filteredReps.length),
        priorDisplay: `${activeInProgram} active now`,
        headerIcon: Users,
        headerIconShellClassName: WORKSPACE_KPI_ICON_SHELL.violet,
        explain: {
          meaning: 'Reps included in the skill scores on this page.',
          calculation: `${activeInProgram} of them are still working through the training course.`,
        },
      },
      {
        title: 'Strongest skill',
        valueDisplay: strongestScore != null ? String(Math.round(strongestScore)) : '0',
        priorDisplay: strongestDim ?? 'None yet',
        headerIcon: TrendingUp,
        headerIconShellClassName: WORKSPACE_KPI_ICON_SHELL.emerald,
        explain: {
          meaning: strongestDim
            ? `${strongestDim} is the skill your team does best, scoring ${Math.round(strongestScore ?? 0)} out of 100 on average.`
            : 'Your team’s best call skill appears once practice calls are scored.',
          breakdownTitle: 'All 8 skills',
          breakdown: filteredReps.length ? dimensionRows : [],
          emptyBreakdown: 'No scored practice calls yet.',
        },
      },
      {
        title: 'Coaching focus',
        valueDisplay: focusPct != null ? String(focusPct) : '0',
        priorDisplay: weakestDim ?? 'Run more sessions',
        headerIcon: Target,
        headerIconShellClassName: WORKSPACE_KPI_ICON_SHELL.orange,
        explain: {
          meaning: weakestDim
            ? `${weakestDim} is the skill your team struggles with most. Coaching it will lift scores the fastest.`
            : 'Your team’s weakest call skill appears once practice calls are scored.',
          breakdownTitle: 'All 8 skills',
          breakdown: filteredReps.length ? [...dimensionRows].reverse() : [],
          emptyBreakdown: 'No scored practice calls yet.',
        },
      },
    ];
  }, [
    teamAvg,
    filteredReps,
    activeInProgram,
    strongestDim,
    dimAvg,
    weakestDim,
    displayTeamFocus,
  ]);

  const workspaceDataLoaded = workspaceDataVersion > 0;
  const hasSkillData = liveReps.length > 0 || enrolledProgressReps.length > 0;
  const waitingForWorkspaceData = !workspaceDataLoaded && !hasSkillData;
  const isLoading = !error && (!initialized || loading || waitingForWorkspaceData);
  const noTeamData = !error && !isLoading && filteredReps.length === 0;

  const { phase: onboardingPhase, onboardingReady, hasTeam } = useWorkspaceOnboardingPhase({
    totalEnrolled: effectiveDashboard?.team_stats?.total_enrolled,
    moduleCount: effectiveDashboard?.course_summary?.module_count,
    hasRepAnalyticsData:
      hasSkillData || (teamAnalytics?.heatmap?.length ?? 0) > 0,
  });

  const refresh = () => {
    void fetchEnhancedDashboard();
    void refetchWorkspaceData();
  };

  return (
    <div
      className={
        embedded
          ? cn('w-full', ANALYTICS_PAGE_ROOT_CLASS)
          : cn('w-full bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY, ANALYTICS_PAGE_ROOT_CLASS)
      }
    >
        <div className={embedded ? 'space-y-4' : ENTERPRISE_MAIN_SCROLL_CLASS}>

          {!embedded ? (
          <header className="flex flex-col gap-5 border-b border-[color:var(--line2)] pb-6">
            <div className="mb-1 flex items-center gap-1.5 text-sn-xs text-[color:var(--t2)]">
              <Link href="/analytics" className="inline-flex items-center gap-1 transition-colors hover:text-[color:var(--t1)]">
                <ArrowLeft className="size-3" aria-hidden /> Analytics
              </Link>
              <ChevronRight className="size-3 opacity-40" aria-hidden />
              <span className="text-[color:var(--t1)]">Team skills</span>
            </div>

            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
              <div className="min-w-0 flex-1">
                <h1 className="text-[clamp(1.35rem,2.8vw,1.75rem)] font-bold tracking-[-0.04em] text-[color:var(--t1)]">
                  Team skill analytics
                </h1>
              </div>

              <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
                {!noTeamData ? (
                  <TeamSelector
                    teams={teams}
                    selected={selectedTeam}
                    onSelect={setSelectedTeam}
                    loading={teamsLoading}
                  />
                ) : null}

                {!noTeamData ? (
                  <AnalyticsDateRangeControl
                    value={dateRange}
                    onChange={setDateRange}
                    ariaLabel="Team skills time range"
                  />
                ) : null}

                {!noTeamData ? (
                  <button
                    type="button"
                    onClick={refresh}
                    disabled={isLoading}
                    className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 text-sn-xs font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RefreshCw className={cn('size-3.5', isLoading && 'animate-spin')} aria-hidden />
                    Refresh
                  </button>
                ) : null}
              </div>
            </div>
          </header>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-3">
              {!noTeamData ? (
                <AnalyticsDateRangeControl
                  value={dateRange}
                  onChange={setDateRange}
                  ariaLabel="Skill analytics time range"
                />
              ) : null}
            </div>
          )}

          {/* ── ERROR ─────────────────────────────────────── */}
          {error && (
            <div className="mb-5 flex items-start gap-3 rounded-lg border border-red-500/20 bg-red-500/5 px-4 py-3">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-400" />
              <p className="text-sn-sm text-[color:var(--t1)]">
                Could not load team metrics.{' '}
                <button type="button" onClick={refresh} className="font-semibold text-[color:var(--blue)] underline-offset-2 hover:underline">Retry</button>
              </p>
            </div>
          )}

          {/* ── LOADING ───────────────────────────────────── */}
          {isLoading && (
            <RouteMorphLoading label="Loading team skill analytics" variant="embedded" />
          )}

          {/* ── EMPTY ─────────────────────────────────────── */}
          {noTeamData && (
            <AnalyticsEmptyState
              variant="skills"
              phase={onboardingPhase}
              onboardingReady={onboardingReady}
              hasTeam={hasTeam}
              moduleCount={effectiveDashboard?.course_summary?.module_count ?? 0}
              totalEnrolled={effectiveDashboard?.team_stats?.total_enrolled ?? 0}
            />
          )}

          {/* ── CONTENT ───────────────────────────────────── */}
          {!isLoading && !noTeamData && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }} className="space-y-4">

              {/* KPIs — same tiles as owner workspace */}
              <section
                aria-label="Team skill key metrics"
                className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4"
              >
                {skillKpiCards.map((card, index) => (
                  <WorkspaceKpiStatisticCard
                    key={card.title}
                    title={card.title}
                    valueDisplay={card.valueDisplay}
                    priorDisplay={card.priorDisplay}
                    motionDelayMs={index * 55}
                    headerIcon={card.headerIcon}
                    headerIconShellClassName={card.headerIconShellClassName}
                    explain={card.explain}
                  />
                ))}
              </section>

              <TeamInsightBanner focus={displayTeamFocus} dateRange={dateRange} />

              {/* Radar */}
              <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 pb-5 pt-5 shadow-sm">
                <div className="mb-3 flex items-center gap-3">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]">
                    <BarChart2 className="size-3.5 text-[color:var(--blue)]" />
                  </span>
                  <div>
                    <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Skill radar</h2>
                    <p className="text-sn-xs text-[color:var(--t2)]">Team shape across eight voice dimensions</p>
                  </div>
                </div>
                <TeamSkillRadar
                  skill_radar_reps={filteredReps}
                  team_focus_area={displayTeamFocus}
                  onboardingEmptyPhase={onboardingReady ? onboardingPhase ?? undefined : undefined}
                  onboardingEmptyLoading={!onboardingReady}
                  onboardingEmptyVariant="repProgress"
                  flushSurface
                  analyticsVariant
                />
              </div>

            </motion.div>
          )}
      </div>
    </div>
  );
}