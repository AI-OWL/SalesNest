'use client';

import { useMemo, useState } from 'react';
import { Activity, Award, Clock3, Trophy, type LucideIcon } from 'lucide-react';
import { AnalyticsKpiDrawer } from '@/components/analytics/adminPage/AnalyticsKpiDrawer';
import { WorkspaceKpiMetricStrip } from '@/components/analytics/ui/workspaceMetricStrip';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  buildRepAnalyticsCards,
  type RepAnalyticsCardModel,
  type RepAnalyticsPanelInput,
} from './repKpiPanels';
import { repOverviewCopy } from '@/lib/branding/repOverviewCopy';

const KPI_INFO: Record<RepAnalyticsCardModel['id'], string> = {
  calls: repOverviewCopy.kpi.calls,
  score: repOverviewCopy.kpi.score,
  time: repOverviewCopy.kpi.time,
  rank: repOverviewCopy.kpi.rank,
};

const ICONS: Record<RepAnalyticsCardModel['id'], LucideIcon> = {
  calls: Activity,
  score: Award,
  time: Clock3,
  rank: Trophy,
};

const SHELLS: Record<RepAnalyticsCardModel['id'], string> = {
  calls: WORKSPACE_KPI_ICON_SHELL.sky,
  score: WORKSPACE_KPI_ICON_SHELL.blue,
  time: WORKSPACE_KPI_ICON_SHELL.violet,
  rank: WORKSPACE_KPI_ICON_SHELL.amber,
};

function cardDelta(
  id: RepAnalyticsCardModel['id'],
  input: RepAnalyticsPanelInput,
): { delta: number | null; suffix: string } {
  if (input.isAllTime) return { delta: null, suffix: '' };
  if (id === 'calls' && input.priorCalls != null) {
    return { delta: input.calls - input.priorCalls, suffix: '' };
  }
  if (id === 'score' && input.avgScore != null && input.priorAvgScore != null) {
    return { delta: Math.round(input.avgScore - input.priorAvgScore), suffix: '' };
  }
  if (id === 'time' && input.minutesDelta != null) {
    return { delta: input.minutesDelta, suffix: 'm' };
  }
  return { delta: null, suffix: '' };
}

/** Same rules as admin `KPICards`: always a sparkline. Zero is a flat line; else real series or prior → current. */
function cardTrend(id: RepAnalyticsCardModel['id'], input: RepAnalyticsPanelInput): number[] {
  const series = (points: { value: number }[]) => (points.length >= 2 ? points.map((p) => p.value) : null);
  const pair = (prior: number | null, current: number) => [Math.max(0, prior ?? 0), current];

  if (id === 'calls') {
    if (input.calls === 0) return [0, 0];
    return series(input.volume) ?? pair(input.priorCalls, input.calls);
  }
  if (id === 'score') {
    const score = input.avgScore ?? 0;
    if (score === 0) return [0, 0];
    return series(input.scores) ?? pair(input.priorAvgScore, score);
  }
  if (id === 'time') {
    if (input.minutes === 0) return [0, 0];
    const prior =
      input.minutesDelta != null ? Math.max(0, input.minutes - input.minutesDelta) : 0;
    return pair(prior, input.minutes);
  }
  if (input.rank == null) return [0, 0];
  return [input.rank, input.rank];
}

export function RepAnalyticsKpiStrip({ caption, ...input }: RepAnalyticsPanelInput & { caption?: string }) {
  const cards = useMemo(() => buildRepAnalyticsCards(input), [input]);
  const [openId, setOpenId] = useState<RepAnalyticsCardModel['id'] | null>(null);
  const open = cards.find((card) => card.id === openId) ?? null;

  const metrics = useMemo(
    () =>
      cards.map((card) => {
        const { delta, suffix } = cardDelta(card.id, input);
        return {
          title: card.label,
          value: card.value,
          icon: ICONS[card.id],
          iconShell: SHELLS[card.id],
          delta,
          deltaSuffix: suffix,
          trend: cardTrend(card.id, input),
          info: KPI_INFO[card.id],
          active: openId === card.id,
          onClick: () => setOpenId((current) => (current === card.id ? null : card.id)),
        };
      }),
    [cards, input, openId],
  );

  return (
    <section aria-label="Summary metrics">
      <WorkspaceKpiMetricStrip metrics={metrics} variant="card" caption={caption} />
      <AnalyticsKpiDrawer
        open={open != null}
        onClose={() => setOpenId(null)}
        title={open?.panel.title ?? ''}
        subtitle={open?.panel.comparison}
        value={open?.panel.headline ?? ''}
        why={open?.panel.impact ?? ''}
        parts={
          open
            ? (open.panel.segments.length
                ? open.panel.segments.map((segment) => ({
                    label: segment.label,
                    value: segment.detail ?? String(segment.value),
                  }))
                : open.panel.people.map((person) => ({
                    label: person.name,
                    value: person.detail,
                  })))
            : []
        }
        ramp={open?.panel.bottleneck ?? ''}
        series={open?.panel.outlook.map((point) => point.actual).filter((n): n is number => n != null)}
        action={open?.panel.actions[0]}
      />
    </section>
  );
}
