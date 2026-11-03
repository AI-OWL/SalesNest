'use client';

import { useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { A_CARD_TITLE, A_META, AnalyticsInlineEmpty, IconWell } from '@/components/analytics/analyticsUi';
import { AnalyticsInfoTip } from '@/components/analytics/ui/ChartCard';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import { scoreVibe, skillMeta } from './repAnalyticsCopy';
import { REP_ANALYTICS_CARD_SURFACE, repAnalyticsUi } from './repAnalyticsUi';

export const repAnalyticsCardSurface = REP_ANALYTICS_CARD_SURFACE;

function clampScore(score: number): number {
  return Math.min(100, Math.max(0, score));
}

export function scoreBarFillColor(score: number): string {
  if (score < 65) return 'var(--a)';
  return 'var(--blue)';
}

export function scoreBarTone(score: number): string {
  if (score < 65) return 'bg-[color:var(--a)]';
  return 'bg-[color:var(--blue)]';
}

export function scoreTextTone(score: number): string {
  if (score < 65) return 'text-amber-700 dark:text-amber-300';
  return 'text-emerald-600 dark:text-emerald-400';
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
  icon,
  title,
  subtitle,
  info,
  iconShell = WORKSPACE_KPI_ICON_SHELL.neutral,
  action,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  info?: string;
  iconShell?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex items-start justify-between gap-4">
      <div className="flex min-w-0 items-start gap-3">
        <IconWell icon={icon} shell={iconShell} />
        <div className="min-w-0 pt-0.5">
          <h2 className={cn(A_CARD_TITLE, 'flex min-w-0 items-center gap-1')}>
            <span className="min-w-0 truncate">{title}</span>
            {info ? <AnalyticsInfoTip title={title} meaning={info} /> : null}
          </h2>
          {subtitle ? <p className={cn('mt-0.5', A_META)}>{subtitle}</p> : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function RepAnalyticsEmptyState({
  message,
  hint,
}: {
  message: string;
  hint?: string;
}) {
  return (
    <div className="flex min-h-[8rem] items-center justify-center rounded-lg border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-4 py-8">
      <AnalyticsInlineEmpty title={message} hint={hint} />
    </div>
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
            ? 'bg-[color:var(--s3)]'
            : 'hover:bg-[color:var(--s2)]/40'),
      )}
    >
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-sn-xs">
          <span className="min-w-0 truncate font-medium text-[color:var(--t1)]">{label}</span>
          <span className="flex shrink-0 items-center gap-2">
            <span className={cn('text-sn-xs font-semibold', vibe.className)}>{vibe.label}</span>
            <span className={cn('font-bold tabular-nums', scoreTextTone(score))}>{score}</span>
          </span>
        </div>
        <RepScoreBar score={score} />
      </div>
      {expandFix && open && meta ? (
        <p className="mt-2 text-sn-xs leading-snug text-[color:var(--t2)]">
          <span className="font-semibold text-[color:var(--t1)]">Try this: </span>
          {meta.fix}
        </p>
      ) : null}
    </button>
  );
}
