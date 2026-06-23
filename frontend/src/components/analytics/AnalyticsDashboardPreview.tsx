'use client';

import { BarChart2, Target, TrendingUp, Users } from 'lucide-react';
import { MemberAnalyticsDashboard } from '@/components/analytics/MemberAnalyticsDashboard';
import { TeamSkillRadar } from '@/features/hatch-admin/components/TeamSkillRadar';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import {
  MOCK_TEAM_SKILL_FOCUS,
  MOCK_TEAM_SKILL_REPS,
} from '@/app/(workspace)/analytics/skills/teamSkillsAnalyticsMock';
import {
  ANALYTICS_PREVIEW_COMPLETION,
  ANALYTICS_PREVIEW_HEATMAP,
  ANALYTICS_PREVIEW_REPS,
} from '@/lib/analytics/analyticsPreviewMock';
import { cn } from '@/lib/utils';

type AnalyticsDashboardPreviewProps = {
  variant?: 'overview' | 'skills';
  className?: string;
  fillHeight?: boolean;
};

const PREVIEW_SKILL_KPIS = [
  {
    title: 'Team avg skill',
    valueDisplay: '74',
    comparisonLead: 'last 30 days',
    priorDisplay: 'Across 8 voice dimensions',
    headerIcon: BarChart2,
    headerIconShellClassName: 'bg-sky-500/10 text-sky-400 ring-sky-500/25',
  },
  {
    title: 'Reps tracked',
    valueDisplay: '6',
    comparisonLead: 'in program',
    priorDisplay: '4 active now',
    headerIcon: Users,
    headerIconShellClassName: 'bg-violet-500/10 text-violet-300 ring-violet-500/25',
  },
  {
    title: 'Strongest dimension',
    valueDisplay: '86',
    comparisonLead: 'team high',
    priorDisplay: 'Rapport',
    headerIcon: TrendingUp,
    headerIconShellClassName: 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/25',
  },
  {
    title: 'Coaching focus',
    valueDisplay: '54',
    comparisonLead: 'weakest area',
    priorDisplay: 'Objection Handling',
    headerIcon: Target,
    headerIconShellClassName: 'bg-orange-500/10 text-orange-300 ring-orange-400/30',
  },
] as const;

function OverviewPreview({ fillHeight }: { fillHeight?: boolean }) {
  return (
    <div
      className={cn(
        'flex w-full items-center justify-center',
        fillHeight ? 'min-h-0 flex-1 py-1' : 'py-2',
      )}
    >
      <MemberAnalyticsDashboard
        compact
        memberId={null}
        memberRep={null}
        memberDetail={null}
        memberSessions={[]}
        reps={ANALYTICS_PREVIEW_REPS}
        heatmap={ANALYTICS_PREVIEW_HEATMAP}
        completion={ANALYTICS_PREVIEW_COMPLETION}
        rangeDays={30}
      />
    </div>
  );
}

function SkillsPreview({ fillHeight }: { fillHeight?: boolean }) {
  const reps = MOCK_TEAM_SKILL_REPS.slice(0, 4);

  return (
    <div className={cn('flex w-full flex-col gap-3', fillHeight && 'min-h-0 flex-1')}>
      <div className="grid shrink-0 grid-cols-2 gap-2 lg:grid-cols-4">
        {PREVIEW_SKILL_KPIS.map((card) => (
          <WorkspaceKpiStatisticCard
            key={card.title}
            title={card.title}
            valueDisplay={card.valueDisplay}
            deltaDisplay="—"
            tone="neutral"
            comparisonLead={card.comparisonLead}
            priorDisplay={card.priorDisplay}
            headerIcon={card.headerIcon}
            headerIconShellClassName={card.headerIconShellClassName}
            className="min-h-0 shadow-none motion-safe:animate-none motion-safe:hover:translate-y-0 [&>div]:min-h-[108px] [&>div]:gap-2 [&>div]:p-3 [&_span]:text-[clamp(1.15rem,2.2vw,1.35rem)] [&_h3]:text-[11px]"
          />
        ))}
      </div>

      <div
        className={cn(
          'flex min-h-0 flex-col overflow-hidden rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 pb-2 pt-3',
          fillHeight && 'flex-1',
        )}
      >
        <div className="mb-2 shrink-0">
          <p className="text-[12px] font-semibold text-[color:var(--t1)]">Skill radar</p>
          <p className="text-[10px] text-[color:var(--t2)]">Eight voice dimensions</p>
        </div>
        <div className={cn('relative min-h-[160px] flex-1 overflow-hidden', !fillHeight && 'h-[180px]')}>
          <div className="absolute left-0 top-0 h-full w-[145%] origin-top-left scale-[0.68]">
            <TeamSkillRadar
              skill_radar_reps={reps}
              team_focus_area={MOCK_TEAM_SKILL_FOCUS}
              analyticsVariant
              flushSurface
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function AnalyticsDashboardPreview({
  variant = 'overview',
  className,
  fillHeight = false,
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
      <span
        className="pointer-events-none absolute right-0 top-0 z-[1] rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[color:var(--t3)]"
        aria-hidden
      >
        Sample
      </span>
      {variant === 'skills' ? (
        <SkillsPreview fillHeight={fillHeight} />
      ) : (
        <OverviewPreview fillHeight={fillHeight} />
      )}
    </div>
  );
}
