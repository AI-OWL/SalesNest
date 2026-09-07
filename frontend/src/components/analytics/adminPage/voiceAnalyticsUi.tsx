'use client';

import { AlertTriangle, Mic, Percent, Radio, Star } from 'lucide-react';
import {
  ADMIN_DENSE_STACK,
  AdminMetricRow,
  AdminSectionTabList,
  ADMIN_EMPTY,
  type AdminMetric,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  formatDuration,
  type VoiceSummary,
} from '@/lib/analytics/voiceAnalyticsDerived';
import { analyticsRangeMetricsCaption, type AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';

export type VoiceView = 'overview' | 'coaching';

export function buildVoiceMetrics(summary: VoiceSummary): AdminMetric[] {
  const unscored = Math.max(0, summary.practiceSessions - summary.scoredSessions);
  return [
    {
      title: 'Sessions',
      value: summary.practiceSessions.toLocaleString(),
      caption:
        summary.completionPct == null
          ? `${formatDuration(summary.avgDurationSeconds)} avg`
          : `${summary.completionPct}% completed · ${formatDuration(summary.avgDurationSeconds)}`,
      icon: Radio,
      iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
    },
    {
      title: 'Avg score',
      value: summary.avgScore == null ? ADMIN_EMPTY : String(summary.avgScore),
      caption:
        summary.scoredSessions > 0
          ? `${summary.scoredSessions} scored · ${unscored} unscored`
          : 'No scored sessions yet',
      icon: Star,
      iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
    },
    {
      title: 'Drop rate',
      value:
        summary.droppedRatePct == null && summary.abandonedSessions === 0
          ? ADMIN_EMPTY
          : `${summary.droppedRatePct ?? 0}%`,
      caption:
        summary.droppedSessions + summary.abandonedSessions > 0
          ? `${summary.droppedSessions + summary.abandonedSessions} drop/abandon`
          : 'No drops in range',
      icon: Percent,
      iconShell:
        (summary.droppedRatePct ?? 0) >= 25
          ? WORKSPACE_KPI_ICON_SHELL.orange
          : WORKSPACE_KPI_ICON_SHELL.violet,
    },
    {
      title: 'Needs coaching',
      value: String(summary.needsCoachingReps),
      caption:
        summary.weakestSkill != null
          ? `Weakest: ${summary.weakestSkill}${
              summary.weakestSkillScore != null ? ` · ${summary.weakestSkillScore}` : ''
            }`
          : 'Reps averaging below 60',
      captionWrap: true,
      icon: AlertTriangle,
      iconShell:
        summary.needsCoachingReps > 0
          ? WORKSPACE_KPI_ICON_SHELL.orange
          : WORKSPACE_KPI_ICON_SHELL.emerald,
    },
  ];
}

export function VoiceAnalyticsHeader({
  summary,
  dateRange,
  view,
  onViewChange,
  coachingCount,
}: {
  summary: VoiceSummary;
  dateRange: AnalyticsDateRange;
  view: VoiceView;
  onViewChange: (v: VoiceView) => void;
  coachingCount: number;
}) {
  const period = analyticsRangeMetricsCaption(dateRange);
  const tabs = [
    { id: 'overview' as const, label: 'Overview' },
    { id: 'coaching' as const, label: 'Coaching', count: coachingCount },
  ];

  const microBits = [
    `${summary.voiceSessions.toLocaleString()} voice`,
    `${summary.textSessions.toLocaleString()} text`,
    summary.activeReps > 0 ? `${summary.activeReps} active` : null,
    summary.droppedSessions > 0
      ? `${summary.droppedSessions} dropped${
          summary.droppedRatePct != null ? ` (${summary.droppedRatePct}%)` : ''
        }`
      : null,
  ].filter(Boolean);

  return (
    <div className={ADMIN_DENSE_STACK}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            Training Hub · <span className="font-medium text-[color:var(--t2)]">{period}</span>
          </p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[color:var(--t2)]">
            <Mic className="size-3.5 shrink-0" aria-hidden />
            {microBits.map((bit, i) => (
              <span key={`${bit}-${i}`} className="inline-flex items-center gap-2">
                {i > 0 ? <span aria-hidden>·</span> : null}
                {bit}
              </span>
            ))}
          </p>
        </div>
        <AdminSectionTabList
          label="Voice analytics view"
          tabs={tabs}
          activeId={view}
          onChange={(id) => onViewChange(id as VoiceView)}
        />
      </div>
      {view === 'overview' ? <AdminMetricRow metrics={buildVoiceMetrics(summary)} /> : null}
    </div>
  );
}
