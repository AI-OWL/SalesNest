'use client';

import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Check, Info, type LucideIcon } from 'lucide-react';
import { MetricDetailPanel, type MetricExplain } from '@/components/ui/metric-detail-panel';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export const OVERVIEW_KPI_TILE_SURFACE =
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[0_1px_2px_rgba(15,23,42,0.06),0_0_0_1px_rgba(15,23,42,0.04)] dark:border-[color:rgba(255,255,255,0.12)] dark:bg-[color:var(--s3)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.28)]';

export const OVERVIEW_KPI_MIN_H = 'min-h-[132px]';

export type OverviewKpiTone = 'up' | 'down' | 'neutral';

export function overviewKpiBarHeights(trend: number[] | undefined): number[] {
  const fallback = [12, 16, 14, 18, 22];
  if (!trend?.length) return fallback;
  const slice = [...trend.slice(-5)];
  while (slice.length < 5) {
    slice.unshift(slice[0] ?? 50);
  }
  const min = Math.min(...slice);
  const max = Math.max(...slice);
  const span = max - min || 1;
  return slice.map((v) => 8 + ((v - min) / span) * 20);
}

export function OverviewKpiInfoTip({ title, meaning }: { title: string; meaning: string }) {
  const [open, setOpen] = useState(false);
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipTrigger asChild>
          <button
            type="button"
            // Radix closes tooltips on click; keep it open so touch users can read it.
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOpen(true);
            }}
            className="inline-flex size-4 shrink-0 items-center justify-center rounded-full text-[color:var(--t3)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35"
            aria-label={`About ${title}`}
          >
            <Info className="size-3.5" strokeWidth={2} aria-hidden />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[220px] px-2.5 py-1.5">
          <p className="text-xs leading-snug text-popover-foreground">{meaning}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function OverviewKpiDeltaPill({
  tone,
  deltaDisplay,
}: {
  tone: OverviewKpiTone;
  deltaDisplay: string;
}) {
  const up = tone === 'up';
  const neutral = tone === 'neutral';
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-sn-xs font-semibold leading-none tabular-nums ring-1 ring-inset',
        neutral && 'bg-[color:var(--s4)] text-[color:var(--t1)] ring-[color:var(--line2)]',
        up && 'bg-[color:var(--gt)] text-[color:var(--g)] ring-[color:var(--gb)]',
        !neutral && !up &&
          'bg-[color:var(--rt)] text-[color:var(--r)] ring-[color:color-mix(in_oklab,var(--r)_30%,transparent)]',
      )}
    >
      {!neutral ? (
        up ? (
          <ArrowUp className="size-3.5 shrink-0 opacity-95" strokeWidth={2.5} aria-hidden />
        ) : (
          <ArrowDown className="size-3.5 shrink-0 opacity-95" strokeWidth={2.5} aria-hidden />
        )
      ) : null}
      {deltaDisplay}
    </span>
  );
}

export function OverviewKpiGoalTicks({ filled }: { filled: number }) {
  const total = 5;
  const n = Math.min(total, Math.max(0, filled));
  return (
    <div className="flex h-7 items-end gap-1" aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn(
            'w-1 rounded-full',
            i < n ? 'h-4 bg-[color:var(--blue)]' : 'h-2.5 bg-[color:var(--s4)]',
          )}
        />
      ))}
    </div>
  );
}

export function OverviewKpiScoreBars({ heights }: { heights: number[] }) {
  const hs = heights.length === 5 ? heights : [12, 16, 14, 18, 22];
  return (
    <div className="flex h-7 w-[3.25rem] items-end justify-between gap-0.5" aria-hidden>
      {hs.map((h, i) => (
        <span
          key={i}
          className={cn(
            'min-w-0 flex-1 rounded-t-sm',
            i === hs.length - 1
              ? 'bg-[color:var(--blue)]'
              : 'bg-[color:color-mix(in_oklab,var(--blue)_24%,var(--s4))]',
          )}
          style={{ height: `${h}px` }}
        />
      ))}
    </div>
  );
}

export function OverviewKpiProgressTrack({ pct }: { pct: number }) {
  const w = Math.min(100, Math.max(0, pct));
  return (
    <div className="w-16 shrink-0" aria-hidden>
      <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s4)]">
        <div
          className={cn('h-full rounded-full', w > 0 ? 'bg-[color:var(--blue)]' : 'bg-[color:var(--s4)]')}
          style={{ width: `${w}%` }}
        />
      </div>
    </div>
  );
}

export function OverviewKpiAttentionVisual({
  preview,
}: {
  preview: { initials: string }[];
}) {
  if (!preview.length) {
    return (
      <div
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--gt)] text-[color:var(--g)] ring-1 ring-inset ring-[color:var(--gb)]"
        aria-hidden
      >
        <Check className="size-4" strokeWidth={2.5} />
      </div>
    );
  }
  return (
    <div className="flex shrink-0 -space-x-2" aria-hidden>
      {preview.slice(0, 3).map((row, i) => (
        <span
          key={`${row.initials}-${i}`}
          className="flex size-7 items-center justify-center rounded-full border-2 border-[color:var(--s1)] bg-[color:var(--s3)] text-[10px] font-bold text-[color:var(--t1)]"
        >
          {row.initials}
        </span>
      ))}
    </div>
  );
}

export type OverviewWeekGlanceCardProps = {
  title: string;
  explain: MetricExplain;
  headerIcon: LucideIcon;
  headerIconShellClassName: string;
  loading?: boolean;
  valueAriaLabel: string;
  valueMain: string;
  valueSuffix?: string;
  caption: string;
  deltaDisplay?: string;
  tone?: OverviewKpiTone;
  valueClassName?: string;
  className?: string;
  onClick?: () => void;
  ariaLabel?: string;
  visual: ReactNode;
};

export function OverviewWeekGlanceCard({
  title,
  explain,
  headerIcon: HeaderIcon,
  headerIconShellClassName,
  loading = false,
  valueAriaLabel,
  valueMain,
  valueSuffix,
  caption,
  deltaDisplay,
  tone = 'neutral',
  valueClassName,
  className,
  onClick,
  ariaLabel,
  visual,
}: OverviewWeekGlanceCardProps) {
  const [detailOpen, setDetailOpen] = useState(false);
  const showDelta = Boolean(deltaDisplay?.trim());
  const openDetail = onClick ?? (() => setDetailOpen(true));
  const interactive = Boolean(onClick ?? explain);

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!interactive || loading) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openDetail();
    }
  };

  if (loading) {
    return (
      <div
        className={cn(
          'flex flex-col justify-between gap-2 p-4',
          OVERVIEW_KPI_MIN_H,
          OVERVIEW_KPI_TILE_SURFACE,
          className,
        )}
        aria-busy="true"
      >
        <div className="flex items-start justify-between gap-3">
          <span className="h-3.5 w-28 rounded bg-[color:var(--s4)] opacity-70" />
          <span className="size-9 rounded-xl bg-[color:var(--s4)] opacity-70" />
        </div>
        <span className="h-9 w-20 rounded bg-[color:var(--s4)] opacity-70" />
        <span className="h-3 w-28 rounded bg-[color:var(--s4)] opacity-70" />
      </div>
    );
  }

  return (
    <>
      <article
        role={interactive ? 'button' : undefined}
        tabIndex={interactive ? 0 : undefined}
        aria-label={
          interactive ? (ariaLabel ?? `${title}: ${valueAriaLabel}. Open details`) : undefined
        }
        onClick={interactive ? openDetail : undefined}
        onKeyDown={interactive ? handleKeyDown : undefined}
        className={cn(
          'isolate flex h-full min-w-0 flex-col overflow-hidden [hyphens:none]',
          OVERVIEW_KPI_MIN_H,
          OVERVIEW_KPI_TILE_SURFACE,
          interactive &&
            'cursor-pointer hover:border-[color:rgba(16,24,40,0.16)] hover:shadow-[0_4px_14px_rgba(16,24,40,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-1 focus-visible:ring-offset-[color:var(--bg)]',
          className,
        )}
      >
        <div className="flex h-full min-w-0 flex-col gap-2 p-4">
          <div className="flex items-start justify-between gap-3">
            <h3 className="flex min-w-0 flex-1 items-center gap-1 text-sn-sm font-medium leading-snug text-[color:var(--t1)]">
              <span className="min-w-0 truncate">{title}</span>
              <OverviewKpiInfoTip title={title} meaning={explain.meaning} />
            </h3>
            <div
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
                headerIconShellClassName,
              )}
              aria-hidden
            >
              <HeaderIcon className="size-[18px]" strokeWidth={2} />
            </div>
          </div>

          <div className="mt-auto flex flex-col gap-1">
            <div className="flex items-end justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-1">
                <span
                  aria-label={valueAriaLabel}
                  className={cn(
                    'text-[clamp(1.65rem,3vw,2rem)] font-semibold leading-[1.2] tracking-[-0.02em] text-[color:var(--t1)] tabular-nums',
                    valueClassName,
                  )}
                >
                  {valueMain}
                </span>
                {valueSuffix ? (
                  <span className="text-sn-sm font-medium tabular-nums text-[color:var(--t3)]">
                    {valueSuffix}
                  </span>
                ) : null}
                {showDelta ? <OverviewKpiDeltaPill tone={tone} deltaDisplay={deltaDisplay!} /> : null}
              </div>
              {visual}
            </div>
            <p className="truncate text-sn-xs leading-snug text-[color:var(--t3)] tabular-nums">
              {caption}
            </p>
          </div>
        </div>
      </article>
      {explain && !onClick ? (
        <MetricDetailPanel
          open={detailOpen}
          onOpenChange={setDetailOpen}
          title={title}
          value={valueAriaLabel}
          deltaDisplay={showDelta ? deltaDisplay : undefined}
          tone={tone}
          explain={explain}
        />
      ) : null}
    </>
  );
}