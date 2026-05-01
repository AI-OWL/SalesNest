'use client';

import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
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
import { mapRepDetailsToWorkspaceTeammates } from '@/components/ui/stacked-list';
import { CompanyDNACard } from '@/components/workspace/CompanyDNACard';
import { KPICards } from '@/components/workspace/KPICards';
import { QuickActions } from '@/components/workspace/QuickActions';
import { SkillRadar, type SkillRadarSix } from '@/components/workspace/SkillRadar';
import { WorkspaceRecentActivity } from '@/components/workspace/WorkspaceActivityCoaching';
import { WorkspaceLeaderboard, type LeaderboardRep } from '@/components/workspace/WorkspaceLeaderboard';
import { WorkspacePageHeader } from '@/components/workspace/WorkspacePageHeader';
import { WorkspaceKpiChartsRow } from '@/components/workspace/WorkspaceKpiChartsRow';
import { WorkspaceModuleThroughputSection } from '@/components/workspace/WorkspaceModuleThroughputSection';
import { WorkspaceTeamPanel } from '@/components/workspace/WorkspaceTeamPanel';

function rangeStrFromDays(days: number): '7d' | '30d' | '90d' {
  if (days <= 7) return '7d';
  if (days >= 90) return '90d';
  return '30d';
}

function programRoleEyebrow(role: string | undefined | null): string {
  if (role === 'owner') return 'Owner';
  if (role === 'admin') return 'Admin';
  if (role === 'manager') return 'Manager';
  return 'Rep';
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
  rangeDays: number;
  onRangeDaysChange: (days: number) => void;
  cc: CommandCenterResponse;
  teamAnalytics: TeamAnalyticsLite;
  setupBanner?: ReactNode;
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
  rangeDays,
  onRangeDaysChange,
  cc,
  teamAnalytics,
  setupBanner,
  belowLeaderboard,
  compactToLog = false,
}: WorkspaceDashboardProps) {
  const { role } = useAuthStore();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const rangeKey = rangeStrFromDays(rangeDays);

  const { data: bundle } = useQuery({
    queryKey: ['workspace-api-bundle', rangeKey],
    enabled: !compactToLog,
    queryFn: async () => {
      const get = async <T,>(path: string): Promise<T | null> => {
        const r = await fetch(path, { credentials: 'include' });
        if (!r.ok) return null;
        return (await r.json()) as T;
      };
      const [leaderboard, skillRadar, modules] = await Promise.all([
        get<{ reps: LeaderboardRep[] }>(`/api/workspace/leaderboard?range=${rangeKey}`),
        get<{ team_avg: SkillRadarSix; top_performer: SkillRadarSix }>(`/api/workspace/skill-radar?range=${rangeKey}`),
        get<TrainingModule[]>(`/api/modules`),
      ]);
      return { leaderboard, skillRadar, modules };
    },
  });

  const workspaceTeammates = useMemo(
    () => (cc.rep_details.length > 0 ? mapRepDetailsToWorkspaceTeammates(cc.rep_details) : undefined),
    [cc.rep_details],
  );

  const skillSix = useMemo(() => {
    const api = bundle?.skillRadar;
    if (
      api &&
      api.team_avg &&
      api.top_performer &&
      Object.values(api.team_avg).some((v) => v > 0)
    ) {
      return { team: api.team_avg, top: api.top_performer };
    }
    const reps = cc.skill_radar_reps;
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
  }, [bundle?.skillRadar, cc.skill_radar_reps]);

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
    const api = bundle?.leaderboard?.reps;
    if (api && api.length > 0) return api;
    const sorted = [...cc.rep_details]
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
  }, [bundle?.leaderboard?.reps, cc.rep_details]);

  return (
    <div className="page-enter flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
      <div className="flex min-h-0 flex-1 flex-col gap-[14px] overflow-y-auto px-7 pb-7 pt-0 [font-family:var(--font-inter),system-ui,sans-serif]">
        <WorkspacePageHeader
          roleLabel={programRoleEyebrow(role)}
          greeting={greeting}
          displayFirstName={displayFirstName}
          company={dashboard.organization_name}
          industryLine={industryLine}
          rangeDays={rangeDays}
          onRangeDaysChange={onRangeDaysChange}
        />
        <div className="shrink-0">
          <KPICards range={rangeKey} />
        </div>

        <div className="min-w-0 shrink-0">
          <WorkspaceCourseDesignCards dashboard={dashboard} cc={cc} draftStats={draftStats} />
        </div>

        <WorkspaceKpiChartsRow
          dashboard={dashboard}
          cc={cc}
          rangeDays={rangeDays}
          onRangeDaysChange={onRangeDaysChange}
        />

        {setupBanner ? <div className="min-w-0">{setupBanner}</div> : null}

        <WorkspaceModuleThroughputSection dashboard={dashboard} cc={cc} teamAnalytics={teamAnalytics} />

        <section aria-label="Company DNA and team activity" className="min-w-0 pt-5 sm:pt-8">
          <div className="mb-3 flex flex-col gap-2">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">Workspace readiness</p>
              <h2 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-base">
                Company context and active team
              </h2>
            </div>
            <p className="max-w-[min(100%,64ch)] text-[12px] leading-relaxed text-[color:var(--t2)]">
              Keep the company profile complete and see who is currently active in the workspace.
            </p>
          </div>

          <div className="grid min-w-0 grid-cols-1 items-stretch gap-3 lg:grid-cols-2 lg:gap-4 xl:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <CompanyDNACard variant="column" />
            </div>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <WorkspaceTeamPanel members={workspaceTeammates} />
            </div>
          </div>
        </section>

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

        {belowLeaderboard ? <div className="min-w-0 pb-2">{belowLeaderboard}</div> : null}
      </div>
    </div>
  );
}
