'use client';

import { SunMedium } from 'lucide-react';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { isUiEmDash } from '@/lib/ui/uiEmptyDash';
import { cn } from '@/lib/utils';
import type { WeeklyIntelligenceReport } from '@/components/analytics/WeeklyIntelligencePanel';
import { RepScoreBar, RepAnalyticsCardHeader, scoreTextTone } from './RepAnalyticsCards';
import { REP_ANALYTICS_CARD_PAD, REP_ANALYTICS_CARD_SURFACE } from './repAnalyticsUi';

export function RepCallQualityBoard({
  weekly,
}: {
  weekly: WeeklyIntelligenceReport | null | undefined;
}) {
  const time = weekly?.time_pattern;
  const timeScores = [
    { label: 'Morning', value: time?.avg_score_morning ?? 0 },
    { label: 'Afternoon', value: time?.avg_score_afternoon ?? 0 },
    { label: 'Evening', value: time?.avg_score_evening ?? 0 },
  ];
  const hasTime = timeScores.some((row) => row.value > 0);
  const bestDay = time?.best_day && !isUiEmDash(time.best_day) ? time.best_day : null;
  const bestHour = time?.best_hour_range && !isUiEmDash(time.best_hour_range) ? time.best_hour_range : null;

  if (!hasTime) return null;

  return (
    <section aria-label="When you score best" className={cn(REP_ANALYTICS_CARD_SURFACE, 'h-full', REP_ANALYTICS_CARD_PAD)}>
      <RepAnalyticsCardHeader
        icon={SunMedium}
        iconShell={WORKSPACE_KPI_ICON_SHELL.yellow}
        title="When you score best"
        subtitle={
          bestDay && bestHour
            ? `Strongest on ${bestDay}, around ${bestHour}.`
            : 'Average score by the time of day you practiced.'
        }
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {timeScores.map((row) => (
          <div
            key={row.label}
            className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/60 px-3.5 py-3"
          >
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-sn-sm font-medium text-[color:var(--t1)]">{row.label}</p>
              <p className={cn('text-sn-sm font-semibold tabular-nums', row.value > 0 ? scoreTextTone(row.value) : 'text-[color:var(--t3)]')}>
                {row.value > 0 ? Math.round(row.value) : '—'}
              </p>
            </div>
            <RepScoreBar score={row.value} className="mt-2" />
          </div>
        ))}
      </div>
      {weekly && (weekly.streak_days > 0 || (typeof weekly.score_delta === 'number' && weekly.score_delta !== 0)) ? (
        <p className="mt-3 text-sn-xs leading-relaxed text-[color:var(--t2)]">
          {weekly.streak_days > 0 ? `${weekly.streak_days}-day streak. ` : ''}
          {weekly.score_delta > 0
            ? `Up ${Math.round(weekly.score_delta)} points versus the prior week.`
            : weekly.score_delta < 0
              ? `Down ${Math.abs(Math.round(weekly.score_delta))} points versus the prior week.`
              : null}
        </p>
      ) : null}
    </section>
  );
}
