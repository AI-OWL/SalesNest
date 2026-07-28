'use client';

import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
import {
  SKILL_RADAR_DIMENSIONS,
  type CommandCenterResponse,
  type RepDetail,
  type TeamAnalyticsLite,
  type SkillRadarDimension,
} from '@/features/hatch-admin/types/commandCenterTypes';
import { useAuthStore } from '@/store/authStore';
import { WorkspaceCourseDesignCards } from '@/components/ui/course-design-cards';
import type { DraftModuleStats } from '@/components/ui/program-cohort-cards';
import type { TrainingModule } from '@/types/module';
import { CompanyDNACard } from '@/components/workspace/CompanyDNACard';
import { KPICards } from '@/components/workspace/KPICards';
import { QuickActions } from '@/components/workspace/QuickActions';
import { SkillRadar, type SkillRadarSix } from '@/components/workspace/SkillRadar';
import { WorkspaceRecentActivity } from '@/components/workspace/WorkspaceActivityCoaching';
import { WorkspaceLeaderboard, type LeaderboardRep } from '@/components/workspace/WorkspaceLeaderboard';
import { WorkspacePageHeader } from '@/components/workspace/WorkspacePageHeader';
import { WorkspaceOnboardingEmptyActions } from '@/components/workspace/WorkspaceOnboardingEmptyActions';
import { workspaceCopy } from '@/lib/branding/workspaceCopy';
import { workspaceEmptyStateCopy } from '@/lib/workspace/workspaceOnboardingCta';
import { buildOrgNewHireCourseTitle } from '@/lib/orgNewHireCourseTitle';
import {
  companyDnaQueryKeys,
  companyDnaStaleMs,
  loadCompanyDnaWire,
} from '@/lib/companyDnaQuery';
import { resolveWorkspaceDnaDisplayPct } from '@/lib/companyDna/dnaGuidance';
import { useWorkspaceOnboardingPhase } from '@/hooks/useWorkspaceOnboardingPhase';
import { WorkspaceModuleThroughputSection } from '@/components/workspace/WorkspaceModuleThroughputSection';
import { WorkspaceAttentionPanel } from '@/components/workspace/WorkspaceAttentionPanel';
import { WorkspaceCoachingAlertsPanel } from '@/components/workspace/WorkspaceCoachingAlertsPanel';

import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { analyticsRangeLegacyKey } from '@/lib/analytics/analyticsDateRange';

function programRoleEyebrow(role: string | undefined | null): string {
  if (role === 'admin') return 'Admin';
  if (role === 'salesrep') return 'Rep';
  return 'Workspace';
}

function repAvg(rep: RepDetail): number {
  return Math.round(
    SKILL_RADAR_DIMENSIONS.reduce((s, d) => s + rep.dimensions[d], 0) / SKILL_RADAR_DIMENSIONS.length,
  );
}

function mapEightToSix(d: Record<SkillRadarDimension, number>): SkillRadarSix {
  return {
    pitch: Math.round((d.Clarity + d.Confidence) / 2),
    discovery: Math.round((d['Active Listening'] + d.Empathy) / 2),
    objections: Math.round(d['Objection Handling']),
    closing: Math.round(d.Closing),
    followup: Math.round((d.Pacing + d['Active Listening']) / 2),
    tone: Math.round((d.Rapport + d.Empathy) / 2),
  };
}

function avgEightDims(reps: { dimensions: Record<SkillRadarDimension, number> }[]): Record<SkillRadarDimension, number> {
  const out = {} as Record<SkillRadarDimension, number>;
  for (const dim of SKILL_RADAR_DIMENSIONS) {
    if (!reps.length) {
      out[dim] = 0;
    } else {
      out[dim] = Math.round(reps.reduce((s, r) => s + r.dimensions[dim], 0) / reps.length);
    }
  }
  return out;
}

export type WorkspaceDashboardProps = {
  dashboard: EnhancedDashboardData;
  displayFirstName: string;
  industryLine?: string | null;
  dateRange: AnalyticsDateRange;
  onDateRangeChange: (range: AnalyticsDateRange) => void;
  rangeDays: number;
  cc: CommandCenterResponse;
  teamAnalytics: TeamAnalyticsLite;
  /** When true, shows the header date-range control (computed by the parent from team analytics). */
  showDateRange?: boolean;
  enrolledProgressReps?: readonly HatchRepProgressRow[];
  belowLeaderboard?: ReactNode;
  /**
   * When true, hides quick actions, skill radar + activity, and leaderboard so content
   * below the DNA + Pulse row goes straight to `belowLeaderboard` (e.g. program activity log).
   */
  compactToLog?: boolean;
};

export function WorkspaceDashboard({
  dashboard,
  displayFirstName,
  industryLine,
  dateRange,
  onDateRangeChange,
  rangeDays,
  cc,
  teamAnalytics,
  showDateRange = false,
  enrolledProgressReps,
  belowLeaderboard,
  compactToLog = false,
}: WorkspaceDashboardProps) {
  const { role, profile } = useAuthStore();
  const { data: companyDna } = useQuery({
    queryKey: companyDnaQueryKeys.workspace,
    queryFn: loadCompanyDnaWire,
    staleTime: companyDnaStaleMs,
  });
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const rangeKey = analyticsRangeLegacyKey(dateRange);

  const { data: bundle } = useQuery({
    queryKey: ['workspace-api-bundle', rangeKey],
    enabled: !compactToLog,
    queryFn: async () => {
      const get = async <T,>(path: string): Promise<T | null> => {
        const r = await fetch(path, { credentials: 'include' });
        if (!r.ok) return null;
        return (await r.json()) as T;
      };
      const modules = await get<TrainingModule[]>(`/api/modules`);
      return { modules };
    },
  });

  const skillSix = useMemo(() => {
    const reps = cc.skill_radar_reps ?? [];
    if (!reps.length) {
      const z: SkillRadarSix = { pitch: 0, discovery: 0, objections: 0, closing: 0, followup: 0, tone: 0 };
      return { team: z, top: z };
    }
    const team8 = avgEightDims(reps);
    const top8 = reps.reduce(
      (best, cur) => {
        const score = SKILL_RADAR_DIMENSIONS.reduce((s, d) => s + cur.dimensions[d], 0);
        const bestScore = SKILL_RADAR_DIMENSIONS.reduce((s, d) => s + best.dimensions[d], 0);
        return score > bestScore ? cur : best;
      },
      reps[0]!,
    ).dimensions;
    return { team: mapEightToSix(team8), top: mapEightToSix(top8) };
  }, [cc.skill_radar_reps]);

  const draftStats = useMemo((): DraftModuleStats => {
    const list = bundle?.modules;
    if (!list?.length) return { count: 0, avgCompletionPct: 0, inReviewCount: 0 };
    const inReviewCount = list.filter((m) => m.status === 'in_review').length;
    const drafts = list.filter((m) => m.status === 'draft' || m.status === 'in_review');
    const count = drafts.length;
    if (!count) return { count: 0, avgCompletionPct: 0, inReviewCount };
    let sum = 0;
    let n = 0;
    for (const m of drafts) {
      const reps = m.assigned_reps;
      if (!reps.length) continue;
      sum += reps.reduce((a, r) => a + r.completion_pct, 0) / reps.length;
      n += 1;
    }
    return { count, avgCompletionPct: n ? Math.round(sum / n) : 0, inReviewCount };
  }, [bundle?.modules]);

  const leaderboardRows = useMemo((): LeaderboardRep[] => {
    const sorted = [...(cc.rep_details ?? [])]
      .map((r) => ({ r, score: repAvg(r) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
    return sorted.map(({ r, score }, i) => ({
      id: (r.user_id ?? r.name).trim(),
      name: r.name,
      initials: r.initials,
      role: r.role,
      score,
      xp: Math.max(0, r.sessionsCount * 12),
      completion_pct: score,
      week_delta: null,
      rank: i + 1,
    }));
  }, [cc.rep_details]);

  const showDataSetupPrompt =
    (teamAnalytics?.heatmap?.length ?? 0) === 0 &&
    (dashboard.team_stats?.total_enrolled ?? 0) === 0;

  const { phase: onboardingPhase, repProgressActionPhase, pendingInviteCount } = useWorkspaceOnboardingPhase({
    totalEnrolled: dashboard.team_stats?.total_enrolled,
    moduleCount: dashboard.course_summary?.module_count,
    hasRepAnalyticsData:
      (teamAnalytics?.heatmap?.length ?? 0) > 0 || (cc.rep_details?.length ?? 0) > 0,
  });
  const setupCopy = workspaceEmptyStateCopy(onboardingPhase, { pendingInviteCount });

  const workspaceContextLine = useMemo(() => {
    const parts: string[] = [];
    const dnaPct = resolveWorkspaceDnaDisplayPct(companyDna, profile);
    if (dnaPct > 0) parts.push(`Company DNA ${dnaPct}%`);
    const courseTitle =
      dashboard.course_summary?.title?.trim() ||
      dashboard.new_hire_course_title?.trim() ||
      buildOrgNewHireCourseTitle(dashboard.organization_name || 'client');
    if (courseTitle) parts.push(courseTitle);
    const modules = dashboard.course_summary?.module_count ?? 0;
    const target = dashboard.new_hire_module_target ?? 13;
    if (modules > 0 || courseTitle) {
      parts.push(`${modules > 0 ? modules : target}/${target} training modules`);
    }
    return parts.length ? parts.join(' · ') : null;
  }, [dashboard, companyDna, profile]);

  return (
    <div className="page-enter flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
      <div className="flex min-h-full min-w-0 flex-1 flex-col gap-[14px] overflow-y-auto px-7 pb-12 pt-0 [font-family:var(--font-inter),system-ui,sans-serif]">
        <WorkspacePageHeader
          roleLabel={programRoleEyebrow(role)}
          greeting={greeting}
          displayFirstName={displayFirstName}
          company={dashboard.organization_name}
          industryLine={industryLine}
          contextLine={workspaceContextLine}
          dateRange={dateRange}
          onDateRangeChange={onDateRangeChange}
          showDateRange={showDateRange}
        />

        {showDataSetupPrompt ? (
          <section
            aria-label="Get started"
            className="rounded-2xl border border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] px-6 py-6 sm:px-8 sm:py-7"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
              Get started
            </p>
            <h2 className="mt-2 text-[clamp(1.35rem,2.8vw,1.65rem)] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
              {setupCopy.title || workspaceCopy.firstRun.title}
            </h2>
            <p className="mt-2 max-w-[52ch] text-[14px] leading-relaxed text-[color:var(--t2)]">
              {setupCopy.description || workspaceCopy.firstRun.sub}
            </p>
            <div className="mt-5">
              <WorkspaceOnboardingEmptyActions
                phase={onboardingPhase}
                createCourseHref="/library/create?cohort=new_hire&from=workspace"
                assignHref="/library?tab=courses"
                className="[&_a]:inline-flex [&_a]:items-center [&_a]:justify-center [&_a]:gap-2 [&_a]:rounded-xl [&_a]:px-5 [&_a]:py-3 [&_a]:text-[14px]"
              />
            </div>
          </section>
        ) : null}

        <div className="shrink-0 pb-3">
          <KPICards dateRange={dateRange} dashboard={dashboard} cc={cc} teamAnalytics={teamAnalytics} />
        </div>

        <section aria-label="Company DNA and what to do next" className="min-w-0 pb-3">
          <div className="mb-3 mt-2 flex flex-col gap-2">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
                {workspaceCopy.whatToDoNext.eyebrow}
              </p>
              <h2 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-base">
                {workspaceCopy.whatToDoNext.title}
              </h2>
            </div>
            <p className="max-w-[min(100%,64ch)] text-[12px] leading-relaxed text-[color:var(--t2)]">
              {workspaceCopy.whatToDoNext.sub}
            </p>
          </div>

          <div className="grid min-w-0 grid-cols-1 items-stretch gap-3 lg:grid-cols-2 lg:gap-4 xl:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
            <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
              <CompanyDNACard variant="column" />
            </div>
            <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
              <WorkspaceAttentionPanel
                cc={cc}
                dashboard={dashboard}
                teamAnalytics={teamAnalytics}
                onboardingPhase={onboardingPhase}
                enrolledProgressReps={enrolledProgressReps}
                className="min-h-0 flex-1"
              />
            </div>
          </div>
        </section>

        {role === 'admin' ? (
          <WorkspaceCoachingAlertsPanel className="shrink-0" />
        ) : null}

        <div className="min-w-0 shrink-0">
          <WorkspaceCourseDesignCards
            dashboard={dashboard}
            cc={cc}
            draftStats={draftStats}
            emptyActionPhase={repProgressActionPhase}
          />
        </div>

        <WorkspaceModuleThroughputSection
          dashboard={dashboard}
          cc={cc}
          teamAnalytics={teamAnalytics}
          rangeDays={rangeDays}
          emptyActionPhase={repProgressActionPhase}
        />

        {!compactToLog ? (
          <>
            <QuickActions />

            <div className="grid min-h-0 grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
              <SkillRadar team_avg={skillSix.team} top_performer={skillSix.top} />
              <WorkspaceRecentActivity activity={[]} fillHeight />
            </div>

            <WorkspaceLeaderboard reps={leaderboardRows} />
          </>
        ) : null}

        {belowLeaderboard ? <div className="mt-auto min-w-0 pb-2 pt-2">{belowLeaderboard}</div> : null}
      </div>
    </div>
  );
}
