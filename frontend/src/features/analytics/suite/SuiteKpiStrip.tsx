'use client';

import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  BookOpen,
  GraduationCap,
  Target,
  Users,
  Zap,
} from 'lucide-react';

import { analyticsKpiGridClass } from '@/components/analytics/ui/workspaceMetricStrip';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { cn } from '@/lib/utils';

export type SuiteKpi = {
  label: string;
  value: string;
  delta?: number | null;
  hint?: string;
  icon?: LucideIcon;
  iconShell?: string;
};

const DEFAULT_ICONS: LucideIcon[] = [Users, Zap, Target, AlertTriangle, GraduationCap, BookOpen];
const DEFAULT_SHELLS = [
  WORKSPACE_KPI_ICON_SHELL.sky,
  WORKSPACE_KPI_ICON_SHELL.blue,
  WORKSPACE_KPI_ICON_SHELL.emerald,
  WORKSPACE_KPI_ICON_SHELL.amber,
  WORKSPACE_KPI_ICON_SHELL.orange,
  WORKSPACE_KPI_ICON_SHELL.yellow,
];

function deltaDisplay(delta: number | null | undefined): string | undefined {
  if (delta == null || !Number.isFinite(delta)) return undefined;
  if (delta === 0) return '0%';
  const rounded = Math.round(delta * 10) / 10;
  return `${rounded > 0 ? '+' : ''}${rounded}%`;
}

function deltaTone(delta: number | null | undefined): 'up' | 'down' | 'neutral' {
  if (delta == null || !Number.isFinite(delta) || delta === 0) return 'neutral';
  return delta > 0 ? 'up' : 'down';
}

export function SuiteKpiStrip({
  items,
  loading,
  className,
}: {
  items: SuiteKpi[];
  loading?: boolean;
  className?: string;
}) {
  if (loading) {
    return (
      <div
        className={cn(analyticsKpiGridClass(4), className)}
        aria-busy="true"
        aria-label="Loading metrics"
      >
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-[7.5rem] animate-pulse rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] dark:bg-[color:var(--s3)]"
          />
        ))}
      </div>
    );
  }

  return (
    <div className={cn(analyticsKpiGridClass(items.length), className)}>
      {items.map((item, i) => {
        const Icon = item.icon ?? DEFAULT_ICONS[i % DEFAULT_ICONS.length]!;
        const shell = item.iconShell ?? DEFAULT_SHELLS[i % DEFAULT_SHELLS.length]!;
        return (
          <WorkspaceKpiStatisticCard
            key={item.label}
            title={item.label}
            valueDisplay={item.value}
            deltaDisplay={deltaDisplay(item.delta)}
            tone={deltaTone(item.delta)}
            priorDisplay={item.hint ?? ''}
            headerIcon={Icon}
            headerIconShellClassName={shell}
            motionDelayMs={i * 40}
          />
        );
      })}
    </div>
  );
}
