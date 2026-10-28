'use client';

import { useMemo, useState } from 'react';
import { Activity, Award, Clock3, Trophy, type LucideIcon } from 'lucide-react';
import { AnalyticsNumberBreakdown } from '@/components/analytics/AnalyticsNumberBreakdown';
import { WorkspaceKpiMetricStrip } from '@/components/analytics/ui/workspaceMetricStrip';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  buildRepAnalyticsCards,
  type RepAnalyticsCardModel,
  type RepAnalyticsPanelInput,
} from './repKpiPanels';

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
          caption: card.change,
          icon: ICONS[card.id],
          iconShell: SHELLS[card.id],
          delta,
          deltaSuffix: suffix,
          active: openId === card.id,
          onClick: () => setOpenId((current) => (current === card.id ? null : card.id)),
        };
      }),
    [cards, input, openId],
  );

  return (
    <section aria-label="Summary metrics">
      <WorkspaceKpiMetricStrip metrics={metrics} variant="card" caption={caption} />
      <AnalyticsNumberBreakdown open={open != null} onClose={() => setOpenId(null)} panel={open?.panel ?? null} />
    </section>
  );
}
