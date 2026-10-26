'use client';

import type { LucideIcon } from 'lucide-react';

import { AdminDenseKpi } from '@/components/analytics/ui/AdminDenseKpi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { Reveal } from '@/components/analytics/ui/Reveal';
import { MOTION, staggerDelay } from '@/components/analytics/ui/motion';
import { cn } from '@/lib/utils';

export type WorkspaceKpiMetric = {
  title: string;
  value: string;
  caption?: string;
  icon: LucideIcon;
  iconShell?: string;
  delta?: number | null;
  deltaSuffix?: string;
  invertDelta?: boolean;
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

/** Workspace analytics KPI strip — same tiles as overview (Enrolled reps, Practice sessions, …). */
export function WorkspaceKpiMetricStrip({ metrics }: { metrics: WorkspaceKpiMetric[] }) {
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
