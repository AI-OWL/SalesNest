'use client';

import type { LucideIcon } from 'lucide-react';
import { Activity, GraduationCap, PieChart, Users } from 'lucide-react';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import type { CommandCenterResponse, TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';

export type KpiRange = '7d' | '30d' | '90d';

export interface KPIData {
  enrolled: number;
  avg_completion: number;
  sessions_week: number;
  graduated: number;
  deltas: {
    enrolled: number | null;
    completion: number | null;
    sessions: number | null;
    graduated: number | null;
  };
}

type CardDef = {
  label: string;
  valueKey: keyof Pick<KPIData, 'enrolled' | 'avg_completion' | 'sessions_week' | 'graduated'>;
  deltaKey: keyof KPIData['deltas'];
  unit: string | null;
  deltaAsPercent: boolean;
  headerIcon: LucideIcon;
  /** Ring color only; outer shell already applies `ring-1 ring-inset`. */
  headerIconShellClassName: string;
};

const CARDS: CardDef[] = [
  {
    label: 'Enrolled reps',
    valueKey: 'enrolled',
    deltaKey: 'enrolled',
    unit: null,
    deltaAsPercent: false,
    headerIcon: Users,
    headerIconShellClassName: 'bg-sky-500/10 text-sky-400 ring-sky-500/25',
  },
  {
    label: 'Avg completion',
    valueKey: 'avg_completion',
    deltaKey: 'completion',
    unit: '%',
    deltaAsPercent: true,
    headerIcon: PieChart,
    headerIconShellClassName: 'bg-violet-500/10 text-violet-300 ring-violet-500/25',
  },
  {
    label: 'Sessions / week',
    valueKey: 'sessions_week',
    deltaKey: 'sessions',
    unit: null,
    deltaAsPercent: false,
    headerIcon: Activity,
    headerIconShellClassName: 'bg-orange-500/10 text-orange-300 ring-orange-400/30',
  },
  {
    label: 'Graduated',
    valueKey: 'graduated',
    deltaKey: 'graduated',
    unit: null,
    deltaAsPercent: false,
    headerIcon: GraduationCap,
    headerIconShellClassName: 'bg-yellow-500/10 text-yellow-200 ring-yellow-400/35',
  },
];

const KPI_NO_DATA = 'No data yet';

function formatDelta(
  n: number | null | undefined,
  asPercent: boolean,
): { text: string; tone: 'up' | 'down' | 'neutral' } {
  if (n == null || Number.isNaN(n)) return { text: KPI_NO_DATA, tone: 'neutral' };
  if (n === 0) return { text: KPI_NO_DATA, tone: 'neutral' };
  const up = n > 0;
  const abs = Math.abs(n);
  const body = Number.isInteger(abs) ? String(abs) : abs.toFixed(1);
  const pct = asPercent ? '%' : '';
  const sign = up ? '+' : '\u2212';
  return { text: `${sign}${body}${pct}`, tone: up ? 'up' : 'down' };
}

function comparisonLeadFromContext(context: string): string {
  const t = context.trim();
  if (/^vs\s+/i.test(t)) return t.replace(/^vs\s+/i, '').trim();
  return t || 'prior period';
}

function deltaContextForRange(range: KpiRange, card: CardDef): string {
  if (card.deltaKey === 'sessions') {
    if (range === '7d') return 'vs prior week';
    if (range === '90d') return 'vs prior 90 days';
    return 'vs last week';
  }
  if (range === '7d') return 'vs prior week';
  if (range === '90d') return 'vs prior quarter';
  return 'vs last month';
}

function formatKpiValueDisplay(value: number, unit: string | null): string {
  if (unit === '%') return `${value}${unit}`;
  return value.toLocaleString();
}

function formatKpiPriorDisplay(
  value: number,
  rawDelta: number | null,
  unit: string | null,
  deltaAsPercent: boolean,
  valueKey: CardDef['valueKey'],
): string {
  if (rawDelta == null || Number.isNaN(rawDelta)) return KPI_NO_DATA;
  const prior = value - rawDelta;
  if (valueKey === 'avg_completion') return `${Math.round(Math.max(0, Math.min(100, prior)))}%`;
  if (deltaAsPercent || unit === '%') return `${Math.round(Math.max(0, prior))}%`;
  return Math.round(Math.max(0, prior)).toLocaleString();
}

export type KPICardsProps = {
  range: KpiRange;
  dashboard: EnhancedDashboardData;
  cc: CommandCenterResponse;
  teamAnalytics: TeamAnalyticsLite;
};

function deriveCompletionDelta(teamAnalytics: TeamAnalyticsLite): number | null {
  const series = teamAnalytics?.completion_over_time ?? [];
  if (series.length < 2) return null;
  const first = series[0]?.completion_pct;
  const last = series[series.length - 1]?.completion_pct;
  if (typeof first !== 'number' || typeof last !== 'number') return null;
  return Math.round((last - first) * 10) / 10;
}

export function KPICards({ range, dashboard, cc, teamAnalytics }: KPICardsProps) {
  const kpi: KPIData = {
    enrolled: Math.max(0, cc.metrics.active_reps || dashboard.team_stats.in_progress || 0),
    avg_completion: Math.max(0, Math.round(dashboard.team_stats.avg_progress_percent || cc.metrics.sim_mastery_pct || 0)),
    sessions_week: Math.max(0, cc.sessions_this_week || 0),
    graduated: Math.max(0, dashboard.team_stats.graduated || 0),
    deltas: {
      enrolled: cc.metrics.active_reps_delta ?? null,
      completion: deriveCompletionDelta(teamAnalytics),
      sessions: null,
      graduated: null,
    },
  };

  return (
    <section
      aria-label="Key metrics"
      className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4"
    >
      {CARDS.map((card, index) => {
        const raw = kpi.deltas[card.deltaKey];
        const { text, tone } = formatDelta(raw, card.deltaAsPercent);
        const value = kpi[card.valueKey];
        return (
          <WorkspaceKpiStatisticCard
            key={card.label}
            title={card.label}
            valueDisplay={formatKpiValueDisplay(value, card.unit)}
            deltaDisplay={text}
            tone={tone}
            comparisonLead={comparisonLeadFromContext(deltaContextForRange(range, card))}
            priorDisplay={formatKpiPriorDisplay(value, raw, card.unit, card.deltaAsPercent, card.valueKey)}
            motionDelayMs={index * 55}
            headerIcon={card.headerIcon}
            headerIconShellClassName={card.headerIconShellClassName}
          />
        );
      })}
    </section>
  );
}
