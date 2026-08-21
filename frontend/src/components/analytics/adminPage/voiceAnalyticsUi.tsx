'use client';

import { AlertTriangle, Mic, Radio, Star, Target, Users } from 'lucide-react';
import { A_EYEBROW, A_FOCUS } from '@/components/analytics/analyticsUi';
import {
  AdminMetricRow,
  AdminSectionTabList,
  SELECT_TRIGGER_COMPACT,
  type AdminMetric,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  formatDuration,
  type VoiceRepRow,
  type VoiceRepScopeId,
  type VoiceSummary,
} from '@/lib/analytics/voiceAnalyticsDerived';
import { analyticsRangeMetricsCaption, type AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { cn } from '@/lib/utils';

export type VoiceView = 'overview' | 'coaching' | 'reps';

export function buildVoiceMetrics(summary: VoiceSummary): AdminMetric[] {
  const unscored = Math.max(0, summary.practiceSessions - summary.scoredSessions);
  return [
    {
      title: 'Sessions',
      value: summary.practiceSessions.toLocaleString(),
      caption:
        summary.completionPct == null
          ? 'In selected period'
          : `${summary.completionPct}% completed`,
      icon: Radio,
      iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
    },
    {
      title: 'Avg score',
      value: summary.avgScore == null ? '—' : String(summary.avgScore),
      caption:
        summary.scoredSessions > 0
          ? `${summary.scoredSessions} scored · ${unscored} unscored`
          : 'No scored sessions yet',
      icon: Star,
      iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
    },
    {
      title: 'Needs coaching',
      value: String(summary.needsCoachingReps),
      caption: 'Reps averaging below 60',
      icon: AlertTriangle,
      iconShell:
        summary.needsCoachingReps > 0
          ? WORKSPACE_KPI_ICON_SHELL.orange
          : WORKSPACE_KPI_ICON_SHELL.emerald,
    },
    {
      title: 'Weakest skill',
      value:
        summary.weakestSkillScore != null ? String(summary.weakestSkillScore) : '—',
      caption: summary.weakestSkill ?? 'No scored practice yet',
      captionWrap: true,
      icon: Target,
      iconShell:
        summary.weakestSkillScore != null && summary.weakestSkillScore < 60
          ? WORKSPACE_KPI_ICON_SHELL.orange
          : WORKSPACE_KPI_ICON_SHELL.violet,
    },
  ];
}

export function VoiceRepScopeSelect({
  reps,
  value,
  onChange,
  className,
}: {
  reps: VoiceRepRow[];
  value: VoiceRepScopeId;
  onChange: (id: VoiceRepScopeId) => void;
  className?: string;
}) {
  const sorted = [...reps].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className={cn('min-w-0', className)}>
      <Select value={value} onValueChange={(v) => onChange(v as VoiceRepScopeId)}>
        <SelectTrigger
          className={cn(A_FOCUS, SELECT_TRIGGER_COMPACT, 'h-9 w-full min-w-[12rem] max-w-[18rem]')}
          aria-label="Rep scope"
        >
          <Users className="mr-1.5 size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
          <SelectValue placeholder="All reps" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All reps (org)</SelectItem>
          {sorted.map((r) => (
            <SelectItem key={r.userId} value={r.userId}>
              {r.name}
              {r.avgScore != null ? ` · ${r.avgScore}` : ''}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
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
  reps,
  repScope,
  onRepScopeChange,
}: {
  summary: VoiceSummary;
  dateRange: AnalyticsDateRange;
  view: VoiceView;
  onViewChange: (v: VoiceView) => void;
  repCount: number;
  skillCount: number;
  reps: VoiceRepRow[];
  repScope: VoiceRepScopeId;
  onRepScopeChange: (id: VoiceRepScopeId) => void;
}) {
  const period = analyticsRangeMetricsCaption(dateRange);
  const tabs = [
    { id: 'overview' as const, label: 'Overview' },
    { id: 'coaching' as const, label: 'Coaching', count: skillCount },
    { id: 'reps' as const, label: 'Reps', count: repCount },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <p className={A_EYEBROW}>Voice training</p>
          <h2 className="text-[15px] font-semibold text-[color:var(--t1)] sm:text-[16px]">
            Training hub · {period}
          </h2>
          <p className="max-w-xl text-[13px] leading-relaxed text-[color:var(--t2)]">
            {summary.voiceSessions.toLocaleString()} voice · {summary.textSessions.toLocaleString()} text ·{' '}
            {formatDuration(summary.avgDurationSeconds)}
            {summary.abandonedSessions > 0 ? ` · ${summary.abandonedSessions} abandoned` : ''}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[color:var(--t3)]">
            <span className="inline-flex items-center gap-1.5">
              <Mic className="size-3.5" aria-hidden />
              Voice {summary.voiceSessions.toLocaleString()}
            </span>
            <span>Text {summary.textSessions.toLocaleString()}</span>
            {summary.scoredPct != null ? <span>{summary.scoredPct}% reach scored</span> : null}
          </div>
        </div>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:items-end">
          {reps.length > 0 ? (
            <div className="w-full space-y-1.5 sm:w-auto">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                View by rep
              </span>
              <VoiceRepScopeSelect reps={reps} value={repScope} onChange={onRepScopeChange} />
            </div>
          ) : null}
          <AdminSectionTabList
            label="Voice analytics view"
            tabs={tabs}
            activeId={view}
            onChange={(id) => onViewChange(id as VoiceView)}
          />
        </div>
      </div>
      <AdminMetricRow metrics={buildVoiceMetrics(summary)} />
    </div>
  );
}
