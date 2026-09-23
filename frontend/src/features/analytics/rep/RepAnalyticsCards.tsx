'use client';

import { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { scoreVibe, skillMeta } from './repAnalyticsCopy';
import { REP_ANALYTICS_CARD_SURFACE, repAnalyticsUi } from './repAnalyticsUi';

export const repAnalyticsCardSurface = REP_ANALYTICS_CARD_SURFACE;

function clampScore(score: number): number {
  return Math.min(100, Math.max(0, score));
}

export function scoreBarFillColor(score: number): string {
  if (score >= 75) return '#34d399';
  if (score >= 65) return 'var(--blue)';
  if (score >= 50) return '#fbbf24';
  return 'color-mix(in oklab, var(--blue) 55%, #93c5fd)';
}

export function scoreBarTone(score: number): string {
  if (score >= 75) return 'bg-emerald-400';
  if (score >= 65) return 'bg-[color:var(--blue)]';
  if (score >= 50) return 'bg-amber-400';
  return 'bg-sky-400';
}

export function scoreTextTone(score: number): string {
  if (score >= 75) return 'text-emerald-600 dark:text-emerald-400';
  if (score >= 65) return 'text-[color:var(--blue)]';
  if (score >= 50) return 'text-amber-600 dark:text-amber-400';
  return 'text-[color:var(--t1)]';
}

/** Visible score bar — fill width matches score out of 100. */
export function RepScoreBar({
  score,
  className,
  barClassName,
}: {
  score: number;
  className?: string;
  barClassName?: string;
}) {
  const pct = clampScore(score);

  return (
    <div
      className={cn(
        'h-2 w-full overflow-hidden rounded-full bg-[color:var(--s4)] dark:bg-white/10',
        className,
      )}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn('h-full rounded-full transition-[width] duration-500 ease-out', barClassName)}
        style={{
          width: `${pct}%`,
          minWidth: pct > 0 ? 4 : 0,
          backgroundColor: scoreBarFillColor(score),
        }}
      />
    </div>
  );
}

export function RepAnalyticsCardHeader({
  icon: Icon,
  title,
  subtitle,
  iconClass,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  iconClass?: string;
}) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <div
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
          iconClass ?? 'bg-[color:var(--blue)]/12 text-[color:var(--blue)]',
        )}
      >
        <Icon className="size-[18px]" aria-hidden />
      </div>
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">{title}</h2>
        <p className="mt-1 text-[12px] leading-snug text-[color:var(--t2)]">{subtitle}</p>
      </div>
    </div>
  );
}

export function RepAnalyticsEmptyState({ message }: { message: string }) {
  return (
    <p className="py-6 text-center text-[12px] leading-relaxed text-[color:var(--t2)]">{message}</p>
  );
}

export function RepSkillScoreBar({
  label,
  score,
  skillKey,
  selected,
  onSelect,
  expandFix = false,
}: {
  label: string;
  score: number;
  skillKey?: string;
  selected?: boolean;
  onSelect?: () => void;
  /** When true, tap toggles an inline coaching tip (call dimensions style). */
  expandFix?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const meta = skillKey ? skillMeta(skillKey) : null;
  const vibe = scoreVibe(score);
  const interactive = Boolean(onSelect || expandFix);

  const handleClick = () => {
    if (onSelect) {
      onSelect();
      return;
    }
    if (expandFix) setOpen((o) => !o);
  };

  return (
    <button
      type="button"
      onClick={interactive ? handleClick : undefined}
      aria-pressed={onSelect ? selected : expandFix ? open : undefined}
      className={cn(
        'group w-full rounded-lg px-1 py-1 text-left transition-colors',
        interactive && repAnalyticsUi.interactive,
        interactive &&
          (selected
            ? 'bg-[color:var(--blue)]/[0.08]'
            : 'hover:bg-[color:var(--s2)]/40'),
      )}
    >
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[12px]">
          <span className="min-w-0 truncate font-medium text-[color:var(--t1)]">{label}</span>
          <span className="flex shrink-0 items-center gap-2">
            <span className={cn('text-[10px] font-semibold', vibe.className)}>{vibe.label}</span>
            <span className={cn('font-bold tabular-nums', scoreTextTone(score))}>{score}</span>
          </span>
        </div>
        <RepScoreBar score={score} />
      </div>
      {expandFix && open && meta ? (
        <p className="mt-2 text-[11px] leading-snug text-[color:var(--t2)]">
          <span className="font-semibold text-[color:var(--blue)]">Try this: </span>
          {meta.fix}
        </p>
      ) : null}
    </button>
  );
}
