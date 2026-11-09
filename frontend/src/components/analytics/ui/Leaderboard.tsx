'use client';

import { motion } from 'framer-motion';
import { AvatarInitial } from '@/components/analytics/ui/AvatarInitial';
import { EmptyState } from '@/components/analytics/ui/EmptyState';
import { Reveal } from '@/components/analytics/ui/Reveal';
import {
  MOTION,
  TIMELINE,
  staggerDelay,
  useIntroOnce,
  useMotionAt,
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

const DEFAULT_LEADERBOARD_BAR = 'var(--blue)';

function LeaderboardRowItem({
  row,
  index,
  blockDelaySeconds,
  onSelect,
  barFill,
}: {
  row: LeaderboardRow;
  index: number;
  blockDelaySeconds: number;
  onSelect?: (id: string) => void;
  barFill?: string;
}) {
  const intro = useIntroOnce();
  const pct = Math.max(0, Math.min(100, row.pct));
  const rowDelay = staggerDelay(
    blockDelaySeconds + MOTION.leaderboardRowOffset,
    index,
    MOTION.leaderboardRowStagger,
  );
  const { run: barRun } = useMotionAt(
    MOTION.leaderboardBarOffset,
    blockDelaySeconds + MOTION.leaderboardRowOffset + index * MOTION.leaderboardRowStagger,
  );

  const body = (
    <>
      <AvatarInitial name={row.name} className="size-8 text-[10px]" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <p
            className="min-w-0 flex-1 text-sn-sm font-semibold leading-snug text-[color:var(--t1)] [overflow-wrap:anywhere]"
            title={row.name}
          >
            {row.name}
          </p>
          <p className="shrink-0 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">{row.valueLabel}</p>
        </div>
        {row.meta ? (
          <p
            className={cn('mt-0.5 text-sn-xs leading-snug [overflow-wrap:anywhere]', ANALYTICS_SECONDARY)}
            title={row.meta}
          >
            {row.meta}
          </p>
        ) : null}
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--line2)_80%,transparent)]">
          <motion.div
            className="h-full w-full origin-left rounded-full"
            style={{ background: barFill ?? DEFAULT_LEADERBOARD_BAR }}
            initial={false}
            animate={{ scaleX: !intro || barRun ? pct / 100 : 0 }}
            transition={
              intro && barRun
                ? { duration: MOTION.progressDuration, ease: MOTION.easeOutCubic }
                : { duration: 0 }
            }
          />
        </div>
      </div>
    </>
  );

  return (
    <li>
      <Reveal delay={rowDelay}>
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
}

export function Leaderboard({
  rows,
  barFills,
  emptyTitle = 'No ranking yet',
  emptyHint = 'Shows up when reps have scores.',
  onSelect,
  blockDelaySeconds = TIMELINE.chartsRow2Start,
}: {
  rows: LeaderboardRow[];
  /** Optional per-row progress bar color (by rank index). */
  barFills?: string[];
  emptyTitle?: string;
  emptyHint?: string;
  onSelect?: (id: string) => void;
  blockDelaySeconds?: number;
}) {
  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} hint={emptyHint} />;
  }

  return (
    <ol className="space-y-1">
      {rows.map((row, index) => (
        <LeaderboardRowItem
          key={row.id}
          row={row}
          index={index}
          blockDelaySeconds={blockDelaySeconds}
          onSelect={onSelect}
          barFill={barFills?.[index]}
        />
      ))}
    </ol>
  );
}
