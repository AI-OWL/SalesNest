'use client';

import type { LucideIcon } from 'lucide-react';
import { BarChart2 } from 'lucide-react';

import { accentFromIconShell } from '@/components/analytics/analyticsAccent';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  WorkspaceKpiStatisticCard,
  type WorkspaceKpiStatisticTone,
} from '@/components/ui/statistics-card-1';

function metricDeltaTone(
  delta: number | null | undefined,
  invert?: boolean,
): WorkspaceKpiStatisticTone {
  if (delta == null || Number.isNaN(delta) || delta === 0) return 'neutral';
  const up = delta > 0;
  const good = invert ? !up : up;
  return good ? 'up' : 'down';
}

function formatMetricDelta(delta: number | null | undefined, suffix = ''): string | undefined {
  if (delta == null || Number.isNaN(delta)) return undefined;
  if (delta === 0) return `0${suffix}`;
  return `${delta > 0 ? '+' : ''}${delta}${suffix}`;
}

export function AdminDenseKpi({
  label,
  value,
  caption,
  captionWrap: _captionWrap,
  delta,
  deltaSuffix,
  invertDelta,
  spark: _spark,
  sparkStroke: _sparkStroke,
  active,
  onClick,
  hint,
  icon,
  iconShell,
}: {
  label: string;
  value: string;
  caption?: string;
  captionWrap?: boolean;
  delta?: number | null;
  deltaSuffix?: string;
  invertDelta?: boolean;
  spark?: Array<number | null | undefined>;
  sparkStroke?: string;
  active?: boolean;
  onClick?: () => void;
  hint?: string;
  icon?: LucideIcon;
  iconShell?: string;
}) {
  return (
    <WorkspaceKpiStatisticCard
      title={label}
      valueDisplay={value}
      deltaDisplay={formatMetricDelta(delta, deltaSuffix)}
      tone={metricDeltaTone(delta, invertDelta)}
      priorDisplay={caption ?? hint ?? ''}
      priorMuted
      headerIcon={icon ?? BarChart2}
      headerIconShellClassName={iconShell ?? WORKSPACE_KPI_ICON_SHELL.neutral}
      accent={accentFromIconShell(iconShell)}
      selected={active}
      onClick={onClick}
      ariaLabel={hint ? `${label}: ${value}. ${hint}` : `${label}: ${value}`}
    />
  );
}
