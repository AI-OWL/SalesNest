'use client';

import { useMemo, useState } from 'react';
import { Activity, Award, Clock3, Trophy, type LucideIcon } from 'lucide-react';
import { AnalyticsNumberBreakdown } from '@/components/analytics/AnalyticsNumberBreakdown';
import { WorkspaceKpiStatisticCard, type WorkspaceKpiStatisticTone } from '@/components/ui/statistics-card-1';
import { REP_HATCH_SUMMARY_KPI_GRID_4, REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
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
  calls: REP_KPI_ICON_SHELL.sky,
  score: REP_KPI_ICON_SHELL.violet,
  time: REP_KPI_ICON_SHELL.orange,
  rank: REP_KPI_ICON_SHELL.amber,
};

function toneFromCard(tone: RepAnalyticsCardModel['tone']): WorkspaceKpiStatisticTone {
  if (tone === 'up') return 'up';
  if (tone === 'down') return 'down';
  return 'neutral';
}

function priorClassForTone(tone: RepAnalyticsCardModel['tone']): string {
  if (tone === 'up') return 'text-[color:var(--g)]';
  if (tone === 'down') return 'text-amber-700 dark:text-amber-300/90';
  return 'text-[color:var(--t2)]';
}

export function RepAnalyticsKpiStrip(input: RepAnalyticsPanelInput & { caption?: string }) {
  const { caption: _caption, ...panelInput } = input;
  const cards = useMemo(() => buildRepAnalyticsCards(panelInput), [panelInput]);
  const [openId, setOpenId] = useState<RepAnalyticsCardModel['id'] | null>(null);
  const open = cards.find((card) => card.id === openId) ?? null;

  return (
    <section aria-label="Summary metrics">
      <div className={REP_HATCH_SUMMARY_KPI_GRID_4}>
        {cards.map((card, i) => (
          <WorkspaceKpiStatisticCard
            key={card.id}
            title={card.label}
            valueDisplay={card.value}
            priorDisplay={card.change}
            priorClassName={priorClassForTone(card.tone)}
            tone={toneFromCard(card.tone)}
            infoTip={KPI_INFO[card.id]}
            headerIcon={ICONS[card.id]}
            headerIconShellClassName={SHELLS[card.id]}
            onClick={() => setOpenId((current) => (current === card.id ? null : card.id))}
            selected={openId === card.id}
            motionDelayMs={70 + i * 75}
          />
        ))}
      </div>
      <AnalyticsNumberBreakdown
        open={open != null}
        onClose={() => setOpenId(null)}
        panel={open?.panel ?? null}
      />
    </section>
  );
}