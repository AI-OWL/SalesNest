'use client';

import { motion } from 'framer-motion';
import { AvatarInitial } from '@/components/analytics/ui/AvatarInitial';
import { EmptyState } from '@/components/analytics/ui/EmptyState';
import { Reveal } from '@/components/analytics/ui/Reveal';
import {
  MOTION,
  staggerDelay,
  useIntroOnce,
  ANALYTICS_SECONDARY,
} from '@/components/analytics/ui/motion';
import { cn } from '@/lib/utils';

export type LeaderboardRow = {
  id: string;
  name: string;
  pct: number;
  valueLabel: string;
  meta?: string;
};

export function Leaderboard({
  rows,
  emptyTitle = 'No ranking yet',
  emptyHint = 'Names show up once someone has a score or progress.',
  onSelect,
}: {
  rows: LeaderboardRow[];
  emptyTitle?: string;
  emptyHint?: string;
  onSelect?: (id: string) => void;
}) {
  const chartIntro = useIntroOnce();

  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} hint={emptyHint} />;
  }

  return (
    <ol className="space-y-1">
      {rows.map((row, index) => {
        const pct = Math.max(0, Math.min(100, row.pct));
        const body = (
          <>
            <AvatarInitial name={row.name} className="size-8 text-[10px]" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">{row.name}</p>
                <p className="shrink-0 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">{row.valueLabel}</p>
              </div>
              {row.meta ? <p className={cn('mt-0.5 truncate text-sn-xs', ANALYTICS_SECONDARY)}>{row.meta}</p> : null}
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--line2)_80%,transparent)]">
                <motion.div
                  className="h-full w-full rounded-full bg-[color:var(--blue)]"
                  style={{ originX: 0 }}
                  initial={chartIntro ? { scaleX: 0 } : false}
                  animate={{ scaleX: Math.max(pct, 0) / 100 }}
                  transition={{
                    duration: MOTION.chart / 1000,
                    delay: chartIntro
                      ? staggerDelay(MOTION.delayLeaderboard, index, MOTION.staggerRow)
                      : 0,
                    ease: MOTION.ease,
                  }}
                />
              </div>
            </div>
          </>
        );
        return (
          <li key={row.id}>
            <Reveal delay={staggerDelay(MOTION.delayLeaderboard, index, MOTION.staggerRow)}>
            {onSelect ? (
              <button
                type="button"
                onClick={() => onSelect(row.id)}
                className="flex w-full items-center gap-3 rounded-[10px] px-1.5 py-2 text-left transition-colors hover:bg-[color:var(--s2)]"
              >
                {body}
              </button>
            ) : (
              <div className="flex items-center gap-3 px-1.5 py-2">{body}</div>
            )}
            </Reveal>
          </li>
        );
      })}
    </ol>
  );
}
