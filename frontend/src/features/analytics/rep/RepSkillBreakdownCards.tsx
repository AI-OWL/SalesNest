'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ChevronRight, Lightbulb, Target } from 'lucide-react';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import {
  plainSkillLabel,
  scoreVibe,
  skillMeta,
  type RadarSkillKey,
} from './repAnalyticsCopy';
import {
  RepAnalyticsCardHeader,
  RepAnalyticsEmptyState,
  repAnalyticsCardSurface,
  RepScoreBar,
  scoreTextTone,
} from './RepAnalyticsCards';
import { REP_ANALYTICS_CARD_PAD, REP_ANALYTICS_PRIMARY_BTN_CLASS, repAnalyticsUi } from './repAnalyticsUi';

export type SkillRow = {
  key: RadarSkillKey;
  score: number;
  delta: number | null;
};

function trendLabel(delta: number | null): string {
  if (delta == null || delta === 0) return 'Holding steady this week';
  if (delta > 0) return `Up ${delta} points this week`;
  return `Down ${Math.abs(delta)} points this week`;
}

function SkillScoreBarRow({
  row,
  selected,
  onSelect,
}: {
  row: SkillRow;
  selected: boolean;
  onSelect: () => void;
}) {
  const meta = skillMeta(row.key);
  const vibe = scoreVibe(row.score);

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        repAnalyticsUi.interactive,
        'group w-full rounded-lg px-1 py-1.5 text-left transition-colors',
        selected ? 'bg-[color:var(--s3)]' : 'hover:bg-[color:var(--s2)]/40',
      )}
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-sn-xs">
          <span className="min-w-0 truncate font-medium text-[color:var(--t1)]">{meta.name}</span>
          <span className="flex shrink-0 items-center gap-2">
            <span className={cn('text-sn-xs font-semibold', vibe.className)}>{vibe.label}</span>
            <span className={cn('font-bold tabular-nums', scoreTextTone(row.score))}>{row.score}</span>
          </span>
        </div>
        <RepScoreBar score={row.score} />
      </div>
    </button>
  );
}

export function RepSkillBreakdownCard({
  rows,
  calls,
  selectedKey,
  onSelect,
}: {
  rows: SkillRow[];
  calls: number;
  selectedKey: RadarSkillKey;
  onSelect: (key: RadarSkillKey) => void;
}) {
  const sorted = [...rows].sort((a, b) => a.score - b.score);

  return (
    <div className={cn(repAnalyticsCardSurface, REP_ANALYTICS_CARD_PAD)}>
      <RepAnalyticsCardHeader
        icon={Target}
        iconShell={WORKSPACE_KPI_ICON_SHELL.amber}
        title="All skills"
        subtitle={
          calls > 0
            ? `${calls} scored call${calls === 1 ? '' : 's'} averaged. Tap any bar for coaching.`
            : 'No skill scores yet.'
        }
      />
      <div className="space-y-0.5">
        {sorted.map((row) => (
          <SkillScoreBarRow
            key={row.key}
            row={row}
            selected={selectedKey === row.key}
            onSelect={() => onSelect(row.key)}
          />
        ))}
      </div>
    </div>
  );
}

export function RepSkillFocusCard({
  row,
  rank,
  total,
  movers,
}: {
  row: SkillRow | null;
  rank: number;
  total: number;
  movers: { key: RadarSkillKey; delta: number }[];
}) {
  const [tipOpen, setTipOpen] = useState(false);

  useEffect(() => {
    setTipOpen(true);
  }, [row?.key]);

  if (!row) {
    return (
      <div className={cn(repAnalyticsCardSurface, REP_ANALYTICS_CARD_PAD)}>
        <RepAnalyticsCardHeader
          icon={Lightbulb}
          iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
          title="Skill focus"
          subtitle="Pick a skill on the left."
        />
        <RepAnalyticsEmptyState message="No skill selected." />
      </div>
    );
  }

  const meta = skillMeta(row.key);
  const vibe = scoreVibe(row.score);

  return (
    <div className={cn(repAnalyticsCardSurface, 'flex h-full flex-col', REP_ANALYTICS_CARD_PAD)}>
      <RepAnalyticsCardHeader
        icon={Lightbulb}
        iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
        title="Skill focus"
        subtitle={`Rank ${rank} of ${total} · ${trendLabel(row.delta)}`}
      />

      <div className="flex flex-1 flex-col gap-5">
        <div className="space-y-1">
          <h3 className="text-sn-md font-semibold leading-tight text-[color:var(--t1)]">{meta.name}</h3>
          <p className="text-sn-xs leading-snug text-[color:var(--t2)]">{meta.tagline}</p>
        </div>

        <div className="flex items-end justify-between gap-4 border-b border-[color:var(--line)] pb-4">
          <div className="flex items-baseline gap-1.5">
            <span className="text-sn-2xl font-bold tabular-nums leading-none text-[color:var(--t1)]">
              {row.score}
            </span>
            <span className="text-sn-xs text-[color:var(--t3)]">/ 100</span>
          </div>
          <span className={cn('rounded-full px-2.5 py-0.5 text-sn-xs font-medium', vibe.badgeClass)}>
            {vibe.label}
          </span>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setTipOpen((open) => !open)}
            aria-expanded={tipOpen}
            className={cn(
              repAnalyticsUi.interactive,
              'w-full rounded-lg px-1 py-1 text-left transition-colors hover:bg-[color:var(--s2)]/80 dark:hover:bg-white/[0.03]',
            )}
          >
            <div className="flex items-center justify-between gap-3">
              <RepScoreBar score={row.score} className="flex-1" />
              <span className="shrink-0 text-sn-xs font-semibold tabular-nums text-[color:var(--t2)]">
                {row.score}%
              </span>
            </div>
            <p className="mt-1.5 text-sn-xs text-[color:var(--t3)]">
              {tipOpen ? 'Hide tip' : 'Tap bar for a quick tip'}
            </p>
          </button>

          {tipOpen ? (
            <p className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s2)] px-3 py-2 text-sn-sm leading-snug text-[color:var(--t1)]">
              {meta.fix}
            </p>
          ) : null}
        </div>

        {movers.length > 0 ? (
          <div className="mt-auto space-y-2 border-t border-[color:var(--line)] pt-4">
            <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
              Biggest moves this week
            </p>
            <ul className="space-y-1.5">
              {movers.slice(0, 3).map((m) => (
                <li
                  key={m.key}
                  className="flex items-center justify-between gap-3 text-sn-xs text-[color:var(--t2)]"
                >
                  <span className="min-w-0 truncate">{plainSkillLabel(m.key)}</span>
                  <span
                    className={cn(
                      'shrink-0 font-semibold tabular-nums',
                      m.delta > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400/90',
                    )}
                  >
                    {m.delta > 0 ? `+${m.delta}` : m.delta}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <Link
          href="/training"
          className={cn(
            repAnalyticsUi.interactive,
            REP_ANALYTICS_PRIMARY_BTN_CLASS,
            'mt-auto w-full sm:w-fit',
          )}
        >
          Practice {meta.name.toLowerCase()}
          <ChevronRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
