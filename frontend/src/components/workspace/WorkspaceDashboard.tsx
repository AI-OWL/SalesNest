'use client';

import { useMemo, type ReactNode } from 'react';
import Link from 'next/link';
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
import { CompanyDNACard } from '@/components/workspace/CompanyDNACard';
import { KPICards } from '@/components/workspace/KPICards';
import { QuickActions } from '@/components/workspace/QuickActions';
import { SkillRadar, type SkillRadarSix } from '@/components/workspace/SkillRadar';
import { WorkspaceRecentActivity } from '@/components/workspace/WorkspaceActivityCoaching';
import { WorkspaceLeaderboard, type LeaderboardRep } from '@/components/workspace/WorkspaceLeaderboard';
import { WorkspacePageHeader } from '@/components/workspace/WorkspacePageHeader';
import { WorkspaceModuleThroughputSection } from '@/components/workspace/WorkspaceModuleThroughputSection';
import { WorkspaceAttentionPanel } from '@/components/workspace/WorkspaceAttentionPanel';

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
      const modules = await get<TrainingModule[]>(`/api/modules`);
      return { modules };
    },
  });

  const skillSix = useMemo(() => {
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
  }, [cc.rep_details]);

  const showDataSetupPrompt =
    (teamAnalytics?.heatmap?.length ?? 0) === 0 &&
    dashboard.team_stats.total_enrolled === 0;

  return (
    <div className="page-enter flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
      <div className="flex min-h-full min-w-0 flex-1 flex-col gap-[14px] overflow-y-auto px-7 pb-7 pt-0 [font-family:var(--font-inter),system-ui,sans-serif]">
        <WorkspacePageHeader
          roleLabel={programRoleEyebrow(role)}
          greeting={greeting}
          displayFirstName={displayFirstName}
          company={dashboard.organization_name}
          industryLine={industryLine}
          rangeDays={rangeDays}
          onRangeDaysChange={onRangeDaysChange}
        />

        {showDataSetupPrompt ? (
          <div className="rounded-[12px] border border-[color:var(--ab)] bg-[color:var(--at)] px-4 py-3">
            <p className="text-[13px] font-semibold text-[color:var(--t1)]">No live workspace data yet</p>
            <p className="mt-1 text-[12px] font-medium text-[color:var(--t1)]/90">
              Invite your team and assign at least one module to start showing realtime trends, leaderboard movement, and coaching insights.
            </p>
            <div className="mt-3 flex gap-2">
              <Link
                href="/hatch/admin/invite"
                className="inline-flex items-center rounded-[8px] bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white hover:opacity-90"
              >
                Invite reps
              </Link>
              <Link
                href="/library"
                className="inline-flex items-center rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[12px] font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
              >
                Assign modules
              </Link>
            </div>
          </div>
        ) : null}

        <div className="shrink-0 pb-3">
          <KPICards range={rangeKey} dashboard={dashboard} cc={cc} teamAnalytics={teamAnalytics} />
        </div>

        <section aria-label="Company DNA and manager priorities" className="min-w-0 pb-3">
          <div className="mb-3 mt-2 flex flex-col gap-2">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">Workspace readiness</p>
              <h2 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-base">
                Company context and what to prioritize next
              </h2>
            </div>
            <p className="max-w-[min(100%,64ch)] text-[12px] leading-relaxed text-[color:var(--t2)]">
            Prioritize DNA integrity, then target high-impact bottlenecks.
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
                className="min-h-0 flex-1"
              />
            </div>
          </div>
        </section>

        <div className="min-w-0 shrink-0">
          <WorkspaceCourseDesignCards dashboard={dashboard} cc={cc} draftStats={draftStats} />
        </div>

        {setupBanner ? <div className="min-w-0">{setupBanner}</div> : null}

        <WorkspaceModuleThroughputSection dashboard={dashboard} cc={cc} teamAnalytics={teamAnalytics} />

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
