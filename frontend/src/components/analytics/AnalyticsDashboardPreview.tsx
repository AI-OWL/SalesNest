'use client';

import dynamic from 'next/dynamic';
import { BarChart2, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { TeamInsightBanner } from '@/app/(shell)/(workspace)/analytics/skills/teamSkillsAnalyticsPanels';
import { TeamSkillRadar } from '@/features/hatch-admin/components/TeamSkillRadar';
import {
  MOCK_TEAM_SKILL_FOCUS,
  MOCK_TEAM_SKILL_REPS,
} from '@/app/(shell)/(workspace)/analytics/skills/teamSkillsAnalyticsMock';
import {
  SKILL_RADAR_DIMENSIONS,
  type SkillRadarRepSeries,
} from '@/features/hatch-admin/types/commandCenterTypes';
import { DEFAULT_ANALYTICS_DATE_RANGE } from '@/lib/analytics/analyticsDateRange';
import {
  ANALYTICS_PREVIEW_COMPLETION,
  ANALYTICS_PREVIEW_HEATMAP,
  ANALYTICS_PREVIEW_REPS,
} from '@/lib/analytics/analyticsPreviewMock';
import { cn } from '@/lib/utils';

const MemberAnalyticsDashboard = dynamic(
  () =>
    import('@/components/analytics/MemberAnalyticsDashboard').then(
      (mod) => mod.MemberAnalyticsDashboard,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-[176px] animate-pulse rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]"
          />
        ))}
      </div>
    ),
  },
);

type AnalyticsDashboardPreviewProps = {
  variant?: 'overview' | 'skills';
  className?: string;
  fillHeight?: boolean;
  hideBadge?: boolean;
  panelLimit?: number;
  compactTall?: boolean;
};

function repSkillAvg(rep: SkillRadarRepSeries): number {
  return Math.round(
    SKILL_RADAR_DIMENSIONS.reduce((s, d) => s + rep.dimensions[d], 0) /
      SKILL_RADAR_DIMENSIONS.length,
  );
}

function scoreBadgeClass(v: number): string {
  if (v >= 70) return 'bg-[color:color-mix(in_oklab,var(--blue)_15%,transparent)] text-[color:var(--blue)]';
  if (v >= 40) return 'bg-amber-500/10 text-amber-400';
  return 'bg-red-500/10 text-red-400';
}

function OverviewPreview({
  panelLimit,
  compactTall,
}: {
  panelLimit?: number;
  compactTall?: boolean;
}) {
  return (
    <MemberAnalyticsDashboard
      compact
      compactTall={compactTall}
      panelLimit={panelLimit ?? 4}
      memberId={null}
      memberRep={null}
      memberDetail={null}
      memberSessions={[]}
      reps={ANALYTICS_PREVIEW_REPS}
      heatmap={ANALYTICS_PREVIEW_HEATMAP}
      completion={ANALYTICS_PREVIEW_COMPLETION}
      rangeDays={30}
    />
  );
}

function SkillsPreview() {
  const reps = MOCK_TEAM_SKILL_REPS.slice(0, 4);

  return (
    <div className="flex w-full flex-col gap-4">
      <TeamInsightBanner focus={MOCK_TEAM_SKILL_FOCUS} dateRange={DEFAULT_ANALYTICS_DATE_RANGE} />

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
          skill_radar_reps={reps}
          team_focus_area={MOCK_TEAM_SKILL_FOCUS}
          analyticsVariant
          flushSurface
        />
      </div>

      <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 pb-5 pt-5 shadow-[0_1px_2px_rgba(16,24,40,0.05)] dark:bg-[color:var(--s3)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.22)]">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-xl bg-violet-500/10 text-violet-300 ring-1 ring-inset ring-violet-500/25">
            <Users className="size-[18px]" strokeWidth={2} />
          </span>
          <div>
            <h2 className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              Rep skill profiles
            </h2>
            <p className="text-sn-xs text-[color:var(--t2)]">Individual strengths and coaching gaps</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="sn-table-05 min-w-full text-left text-sn-xs">
            <thead>
              <tr className="text-sn-xs font-medium text-[color:var(--t2)]">
                <th className="pb-3 pr-4 font-medium">Rep</th>
                <th className="pb-3 pr-4 font-medium">Score</th>
                <th className="hidden pb-3 pr-4 font-medium sm:table-cell">Strongest</th>
                <th className="hidden pb-3 pr-4 font-medium md:table-cell">Needs work</th>
              </tr>
            </thead>
            <tbody>
              {reps.map((rep) => {
                const avg = repSkillAvg(rep);
                const dims = [...SKILL_RADAR_DIMENSIONS]
                  .map((d) => ({ d, v: rep.dimensions[d] }))
                  .sort((a, b) => b.v - a.v);
                const top = dims[0];
                const low = dims[dims.length - 1];
                return (
                  <tr
                    key={rep.name}
                    className="border-b border-[color:var(--line2)] last:border-0"
                  >
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-sn-xs font-bold text-[color:var(--blue)] ring-1 ring-[color:var(--line2)]">
                          {rep.initials}
                        </div>
                        <span className="font-semibold text-[color:var(--t1)]">{rep.name}</span>
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={cn(
                          'inline-flex h-6 min-w-[2rem] items-center justify-center rounded-md px-2 text-sn-xs font-bold tabular-nums',
                          scoreBadgeClass(avg),
                        )}
                      >
                        {avg}
                      </span>
                    </td>
                    <td className="hidden py-3 pr-4 sm:table-cell">
                      {top ? (
                        <span className="flex items-center gap-1 text-[color:var(--t2)]">
                          <TrendingUp className="size-3 shrink-0 text-green-400" />
                          <span className="max-w-[110px] truncate">{top.d}</span>
                        </span>
                      ) : (
                        '0'
                      )}
                    </td>
                    <td className="hidden py-3 pr-4 md:table-cell">
                      {low ? (
                        <span className="flex items-center gap-1 text-[color:var(--t2)]">
                          <TrendingDown className="size-3 shrink-0 text-red-400" />
                          <span className="max-w-[110px] truncate">{low.d}</span>
                        </span>
                      ) : (
                        '0'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AnalyticsDashboardPreview({
  variant = 'overview',
  className,
  fillHeight = false,
  hideBadge = false,
  panelLimit,
  compactTall = true,
}: AnalyticsDashboardPreviewProps) {
  return (
    <div
      className={cn(
        'pointer-events-none relative flex min-h-0 select-none flex-col overflow-hidden',
        fillHeight && 'h-full flex-1',
        className,
      )}
      aria-hidden
    >
      {!hideBadge ? (
        <span
          className="pointer-events-none absolute right-0 top-0 z-[1] rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-medium uppercase tracking-wide text-[color:var(--t3)]"
          aria-hidden
        >
          Sample
        </span>
      ) : null}
      {variant === 'skills' ? (
        <SkillsPreview />
      ) : (
        <OverviewPreview panelLimit={panelLimit} compactTall={compactTall} />
      )}
    </div>
  );
}
