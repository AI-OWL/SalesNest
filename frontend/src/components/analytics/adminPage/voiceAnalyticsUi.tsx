'use client';

import { AlertTriangle, Mic, Radio, Star, Target } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { A_EYEBROW, A_FOCUS } from '@/components/analytics/analyticsUi';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  formatDuration,
  truncateLabel,
  type VoiceSummary,
} from '@/lib/analytics/voiceAnalyticsDerived';
import { analyticsRangeMetricsCaption, type AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { cn } from '@/lib/utils';

export type VoiceView = 'overview' | 'coaching' | 'reps';

function StatCell({
  label,
  value,
  hint,
  icon: Icon,
  shell,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  shell: string;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 px-4 py-4 sm:px-5">
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
          shell,
        )}
      >
        <Icon className="size-[18px]" strokeWidth={2} aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">{label}</p>
        <p className="mt-0.5 text-[18px] font-semibold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]">
          {value}
        </p>
        {hint ? <p className="mt-0.5 truncate text-[11px] text-[color:var(--t2)]">{hint}</p> : null}
      </div>
    </div>
  );
}

export function VoiceAnalyticsHeader({
  summary,
  dateRange,
  view,
  onViewChange,
  repCount,
  skillCount,
}: {
  summary: VoiceSummary;
  dateRange: AnalyticsDateRange;
  view: VoiceView;
  onViewChange: (v: VoiceView) => void;
  repCount: number;
  skillCount: number;
}) {
  const period = analyticsRangeMetricsCaption(dateRange);
  const unscored = Math.max(0, summary.practiceSessions - summary.scoredSessions);

  const tabs: { id: VoiceView; label: string; count?: number }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'coaching', label: 'Coaching', count: skillCount },
    { id: 'reps', label: 'Reps', count: repCount },
  ];

  return (
    <div className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
      <div className="flex flex-col gap-4 border-b border-[color:var(--line2)] p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
        <div className="min-w-0 flex-1 space-y-2">
          <p className={A_EYEBROW}>Voice training</p>
          <h2 className="text-[15px] font-semibold text-[color:var(--t1)] sm:text-[16px]">
            Training hub · {period}
          </h2>
          <p className="max-w-xl text-[13px] leading-relaxed text-[color:var(--t2)]">
            {summary.voiceSessions.toLocaleString()} voice · {summary.textSessions.toLocaleString()} text ·{' '}
            {formatDuration(summary.avgDurationSeconds)}
            {summary.abandonedSessions > 0
              ? ` · ${summary.abandonedSessions} abandoned`
              : ''}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Voice analytics view"
          className="inline-flex shrink-0 flex-wrap gap-1 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]/50 p-1"
        >
          {tabs.map((tab) => {
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onViewChange(tab.id)}
                className={cn(
                  'rounded-[10px] px-4 py-2.5 text-[13px] font-semibold transition-all',
                  A_FOCUS,
                  active
                    ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                    : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                {tab.label}
                {tab.count != null ? (
                  <span className="ml-1.5 tabular-nums text-[12px] font-medium text-[color:var(--t3)]">
                    {tab.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 divide-y divide-[color:var(--line2)] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <StatCell
          label="Sessions"
          value={summary.practiceSessions.toLocaleString()}
          hint={
            summary.completionPct == null
              ? 'In selected period'
              : `${summary.completionPct}% completed`
          }
          icon={Radio}
          shell={WORKSPACE_KPI_ICON_SHELL.sky}
        />
        <StatCell
          label="Avg score"
          value={summary.avgScore == null ? '—' : String(summary.avgScore)}
          hint={
            summary.scoredSessions > 0
              ? `${summary.scoredSessions} scored · ${unscored} unscored`
              : 'No scored sessions yet'
          }
          icon={Star}
          shell={WORKSPACE_KPI_ICON_SHELL.emerald}
        />
        <StatCell
          label="Needs coaching"
          value={String(summary.needsCoachingReps)}
          hint="Reps averaging below 60"
          icon={AlertTriangle}
          shell={
            summary.needsCoachingReps > 0
              ? WORKSPACE_KPI_ICON_SHELL.orange
              : WORKSPACE_KPI_ICON_SHELL.emerald
          }
        />
        <StatCell
          label="Weakest skill"
          value={summary.weakestSkill ? truncateLabel(summary.weakestSkill, 14) : '—'}
          hint={
            summary.weakestSkillScore == null
              ? 'From scored practice'
              : `Team avg ${summary.weakestSkillScore}`
          }
          icon={Target}
          shell={WORKSPACE_KPI_ICON_SHELL.violet}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[color:var(--line2)] px-5 py-2.5 text-[11px] text-[color:var(--t3)] sm:px-6">
        <span className="inline-flex items-center gap-1.5">
          <Mic className="size-3.5" aria-hidden />
          Voice {summary.voiceSessions.toLocaleString()}
        </span>
        <span>Text {summary.textSessions.toLocaleString()}</span>
        {summary.scoredPct != null ? <span>{summary.scoredPct}% reach scored</span> : null}
      </div>
    </div>
  );
}
