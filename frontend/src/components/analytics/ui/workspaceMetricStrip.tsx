'use client';

import type { LucideIcon } from 'lucide-react';

import { AdminDenseKpi } from '@/components/analytics/ui/AdminDenseKpi';
import { WorkspaceKpiStatisticCard, type WorkspaceKpiStatisticTone } from '@/components/ui/statistics-card-1';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { Reveal } from '@/components/analytics/ui/Reveal';
import { MOTION, staggerDelay } from '@/components/analytics/ui/motion';
import { cn } from '@/lib/utils';

import type { MetricExplain } from '@/components/ui/metric-detail-panel';

export type WorkspaceKpiMetric = {
  title: string;
  value: string;
  caption?: string;
  icon: LucideIcon;
  iconShell?: string;
  /** One sentence for the (i) next to the title, same as admin KPI cards. */
  info?: string;
  explain?: MetricExplain;
  delta?: number | null;
  deltaSuffix?: string;
  invertDelta?: boolean;
  /** Values over time, oldest first — `card` variant draws a trend line like the admin KPI cards. */
  trend?: number[];
  /** 0–100 fill bar when there is no real history (do not pass a flat two-point trend). */
  progress?: number;
  loading?: boolean;
  onClick?: () => void;
  active?: boolean;
};

const DEFAULT_SHELLS = [
  WORKSPACE_KPI_ICON_SHELL.sky,
  WORKSPACE_KPI_ICON_SHELL.blue,
  WORKSPACE_KPI_ICON_SHELL.emerald,
  WORKSPACE_KPI_ICON_SHELL.amber,
  WORKSPACE_KPI_ICON_SHELL.orange,
  WORKSPACE_KPI_ICON_SHELL.violet,
];

/** Responsive grid for analytics KPI rows (overview suite + section strips). */
export function analyticsKpiGridClass(count: number): string {
  const base =
    'grid w-full auto-rows-fr grid-cols-1 items-stretch gap-3 sm:grid-cols-2 sm:gap-4 [&>*]:h-full [&>*]:min-w-0 [&>*]:w-full';
  if (count >= 5) return cn(base, 'lg:grid-cols-3 xl:grid-cols-5');
  if (count === 3) return cn(base, 'lg:grid-cols-3');
  if (count === 2) return cn(base, 'sm:max-w-2xl sm:grid-cols-2');
  return cn(base, 'lg:grid-cols-4');
}

function trendTone(m: WorkspaceKpiMetric): WorkspaceKpiStatisticTone {
  const pts = (m.trend ?? []).filter((v) => Number.isFinite(v));
  if (pts.length < 2) return 'neutral';
  const change = pts[pts.length - 1]! - pts[0]!;
  if (change === 0) return 'neutral';
  const good = m.invertDelta ? change < 0 : change > 0;
  return good ? 'up' : 'down';
}

function cardDelta(m: WorkspaceKpiMetric): { display?: string; tone: WorkspaceKpiStatisticTone } {
  if (m.delta == null || !Number.isFinite(m.delta)) return { tone: trendTone(m) };
  const rounded = Math.round(m.delta * 10) / 10;
  const display = `${rounded > 0 ? '+' : ''}${rounded}${m.deltaSuffix ?? ''}`;
  if (rounded === 0) return { display, tone: 'neutral' };
  const good = m.invertDelta ? rounded < 0 : rounded > 0;
  return { display, tone: good ? 'up' : 'down' };
}

/**
 * Workspace analytics KPI strip. `variant="card"` renders the admin overview
 * Key metrics card; `dense` keeps the compact analytics tile.
 */
export function WorkspaceKpiMetricStrip({
  metrics,
  variant = 'dense',
  caption,
  cardDensity = 'default',
}: {
  metrics: WorkspaceKpiMetric[];
  variant?: 'dense' | 'card';
  caption?: string;
  /** `card` variant only — owner strips use compact to match admin overview row height. */
  cardDensity?: 'default' | 'compact';
}) {
  if (variant === 'card') {
    const compactCards = cardDensity === 'compact';
    return (
      <section aria-label="Key metrics" className="w-full min-w-0 shrink-0">
        {caption ? (
          <p className="mb-2.5 text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">{caption}</p>
        ) : null}
        <div
          className={cn(
            'grid grid-cols-1 items-stretch sm:grid-cols-2',
            compactCards ? 'gap-3 sm:gap-4' : 'gap-4 sm:gap-5',
            metrics.length === 3 ? 'lg:grid-cols-3' : metrics.length >= 5 ? 'lg:grid-cols-3 xl:grid-cols-5' : 'xl:grid-cols-4',
          )}
        >
          {metrics.map((m, i) => {
            const { display, tone } = cardDelta(m);
            return (
              <WorkspaceKpiStatisticCard
                key={m.title}
                density={cardDensity}
                title={m.title}
                valueDisplay={m.value}
                deltaDisplay={display}
                tone={tone}
                priorDisplay={m.caption}
                trend={m.trend}
                progress={m.progress}
                explain={m.explain ?? (m.info ? { meaning: m.info } : undefined)}
                headerIcon={m.icon}
                headerIconShellClassName={m.iconShell ?? DEFAULT_SHELLS[i % DEFAULT_SHELLS.length]}
                onClick={m.onClick}
                selected={m.active}
                loading={m.loading}
                motionDelayMs={70 + i * 75}
              />
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Key metrics" className="w-full min-w-0">
      <div className={analyticsKpiGridClass(metrics.length)}>
        {metrics.map((m, i) => (
          <Reveal key={m.title} delay={staggerDelay(MOTION.delayKpi, i, MOTION.staggerKpi)} stretch>
            <AdminDenseKpi
              label={m.title}
              value={m.value}
              caption={m.caption}
              hint={m.caption}
              delta={m.delta}
              deltaSuffix={m.deltaSuffix}
              invertDelta={m.invertDelta}
              icon={m.icon}
              iconShell={m.iconShell ?? DEFAULT_SHELLS[i % DEFAULT_SHELLS.length]}
              active={m.active}
              onClick={m.onClick}
            />
          </Reveal>
        ))}
      </div>
    </section>
  );
}
