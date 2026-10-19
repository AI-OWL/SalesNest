'use client';

import { useMemo, useState } from 'react';
import { Activity, Award, Clock3, Trophy, type LucideIcon } from 'lucide-react';
import { AnalyticsNumberBreakdown } from '@/components/analytics/AnalyticsNumberBreakdown';
import { KpiGrid } from '@/components/analytics/ui/KpiGrid';
import { Reveal } from '@/components/analytics/ui/Reveal';
import { StatCard, type StatTone } from '@/components/analytics/ui/StatCard';
import { staggerDelay, TIMELINE } from '@/components/analytics/ui/motion';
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

function cardTone(tone: RepAnalyticsCardModel['tone']): StatTone {
  if (tone === 'down') return 'watch';
  return 'default';
}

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

export function RepAnalyticsKpiStrip(input: RepAnalyticsPanelInput) {
  const cards = useMemo(() => buildRepAnalyticsCards(input), [input]);
  const [openId, setOpenId] = useState<RepAnalyticsCardModel['id'] | null>(null);
  const open = cards.find((card) => card.id === openId) ?? null;

  return (
    <section aria-label="Summary metrics">
      <KpiGrid columns={4} label="Summary metrics">
        {cards.map((card, i) => {
          const { delta, suffix } = cardDelta(card.id, input);
          const spark =
            card.id === 'calls'
              ? input.volume.map((point) => point.value)
              : card.id === 'score'
                ? input.scores.map((point) => point.value)
                : null;
          const showSpark = card.id === 'calls' || card.id === 'score';
          return (
            <Reveal
              key={card.id}
              delay={staggerDelay(TIMELINE.kpiCardsStart, i, TIMELINE.kpiCardStagger)}
              stretch
            >
              <StatCard
                cardDelaySeconds={staggerDelay(TIMELINE.kpiCardsStart, i, TIMELINE.kpiCardStagger)}
                title={card.label}
                value={card.value}
                hint={card.change}
                delta={delta}
                deltaSuffix={suffix}
                icon={ICONS[card.id]}
                tone={cardTone(card.tone)}
                showSpark={showSpark}
                spark={spark}
                active={openId === card.id}
                onClick={() => setOpenId((current) => (current === card.id ? null : card.id))}
              />
            </Reveal>
          );
        })}
      </KpiGrid>
      <AnalyticsNumberBreakdown open={open != null} onClose={() => setOpenId(null)} panel={open?.panel ?? null} />
    </section>
  );
}
