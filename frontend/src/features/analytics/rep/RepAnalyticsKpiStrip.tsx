'use client';

import { useMemo, useState } from 'react';
import { Activity, Award, Clock3, Trophy, type LucideIcon } from 'lucide-react';
import { AnalyticsNumberBreakdown } from '@/components/analytics/AnalyticsNumberBreakdown';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import { uiMetricPlaceholder } from '@/lib/ui/uiEmptyDash';
import {
  buildRepAnalyticsCards,
  type RepAnalyticsCardModel,
  type RepAnalyticsPanelInput,
} from './repKpiPanels';
import { REP_ANALYTICS_DELTA_PILL_CLASS } from './repAnalyticsUi';

const ICONS: Record<RepAnalyticsCardModel['id'], LucideIcon> = {
  calls: Activity,
  score: Award,
  time: Clock3,
  rank: Trophy,
};

const SHELL = WORKSPACE_KPI_ICON_SHELL.neutral;

function deltaClass(tone: RepAnalyticsCardModel['tone']): string {
  if (tone === 'up') return 'bg-[color:var(--gt)] text-[color:var(--g)] ring-[color:var(--gb)]';
  if (tone === 'down') return 'bg-[color:var(--rt)] text-[color:var(--r)] ring-[color:color-mix(in_oklab,var(--r)_28%,transparent)]';
  return 'bg-[color:var(--s4)] text-[color:var(--t1)]';
}

export function RepAnalyticsKpiStrip(input: RepAnalyticsPanelInput) {
  const cards = useMemo(() => buildRepAnalyticsCards(input), [input]);
  const [openId, setOpenId] = useState<RepAnalyticsCardModel['id'] | null>(null);
  const open = cards.find((card) => card.id === openId) ?? null;

  return (
    <section aria-label="Summary metrics">
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = ICONS[card.id];
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setOpenId(card.id)}
              className={cn(
                'isolate flex min-h-[148px] min-w-0 flex-col overflow-hidden rounded-[12px] text-left text-[color:var(--t1)]',
                'transition-[transform,box-shadow] duration-200 motion-safe:hover:-translate-y-px',
                'border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_1px_2px_rgba(0,0,0,0.04)]',
                'hover:border-[color:rgba(16,24,40,0.16)] hover:shadow-[0_4px_14px_rgba(16,24,40,0.08)]',
                'dark:border-[color:rgba(255,255,255,0.12)] dark:bg-[color:var(--s3)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.28)]',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                openId === card.id && 'ring-2 ring-[color:var(--blue)]/35',
              )}
            >
              <div className="flex flex-1 flex-col justify-between gap-3 p-5">
                <div className="flex items-start justify-between gap-3">
                  <dt className="min-w-0 flex-1 text-sn-sm font-semibold leading-snug text-[color:var(--t1)]">
                    {card.label}
                  </dt>
                  <div
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-xl',
                      SHELL,
                    )}
                    aria-hidden
                  >
                    <Icon className="size-[18px]" strokeWidth={2} />
                  </div>
                </div>
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <dd className="text-[clamp(1.75rem,3.4vw,2.25rem)] font-semibold leading-[1.05] tracking-[-0.045em] tabular-nums">
                    {uiMetricPlaceholder(card.value)}
                  </dd>
                  <span className={cn(REP_ANALYTICS_DELTA_PILL_CLASS, 'max-w-[16rem] truncate', deltaClass(card.tone))}>
                    {card.change}
                  </span>
                </div>
                <p className="text-sn-xs font-medium text-[color:var(--blue)]">Open breakdown</p>
              </div>
            </button>
          );
        })}
      </dl>
      <AnalyticsNumberBreakdown open={open != null} onClose={() => setOpenId(null)} panel={open?.panel ?? null} />
    </section>
  );
}
