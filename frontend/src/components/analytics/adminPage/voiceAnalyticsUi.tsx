'use client';

import { AlertTriangle, Radio, Star, Users } from 'lucide-react';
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

/** Four headline KPIs — short grey captions like Team overview. */
export function buildVoiceMetrics(summary: VoiceSummary): AdminMetric[] {
  const weak =
    summary.weakestSkill != null
      ? `${summary.weakestSkill}${summary.weakestSkillScore != null ? ` ${summary.weakestSkillScore}` : ''}`
      : 'None yet';
  const finish = summary.completionPct;

  return [
    {
      title: 'Practicing reps',
      value: summary.activeReps.toLocaleString(),
      caption:
        summary.practiceSessions > 0
          ? `${summary.practiceSessions.toLocaleString()} sessions`
          : 'None in range',
      icon: Users,
      iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
      report: {
        why: 'Reps on your team who ran at least one Training Hub practice in this period.',
        parts: [
          { label: 'Practicing reps', value: summary.activeReps.toLocaleString() },
          { label: 'Total sessions', value: summary.practiceSessions.toLocaleString() },
          { label: 'Voice', value: summary.voiceSessions.toLocaleString() },
          { label: 'Text', value: summary.textSessions.toLocaleString() },
        ],
        ramp:
          summary.activeReps === 0
            ? 'Assign a scenario and have each rep run one scored practice.'
            : 'Open the team table below to see every rep’s score and trajectory.',
      },
    },
    {
      title: 'Team avg score',
      value: summary.avgScore == null ? ADMIN_EMPTY : String(Math.round(summary.avgScore)),
      caption:
        summary.scoredSessions > 0
          ? `${summary.scoredSessions} scored`
          : 'No scores yet',
      icon: Star,
      iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
      report: {
        why: 'Average of scored conversations across the whole team. Unscored sessions are excluded.',
        parts: [
          { label: 'Team avg', value: summary.avgScore == null ? ADMIN_EMPTY : String(summary.avgScore) },
          { label: 'Scored sessions', value: summary.scoredSessions.toLocaleString() },
          {
            label: 'Not scored',
            value: Math.max(0, summary.practiceSessions - summary.scoredSessions).toLocaleString(),
          },
          { label: 'Weakest skill', value: weak },
        ],
        ramp: summary.weakestSkill
          ? `Coach ${summary.weakestSkill} with reps under 60.`
          : 'Run scored practice so the team average can move.',
      },
    },
    {
      title: 'Finish rate',
      value: finish == null ? ADMIN_EMPTY : `${finish}%`,
      caption:
        finish == null
          ? formatDuration(summary.avgDurationSeconds)
          : `${summary.completedSessions.toLocaleString()} completed`,
      icon: Radio,
      iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
      report: {
        why: 'Share of started practices that reached a completed status in this period.',
        parts: [
          { label: 'Started', value: summary.practiceSessions.toLocaleString() },
          { label: 'Completed', value: summary.completedSessions.toLocaleString() },
          { label: 'In progress', value: summary.inProgressSessions.toLocaleString() },
          { label: 'Dropped / abandon', value: `${summary.droppedSessions + summary.abandonedSessions}` },
          { label: 'Average length', value: formatDuration(summary.avgDurationSeconds) },
        ],
        ramp:
          finish != null && finish < 70
            ? 'Ask reps to finish the conversations they start.'
            : 'Finish rate is healthy. Keep this pace.',
      },
    },
    {
      title: 'Needs coaching',
      value: String(summary.needsCoachingReps),
      caption:
        summary.weakestSkill != null
          ? summary.weakestSkill
          : 'Under 60 avg',
      icon: AlertTriangle,
      iconShell:
        summary.needsCoachingReps > 0
          ? WORKSPACE_KPI_ICON_SHELL.orange
          : WORKSPACE_KPI_ICON_SHELL.emerald,
      report: {
        why: 'Reps whose average scored practice is under 60 in this period.',
        parts: [
          { label: 'Reps under 60', value: String(summary.needsCoachingReps) },
          { label: 'Weakest skill', value: weak },
          {
            label: 'Drop rate',
            value:
              summary.droppedRatePct == null ? ADMIN_EMPTY : `${summary.droppedRatePct}%`,
          },
        ],
        ramp:
          summary.needsCoachingReps > 0
            ? `Open Coaching and work ${summary.weakestSkill || 'the weak skill'} this week.`
            : 'Nobody is under 60. Spot-check one strong rep.',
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
}: {
  summary: VoiceSummary;
  dateRange: AnalyticsDateRange;
  view: VoiceView;
  onViewChange: (v: VoiceView) => void;
  coachingCount: number;
  focus?: { label: string; score: number | null } | null;
  practicingRepCount?: number;
  scoredRepCount?: number;
}) {
  const period = analyticsRangeMetricsCaption(dateRange);
  const metrics = focus
    ? [
        {
          title: 'This conversation',
          value: focus.score == null ? ADMIN_EMPTY : String(focus.score),
          caption: 'Selected session',
          icon: Radio,
          iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
          report: {
            why: 'One conversation. Team charts below stay combined for the period.',
            parts: [{ label: 'Conversation', value: focus.label }],
            ramp: 'Review this conversation, then run it again.',
          },
        },
        {
          title: 'Team avg',
          value: summary.avgScore == null ? ADMIN_EMPTY : String(Math.round(summary.avgScore)),
          caption: period,
          icon: Star,
          iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
          report: {
            why: 'Team average for the selected period (this conversation excluded from charts).',
            parts: [
              {
                label: 'This score',
                value: focus.score == null ? ADMIN_EMPTY : String(focus.score),
              },
            ],
            ramp:
              focus.score != null && focus.score < 60
                ? 'Practice the weak skill, then rerun this conversation.'
                : 'Keep this level on the next conversation.',
          },
        },
      ]
    : buildVoiceMetrics(summary);
  const tabs = [
    { id: 'overview' as const, label: 'Overview' },
    { id: 'coaching' as const, label: 'Coaching', count: coachingCount },
  ];

  return (
    <div className={ADMIN_DENSE_STACK}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="min-w-0">
          {focus ? (
            <p className="text-sn-sm text-[color:var(--t2)] [overflow-wrap:anywhere]">
              <span className="font-medium text-[color:var(--t1)]">Focus · </span>
              {focus.label}
            </p>
          ) : (
            <p className="text-sn-sm text-[color:var(--t2)]">
              {period}
              <span className="text-[color:var(--t3)]">
                {' '}
                · {summary.voiceSessions.toLocaleString()} voice · {summary.textSessions.toLocaleString()} text
              </span>
            </p>
          )}
        </div>
        <AdminSectionTabList
          label="Voice analytics view"
          tabs={tabs}
          activeId={view}
          onChange={(id) => onViewChange(id as VoiceView)}
        />
      </div>
      <AdminMetricRow metrics={metrics} />
    </div>
  );
}
