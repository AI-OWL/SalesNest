'use client';

import type { ReactNode } from 'react';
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

export type VoiceView = 'team' | 'mine' | 'coaching';

export function buildVoiceMetrics(summary: VoiceSummary): AdminMetric[] {
  const unscored = Math.max(0, summary.practiceSessions - summary.scoredSessions);
  const weak =
    summary.weakestSkill != null
      ? `${summary.weakestSkill}${summary.weakestSkillScore != null ? ` ${summary.weakestSkillScore}` : ''}`
      : 'None yet';
  const finish = summary.completionPct;
  return [
    {
      title: 'Sessions',
      value: summary.practiceSessions.toLocaleString(),
      caption:
        finish == null
          ? `${formatDuration(summary.avgDurationSeconds)} avg`
          : `${finish}% completed · ${formatDuration(summary.avgDurationSeconds)}`,
      icon: Radio,
      iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
      report: {
        why: 'Every practice conversation in this period.',
        parts: [
          { label: 'Voice', value: summary.voiceSessions.toLocaleString() },
          { label: 'Text', value: summary.textSessions.toLocaleString() },
          { label: 'Finished', value: finish == null ? 'Not yet' : `${finish}%` },
          { label: 'Average length', value: formatDuration(summary.avgDurationSeconds) },
        ],
        ramp:
          finish != null && finish < 70
            ? 'Ask reps to finish the conversations they start.'
            : 'Finish rate is healthy. Keep this pace.',
      },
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
      report: {
        why: 'Average of scored conversations. Unscored ones are left out.',
        parts: [
          { label: 'Scored', value: summary.scoredSessions.toLocaleString() },
          { label: 'Not scored', value: unscored.toLocaleString() },
          { label: 'Weakest skill', value: weak },
        ],
        ramp: summary.weakestSkill
          ? `Practice ${summary.weakestSkill} before the next conversation.`
          : 'Run one scored practice so this number can move.',
      },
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
      report: {
        why: 'Share of conversations that stopped before a score.',
        parts: [
          { label: 'Dropped', value: summary.droppedSessions.toLocaleString() },
          { label: 'Left early', value: summary.abandonedSessions.toLocaleString() },
          { label: 'Started', value: summary.practiceSessions.toLocaleString() },
        ],
        ramp:
          (summary.droppedRatePct ?? 0) >= 25
            ? 'Shorten the first practice so reps stay to the end.'
            : 'Few conversations are dropping. Keep the current length.',
      },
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
      report: {
        why: 'Reps whose average score is under 60.',
        parts: [
          { label: 'Reps under 60', value: String(summary.needsCoachingReps) },
          { label: 'Weakest skill', value: weak },
        ],
        ramp:
          summary.needsCoachingReps > 0
            ? `Coach ${summary.weakestSkill || 'the weak skill'} with those reps this week.`
            : 'Nobody is under 60. Spot check one strong rep.',
      },
    },
  ];
}

export function VoiceAnalyticsHeader({
  summary,
  dateRange,
  view,
  onViewChange,
  coachingCount,
  focus,
  scopeHint,
  toolbar,
}: {
  summary: VoiceSummary;
  dateRange: AnalyticsDateRange;
  view: VoiceView;
  onViewChange: (v: VoiceView) => void;
  coachingCount: number;
  focus?: { label: string; score: number | null } | null;
  /** e.g. "3 reps selected" or "Your practice" */
  scopeHint?: string | null;
  toolbar?: ReactNode;
}) {
  const period = analyticsRangeMetricsCaption(dateRange);
  const metrics = focus
    ? [
        {
          title: 'This conversation',
          value: '1',
          caption: focus.label,
          captionWrap: true,
          icon: Radio,
          iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
          report: {
            why: 'One conversation. The charts stay combined for the period.',
            parts: [{ label: 'Conversation', value: focus.label }],
            ramp: 'Review this conversation, then run it again.',
          },
        },
        {
          title: 'Score',
          value: focus.score == null ? ADMIN_EMPTY : String(focus.score),
          caption: 'This conversation only',
          icon: Star,
          iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
          report: {
            why: 'The score on this conversation, not the team average.',
            parts: [{ label: 'Score', value: focus.score == null ? ADMIN_EMPTY : String(focus.score) }],
            ramp:
              focus.score != null && focus.score < 60
                ? 'Practice the weak skill, then rerun this conversation.'
                : 'Keep this level on the next conversation.',
          },
        },
      ]
    : buildVoiceMetrics(summary);
  const tabs = [
    { id: 'team' as const, label: 'Team' },
    { id: 'mine' as const, label: 'My practice' },
    { id: 'coaching' as const, label: 'Coaching', count: coachingCount },
  ];

  const viewLabel =
    view === 'mine' ? 'Your scenarios' : view === 'coaching' ? 'Coaching' : 'Team reps';

  const microBits = [
    scopeHint ?? null,
    `${summary.voiceSessions.toLocaleString()} voice`,
    `${summary.textSessions.toLocaleString()} text`,
    view === 'team' && summary.activeReps > 0 ? `${summary.activeReps} in view` : null,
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
          <p className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            Training Hub ·{' '}
            <span className="font-medium text-[color:var(--t2)]">
              {focus ? 'This conversation' : `${viewLabel} · ${period}`}
            </span>
          </p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sn-sm text-[color:var(--t2)]">
            <Mic className="size-3.5 shrink-0" aria-hidden />
            {focus
              ? focus.label
              : microBits.map((bit, i) => (
                  <span key={`${bit}-${i}`} className="inline-flex items-center gap-2">
                    {i > 0 ? <span aria-hidden>·</span> : null}
                    {bit}
                  </span>
                ))}
          </p>
        </div>
        <AdminSectionTabList
          label="Training Hub analytics view"
          tabs={tabs}
          activeId={view}
          onChange={(id) => onViewChange(id as VoiceView)}
        />
      </div>
      {toolbar ? <div className="min-w-0">{toolbar}</div> : null}
      {view === 'team' || view === 'mine' ? <AdminMetricRow metrics={metrics} /> : null}
    </div>
  );
}
