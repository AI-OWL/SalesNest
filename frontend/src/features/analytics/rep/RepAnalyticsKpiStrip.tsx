'use client';

import { useMemo, useState } from 'react';
import { Activity, Award, Clock3, Trophy, type LucideIcon } from 'lucide-react';
import { AnalyticsNumberBreakdown } from '@/components/analytics/AnalyticsNumberBreakdown';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  WorkspaceKpiStatisticCard,
  type WorkspaceKpiStatisticTone,
} from '@/components/ui/statistics-card-1';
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

const ICON_SHELL: Record<RepAnalyticsCardModel['id'], string> = {
  calls: WORKSPACE_KPI_ICON_SHELL.blue,
  score: WORKSPACE_KPI_ICON_SHELL.violet,
  time: WORKSPACE_KPI_ICON_SHELL.emerald,
  rank: WORKSPACE_KPI_ICON_SHELL.amber,
};

function signed(delta: number, suffix = ''): string {
  return `${delta > 0 ? '+' : ''}${delta}${suffix}`;
}

function cardDelta(id: RepAnalyticsCardModel['id'], input: RepAnalyticsPanelInput): string | undefined {
  if (input.isAllTime) return undefined;
  if (id === 'calls' && input.priorCalls != null) return signed(input.calls - input.priorCalls);
  if (id === 'score' && input.avgScore != null && input.priorAvgScore != null) {
    return signed(Math.round(input.avgScore - input.priorAvgScore));
  }
  if (id === 'time' && input.minutesDelta != null) return signed(input.minutesDelta, 'm');
  return undefined;
}

function cardTone(tone: RepAnalyticsCardModel['tone']): WorkspaceKpiStatisticTone {
  return tone === 'flat' ? 'neutral' : tone;
}

export function RepAnalyticsKpiStrip(input: RepAnalyticsPanelInput) {
  const cards = useMemo(() => buildRepAnalyticsCards(input), [input]);
  const [openId, setOpenId] = useState<RepAnalyticsCardModel['id'] | null>(null);
  const open = cards.find((card) => card.id === openId) ?? null;

  return (
    <section aria-label="Summary metrics">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card, i) => (
          <WorkspaceKpiStatisticCard
            key={card.id}
            title={card.label}
            valueDisplay={card.value}
            deltaDisplay={cardDelta(card.id, input)}
            tone={cardTone(card.tone)}
            priorDisplay={card.change}
            priorMuted
            headerIcon={ICONS[card.id]}
            headerIconShellClassName={ICON_SHELL[card.id]}
            accent={card.accent}
            motionDelayMs={i * 45}
            selected={openId === card.id}
            onClick={() => setOpenId((current) => (current === card.id ? null : card.id))}
            ariaLabel={`${card.label}: ${card.value}. Open the breakdown.`}
          />
        ))}
      </div>
      <AnalyticsNumberBreakdown open={open != null} onClose={() => setOpenId(null)} panel={open?.panel ?? null} />
    </section>
  );
}
