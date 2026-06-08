'use client';

import { useMemo, useRef, useState, useEffect } from 'react';
import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  BarChart2,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Flag,
  MessageSquare,
  RefreshCw,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import { TeamSkillRadar } from '@/features/hatch-admin/components/TeamSkillRadar';
import { WorkspaceOnboardingEmptyActions } from '@/components/workspace/WorkspaceOnboardingEmptyActions';
import { useWorkspaceOnboardingPhase } from '@/hooks/useWorkspaceOnboardingPhase';
import { workspaceEmptyStateCopy, onboardingAssignCtaPhase } from '@/lib/workspace/workspaceOnboardingCta';
import { buildCommandCenterResponse, buildTeamFocus } from '@/features/hatch-admin/lib/commandCenterBuilder';
import { useHatchCommandCenterData } from '@/features/hatch-admin/hooks/useHatchCommandCenterData';
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal';
import { useToast, Toast } from '@/app/settings/settings-sections';
import { useAdminTeams, type AdminTeam } from '@/hooks/useAdminTeams';
import { useRepSkillDetail } from '@/hooks/useRepSkillDetail';
import { useRepFlags } from '@/hooks/useRepFlags';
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
import {
  MOCK_TEAM_SKILL_FOCUS,
  MOCK_TEAM_SKILL_REPS,
  MOCK_TEAM_SKILL_STATS,
  USE_MOCK_TEAM_SKILL_ANALYTICS,
} from '@/app/(workspace)/analytics/skills/teamSkillsAnalyticsMock';
import { RepProfileDrawer, TeamInsightBanner } from '@/app/(workspace)/analytics/skills/teamSkillsAnalyticsPanels';
import {
  buildAssignableReps,
  enrichSkillRadarReps,
  resolveRepContext,
} from '@/app/(workspace)/analytics/skills/teamSkillsRepUtils';
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

type RangeDays = 7 | 30 | 90;

const RANGES: { id: RangeDays; label: string }[] = [
  { id: 7, label: '7D' },
  { id: 30, label: '30D' },
  { id: 90, label: '90D' },
];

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

function scoreColor(v: number): string {
  if (v >= 70) return 'var(--blue)';
  if (v >= 40) return '#f59e0b';
  return '#ef4444';
}

function scoreBadgeClass(v: number): string {
  if (v >= 70) return 'bg-[color:color-mix(in_oklab,var(--blue)_15%,transparent)] text-[color:var(--blue)]';
  if (v >= 40) return 'bg-amber-500/10 text-amber-400';
  return 'bg-red-500/10 text-red-400';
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
          'bg-[color:var(--s2)] text-[12px] font-semibold text-[color:var(--t1)] transition-colors',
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
            <div className="border-b border-[color:var(--line)] px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-[color:var(--t3)]">
              Your teams
            </div>
            {teams.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => { onSelect(t); setOpen(false); }}
                className={cn(
                  'flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-[12px] font-medium transition-colors',
                  selected.id === t.id
                    ? 'bg-[color:color-mix(in_oklab,var(--blue)_8%,transparent)] text-[color:var(--t1)]'
                    : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
                )}
              >
                <span className="size-2 rounded-full flex-shrink-0" style={{ background: t.color }} />
                <span className="flex-1">{t.name}</span>
                <span className="text-[11px] text-[color:var(--t3)]">{t.repCount} reps</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function skillKpiComparisonLead(rangeDays: RangeDays): string {
  if (rangeDays === 7) return 'prior week';
  if (rangeDays === 90) return 'prior quarter';
  return 'last month';
}

type SkillKpiCardDef = {
  title: string;
  valueDisplay: string;
  comparisonLead: string;
  priorDisplay: string;
  headerIcon: LucideIcon;
  headerIconShellClassName: string;
};

// ─────────────────────────────────────────────────────────────────────────────
// Main page
// ─────────────────────────────────────────────────────────────────────────────

export default function TeamSkillsAnalyticsView() {
  const [rangeDays, setRangeDays] = useState<RangeDays>(30);
  const [selectedTeam, setSelectedTeam] = useState<AdminTeam>({
    id: 'all',
    name: 'All teams',
    color: '#4f8ef7',
    repCount: 0,
  });
  const [selectedRep, setSelectedRep] = useState<SkillRadarRepSeries | null>(null);
  const [assignTarget, setAssignTarget] = useState<{
    rep: SkillRadarRepSeries;
    courseId: string;
    courseTitle: string;
  } | null>(null);
  const { toast, show: showToast } = useToast();
  const { teams, loading: teamsLoading } = useAdminTeams();
  const { flaggedRepIds, flagRep } = useRepFlags();
  const [libraryCourseOptions, setLibraryCourseOptions] = useState<{ id: string; title: string }[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const courses = await fetchHatchCoursesForLibrary();
      if (cancelled) return;
      setLibraryCourseOptions(
        courses
          .filter((c) => c.status !== 'archived')
          .map((c) => ({ id: c.id, title: c.title })),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const {
    enhancedDashboard, dashboard, loading, initialized, error,
    fetchEnhancedDashboard, teamAnalytics, enrolledProgressReps,
    setRangeDays: setCcRangeDays, refetchWorkspaceData, workspaceDataVersion,
  } = useHatchCommandCenterData();

  const selectedRepUserId = useMemo(() => {
    if (!selectedRep) return null;
    return resolveRepContext(selectedRep, enrolledProgressReps).userId;
  }, [selectedRep, enrolledProgressReps]);

  const { sessions, deltas, trend, courseRecs } = useRepSkillDetail(selectedRepUserId, rangeDays);

  useEffect(() => {
    if (!teams.length) return;
    if (!teams.some((t) => t.id === selectedTeam.id)) {
      setSelectedTeam(teams[0]!);
    }
  }, [teams, selectedTeam.id]);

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
  const usingMockData = USE_MOCK_TEAM_SKILL_ANALYTICS && liveReps.length === 0;
  const displayReps = useMemo(() => {
    const base = usingMockData ? MOCK_TEAM_SKILL_REPS : liveReps;
    return usingMockData ? base : enrichSkillRadarReps(base, enrolledProgressReps);
  }, [usingMockData, liveReps, enrolledProgressReps]);
  const assignableReps = useMemo(
    () => buildAssignableReps(enrolledProgressReps),
    [enrolledProgressReps],
  );
  const filteredReps = useMemo(() => {
    if (selectedTeam.id === 'all') return displayReps;
    return displayReps.filter((r) => r.team_id === selectedTeam.id);
  }, [displayReps, selectedTeam.id]);
  const displayTeamFocus = usingMockData
    ? MOCK_TEAM_SKILL_FOCUS
    : buildTeamFocus(filteredReps);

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
  const sortedReps = useMemo(
    () => [...filteredReps].sort((a, b) => repSkillScore(b) - repSkillScore(a)),
    [filteredReps],
  );
  const activeInProgram = usingMockData
    ? MOCK_TEAM_SKILL_STATS.in_progress
    : (effectiveDashboard?.team_stats.in_progress ?? 0);

  const skillKpiCards = useMemo((): SkillKpiCardDef[] => {
    const periodLead = skillKpiComparisonLead(rangeDays);
    const strongestScore = strongestDim ? dimAvg[strongestDim as SkillRadarDimension] : null;
    const focusPct = displayTeamFocus?.weakest[0]?.pct;

    return [
      {
        title: 'Team avg skill',
        valueDisplay: String(teamAvg),
        comparisonLead: periodLead,
        priorDisplay: 'Across 8 voice dimensions',
        headerIcon: BarChart2,
        headerIconShellClassName: 'bg-sky-500/10 text-sky-400 ring-sky-500/25',
      },
      {
        title: 'Reps tracked',
        valueDisplay: String(filteredReps.length),
        comparisonLead: 'in program',
        priorDisplay: `${activeInProgram} active now`,
        headerIcon: Users,
        headerIconShellClassName: 'bg-violet-500/10 text-violet-300 ring-violet-500/25',
      },
      {
        title: 'Strongest dimension',
        valueDisplay: strongestScore != null ? String(strongestScore) : '—',
        comparisonLead: 'team high',
        priorDisplay: strongestDim ?? '—',
        headerIcon: TrendingUp,
        headerIconShellClassName: 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/25',
      },
      {
        title: 'Coaching focus',
        valueDisplay: focusPct != null ? String(focusPct) : '—',
        comparisonLead: 'weakest area',
        priorDisplay: weakestDim ?? 'Run more sessions',
        headerIcon: Target,
        headerIconShellClassName: 'bg-orange-500/10 text-orange-300 ring-orange-400/30',
      },
    ];
  }, [
    rangeDays,
    teamAvg,
    filteredReps.length,
    activeInProgram,
    strongestDim,
    dimAvg,
    weakestDim,
    displayTeamFocus,
  ]);

  const workspaceDataLoaded = workspaceDataVersion > 0;
  const hasSkillData = liveReps.length > 0 || enrolledProgressReps.length > 0;
  const waitingForWorkspaceData = !workspaceDataLoaded && !hasSkillData;
  const isLoading = usingMockData ? false : !error && (!initialized || loading || waitingForWorkspaceData);
  const noTeamData = !error && !isLoading && filteredReps.length === 0;

  const { phase: onboardingPhase, onboardingReady } = useWorkspaceOnboardingPhase({
    totalEnrolled: effectiveDashboard?.team_stats?.total_enrolled,
    moduleCount: effectiveDashboard?.course_summary?.module_count,
    hasRepAnalyticsData:
      hasSkillData || (teamAnalytics?.heatmap?.length ?? 0) > 0,
  });
  const skillsEmptyCopy =
    onboardingReady && onboardingPhase
      ? workspaceEmptyStateCopy(onboardingAssignCtaPhase(onboardingPhase))
      : {
          title: 'No team skill data yet',
          description:
            'Enroll reps on a training course and run practice sessions. Skill profiles appear here once sessions are recorded.',
        };

  const defaultCourseId = effectiveDashboard?.course_summary?.id ?? null;
  const defaultCourseTitle = effectiveDashboard?.course_summary?.title?.trim() || 'Training program';

  const resolveCourseForAssign = (courseIdOverride?: string, repCtx?: { teamId: string | null }) => {
    const fromOverride = courseIdOverride?.trim();
    if (fromOverride) return fromOverride;
    if (repCtx?.teamId) return repCtx.teamId;
    if (selectedTeam.id !== 'all') return selectedTeam.id;
    if (defaultCourseId) return defaultCourseId;
    const published = libraryCourseOptions.find((c) => c.id);
    return published?.id ?? null;
  };

  const courseTitleForId = (courseId: string) => {
    const teamMatch = teams.find((t) => t.id === courseId);
    if (teamMatch) return teamMatch.name;
    const lib = libraryCourseOptions.find((c) => c.id === courseId);
    if (lib) return lib.title;
    return defaultCourseTitle;
  };

  const openAssignForRep = (rep: SkillRadarRepSeries, courseIdOverride?: string) => {
    const ctx = resolveRepContext(rep, enrolledProgressReps);
    const courseId = resolveCourseForAssign(courseIdOverride, ctx);
    if (!courseId) {
      showToast('Publish a Hatch course in the Library before assigning.', 'error');
      return;
    }
    const userId = ctx.userId;
    if (!userId) {
      showToast(
        'This rep is not linked to a team member yet. Enroll them from Team or Hatch admin first.',
        'error',
      );
      return;
    }
    const enrichedRep: SkillRadarRepSeries = {
      ...rep,
      user_id: userId,
      team_id: ctx.teamId ?? rep.team_id,
    };
    setAssignTarget({
      rep: enrichedRep,
      courseId,
      courseTitle: courseTitleForId(courseId),
    });
  };

  const handleFlagRep = async (rep: SkillRadarRepSeries) => {
    const ctx = resolveRepContext(rep, enrolledProgressReps);
    const userId = ctx.userId;
    if (!userId) {
      showToast('Could not match this rep to a profile — enroll them on Team first.', 'error');
      return;
    }
    if (flaggedRepIds.has(userId)) {
      showToast('Already flagged for coaching follow-up.', 'success');
      return;
    }
    const result = await flagRep(userId);
    showToast(
      result.ok
        ? `Flagged ${rep.name} for coaching.`
        : result.error || 'Could not save flag. Apply rep_flags migration on the database.',
      result.ok ? 'success' : 'error',
    );
  };

  const onRangeChange = (d: RangeDays) => { setRangeDays(d); setCcRangeDays(d); };
  const refresh = () => {
    setSelectedRep(null);
    void fetchEnhancedDashboard();
    void refetchWorkspaceData();
  };

  return (
    <div className={cn('flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>

          {/* ── HEADER ────────────────────────────────────── */}
          <header className="mb-6 border-b border-[color:var(--line)] pb-6">
            <div className="mb-4 flex items-center gap-1.5 text-[11px] text-[color:var(--t2)]">
              <Link href="/analytics" className="inline-flex items-center gap-1 transition-colors hover:text-[color:var(--t1)]">
                <ArrowLeft className="size-3" /> Analytics
              </Link>
              <ChevronRight className="size-3 opacity-40" />
              <span className="text-[color:var(--t1)]">Team skills</span>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-[1.7rem] font-bold tracking-tight text-[color:var(--t1)]">
                  Team skill analytics
                </h1>
                <p className="mt-1.5 max-w-[56ch] text-[12px] leading-relaxed text-[color:var(--t2)]">
                  Eight voice dimensions across enrolled reps — compare cohort shape, spot gaps, and coach
                  from scored practice sessions.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <TeamSelector
                  teams={teams}
                  selected={selectedTeam}
                  onSelect={setSelectedTeam}
                  loading={teamsLoading}
                />

                <div className="flex items-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] p-1">
                  {RANGES.map((r) => (
                    <button
                      key={r.id} type="button"
                      onClick={() => onRangeChange(r.id)}
                      className={cn(
                        'rounded-md px-3.5 py-1.5 text-[11px] font-bold transition-all',
                        rangeDays === r.id ? 'bg-[color:var(--blue)] text-white shadow-sm' : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                      )}
                    >{r.label}</button>
                  ))}
                </div>

                <button
                  type="button" onClick={refresh} disabled={isLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[11px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-40"
                >
                  <RefreshCw className={cn('size-3.5', isLoading && 'animate-spin')} /> Refresh
                </button>
              </div>
            </div>
          </header>

          {/* ── MOCK BANNER ───────────────────────────────── */}
          {usingMockData && (
            <div className="mb-5 flex items-center gap-3 rounded-lg border border-[color:var(--blue)]/20 bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s2))] px-4 py-3 text-[12px] text-[color:var(--t2)]">
              <Zap className="size-3.5 shrink-0 text-[color:var(--blue)]" />
              <span>
                <span className="font-semibold text-[color:var(--blue)]">Preview mode</span>
                {' — '}sample skill profiles. Set{' '}
                <code className="rounded bg-[color:var(--s3)] px-1 py-0.5 text-[11px] text-[color:var(--t1)]">USE_MOCK_TEAM_SKILL_ANALYTICS = false</code>
                {' '}in <code className="text-[11px] text-[color:var(--t1)]">teamSkillsAnalyticsMock.ts</code> when live.
              </span>
            </div>
          )}

          {/* ── ERROR ─────────────────────────────────────── */}
          {error && !usingMockData && (
            <div className="mb-5 flex items-start gap-3 rounded-lg border border-red-500/20 bg-red-500/5 px-4 py-3">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-400" />
              <p className="text-[13px] text-[color:var(--t1)]">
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
            <motion.div
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              className="mt-8 flex flex-col items-center rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] px-8 py-16 text-center"
            >
              <div className="mb-5 flex size-16 items-center justify-center rounded-2xl bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]">
                <Users className="size-8 text-[color:var(--blue)]" />
              </div>
              <h2 className="text-[17px] font-bold text-[color:var(--t1)]">
                {skillsEmptyCopy.title || 'No team skill data yet'}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-[color:var(--t2)]">
                {skillsEmptyCopy.description ||
                  'Enroll reps on a training course and run practice sessions. Skill profiles appear here once sessions are recorded.'}
              </p>
              <div className="mt-6">
                <WorkspaceOnboardingEmptyActions
                  phase={onboardingPhase}
                  loading={!onboardingReady}
                  variant="repProgress"
                  assignHref="/library?tab=courses"
                  className="justify-center [&_a]:inline-flex [&_a]:items-center [&_a]:justify-center [&_a]:gap-2 [&_a]:rounded-xl [&_a]:px-5 [&_a]:py-3 [&_a]:text-[14px]"
                />
              </div>
            </motion.div>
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
                    deltaDisplay="—"
                    tone="neutral"
                    comparisonLead={card.comparisonLead}
                    priorDisplay={card.priorDisplay}
                    motionDelayMs={index * 55}
                    headerIcon={card.headerIcon}
                    headerIconShellClassName={card.headerIconShellClassName}
                  />
                ))}
              </section>

              <TeamInsightBanner focus={displayTeamFocus} rangeDays={rangeDays} />

              {/* Radar */}
              <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 pb-5 pt-5 shadow-sm">
                <div className="mb-3 flex items-center gap-3">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]">
                    <BarChart2 className="size-3.5 text-[color:var(--blue)]" />
                  </span>
                  <div>
                    <h2 className="text-[14px] font-semibold text-[color:var(--t1)]">Skill radar</h2>
                    <p className="text-[11px] text-[color:var(--t2)]">Cohort shape across eight voice dimensions</p>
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

              {/* Rep table */}
              <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] shadow-[0_2px_12px_rgba(0,0,0,0.22)] px-5 pb-5 pt-5">
                <div className="mb-5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-xl bg-violet-500/10 text-violet-300 ring-1 ring-inset ring-violet-500/25">
                      <Users className="size-[18px]" strokeWidth={2} />
                    </span>
                    <div>
                      <h2 className="text-[14px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Rep skill profiles</h2>
                      <p className="text-[12px] text-[color:var(--t2)]">Click a row or use actions to coach</p>
                    </div>
                  </div>
                  <Link href="/team" className="inline-flex items-center gap-1 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s4)]">
                    View all on Team
                    <ChevronRight className="size-3.5" />
                  </Link>
                </div>

                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-[12px]">
                    <thead>
                      <tr className="text-[11px] font-medium text-[color:var(--t2)]">
                        <th className="pb-3 pr-4 font-medium">Rep</th>
                        <th className="pb-3 pr-4 font-medium">Score</th>
                        <th className="hidden pb-3 pr-4 font-medium sm:table-cell">Strongest</th>
                        <th className="hidden pb-3 pr-4 font-medium md:table-cell">Needs work</th>
                        <th className="hidden pb-3 pr-4 font-medium lg:table-cell">Progress</th>
                        <th className="pb-3 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedReps.map((rep, i) => {
                        const avg = repSkillScore(rep);
                        const dims = [...SKILL_RADAR_DIMENSIONS]
                          .map((d) => ({ d, v: rep.dimensions[d] }))
                          .sort((a, b) => b.v - a.v);
                        const top = dims[0];
                        const low = dims[dims.length - 1];
                        const repCtx = resolveRepContext(rep, enrolledProgressReps);
                        const isFlagged = Boolean(repCtx.userId && flaggedRepIds.has(repCtx.userId));
                        return (
                          <motion.tr
                            key={rep.name}
                            initial={{ opacity: 0, x: -6 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: i * 0.04 }}
                            className="group cursor-pointer border-b border-[color:var(--line2)] transition-colors last:border-0 hover:bg-[color:var(--s2)]"
                            onClick={() => setSelectedRep(rep)}
                          >
                            <td className="py-3 pr-4">
                              <div className="flex items-center gap-2.5">
                                <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[11px] font-bold text-[color:var(--blue)] ring-1 ring-[color:var(--line2)]">
                                  {rep.initials}
                                </div>
                                <span className="font-semibold text-[color:var(--t1)]">{rep.name}</span>
                              </div>
                            </td>
                            <td className="py-3 pr-4">
                              <span className={cn('inline-flex h-6 min-w-[2rem] items-center justify-center rounded-md px-2 text-[12px] font-bold tabular-nums', scoreBadgeClass(avg))}>
                                {avg}
                              </span>
                            </td>
                            <td className="hidden py-3 pr-4 sm:table-cell">
                              {top ? (
                                <span className="flex items-center gap-1 text-[color:var(--t2)]">
                                  <TrendingUp className="size-3 flex-shrink-0 text-green-400" />
                                  <span className="max-w-[110px] truncate">{top.d}</span>
                                  <span className="text-[color:var(--t3)]">({top.v})</span>
                                </span>
                              ) : '—'}
                            </td>
                            <td className="hidden py-3 pr-4 md:table-cell">
                              {low ? (
                                <span className="flex items-center gap-1 text-[color:var(--t2)]">
                                  <TrendingDown className="size-3 flex-shrink-0 text-red-400" />
                                  <span className="max-w-[110px] truncate">{low.d}</span>
                                  <span className="text-[color:var(--t3)]">({low.v})</span>
                                </span>
                              ) : '—'}
                            </td>
                            <td className="hidden py-3 pr-4 lg:table-cell">
                              <div className="flex w-28 items-center gap-2">
                                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[color:var(--s3)]">
                                  <div className="h-full rounded-full" style={{ width: `${avg}%`, background: scoreColor(avg) }} />
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSelectedRep(rep)}
                                  className="inline-flex items-center gap-1.5 rounded-[8px] bg-[color:var(--blue)] px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm transition-[filter,transform] hover:brightness-110 active:scale-[0.98]"
                                >
                                  <MessageSquare className="size-3.5 opacity-90" />
                                  Profile
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openAssignForRep(rep)}
                                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[11px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s4)]"
                                >
                                  <BookOpen className="size-3.5 text-[color:var(--t2)]" />
                                  Assign
                                </button>
                                <button
                                  type="button"
                                  title="Flag for coaching"
                                  onClick={() => void handleFlagRep(rep)}
                                  className={cn(
                                    'inline-flex size-8 items-center justify-center rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] transition-colors hover:border-red-500/35 hover:bg-red-500/10 hover:text-red-400',
                                    isFlagged && 'border-red-500/35 bg-red-500/10 text-red-400',
                                  )}
                                >
                                  <Flag className={cn('size-3.5', isFlagged && 'fill-current')} />
                                </button>
                              </div>
                            </td>
                          </motion.tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}
      </div>

      {/* Rep detail drawer */}
      <RepProfileDrawer
        rep={selectedRep}
        sessions={sessions}
        deltas={deltas}
        trend={trend}
        courseRecs={courseRecs}
        onClose={() => setSelectedRep(null)}
        onAssignCourse={(rep, courseId) => openAssignForRep(rep, courseId)}
        onFlagRep={(rep) => void handleFlagRep(rep)}
        isFlagged={Boolean(selectedRepUserId && flaggedRepIds.has(selectedRepUserId))}
      />

      {assignTarget ? (
        <HatchCourseEnrollModal
          courseId={assignTarget.courseId}
          courseTitle={assignTarget.courseTitle}
          initialProfileIds={assignTarget.rep.user_id ? [assignTarget.rep.user_id] : []}
          assignableReps={assignableReps}
          onClose={() => setAssignTarget(null)}
          onEnrolled={() => {
            showToast(`Assignment updated for ${assignTarget.rep.name}.`, 'success');
            setAssignTarget(null);
            refresh();
          }}
        />
      ) : null}

      <Toast toast={toast} />
    </div>
  );
}