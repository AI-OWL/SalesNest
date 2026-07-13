'use client';

import type { LucideIcon } from 'lucide-react';
import { Activity, GraduationCap, PieChart, Users } from 'lucide-react';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import type { CommandCenterResponse, TeamAnalyticsLite, WorkspaceKpiSnapshot } from '@/features/hatch-admin/types/commandCenterTypes';
import {
  analyticsRangeComparisonLead,
  analyticsRangeMetricsCaption,
  analyticsRangePeriodLabel,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';

export interface KPIData {
  enrolled: number;
  avg_completion: number;
  sessions: number;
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
  valueKey: keyof Pick<KPIData, 'enrolled' | 'avg_completion' | 'sessions' | 'graduated'>;
  deltaKey: keyof KPIData['deltas'];
  unit: string | null;
  deltaAsPercent: boolean;
  rangeScopedTitle: boolean;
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
    rangeScopedTitle: false,
    headerIcon: Users,
    headerIconShellClassName: WORKSPACE_KPI_ICON_SHELL.sky,
  },
  {
    label: 'Avg completion',
    valueKey: 'avg_completion',
    deltaKey: 'completion',
    unit: '%',
    deltaAsPercent: true,
    rangeScopedTitle: false,
    headerIcon: PieChart,
    headerIconShellClassName: WORKSPACE_KPI_ICON_SHELL.violet,
  },
  {
    label: 'Sessions',
    valueKey: 'sessions',
    deltaKey: 'sessions',
    unit: null,
    deltaAsPercent: false,
    rangeScopedTitle: true,
    headerIcon: Activity,
    headerIconShellClassName: WORKSPACE_KPI_ICON_SHELL.orange,
  },
  {
    label: 'Graduated',
    valueKey: 'graduated',
    deltaKey: 'graduated',
    unit: null,
    deltaAsPercent: false,
    rangeScopedTitle: false,
    headerIcon: GraduationCap,
    headerIconShellClassName: WORKSPACE_KPI_ICON_SHELL.yellow,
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
  dateRange: AnalyticsDateRange;
  dashboard: EnhancedDashboardData;
  cc: CommandCenterResponse;
  teamAnalytics: TeamAnalyticsLite;
};

export function resolveWorkspaceKpiData(
  dashboard: EnhancedDashboardData,
  cc: CommandCenterResponse,
  teamAnalytics: TeamAnalyticsLite,
): KPIData {
  return buildKpiFromTeamAnalytics(teamAnalytics) ?? buildLegacyKpi(dashboard, cc, teamAnalytics);
}

/** True when team analytics are loaded and at least one scoped KPI is non-zero. */
export function hasWorkspaceKpiData(
  _dashboard: EnhancedDashboardData,
  _cc: CommandCenterResponse,
  teamAnalytics: TeamAnalyticsLite,
  options?: { analyticsReady?: boolean },
): boolean {
  if (options?.analyticsReady !== true) return false;
  const scoped = teamAnalytics?.workspace_kpis;
  if (!scoped) return false;
  const kpi = kpiFromWorkspaceSnapshot(scoped);
  return kpi.enrolled > 0 || kpi.avg_completion > 0 || kpi.sessions > 0 || kpi.graduated > 0;
}

export function kpiFromWorkspaceSnapshot(scoped: WorkspaceKpiSnapshot): KPIData {
  return {
    enrolled: Math.max(0, scoped.enrolled),
    avg_completion: Math.max(0, Math.round(scoped.avg_completion)),
    sessions: Math.max(0, scoped.sessions),
    graduated: Math.max(0, scoped.graduated),
    deltas: {
      enrolled: scoped.enrolled_delta,
      completion: scoped.avg_completion_delta,
      sessions: scoped.sessions_delta,
      graduated: scoped.graduated_delta,
    },
  };
}

function buildKpiFromTeamAnalytics(teamAnalytics: TeamAnalyticsLite): KPIData | null {
  const scoped = teamAnalytics?.workspace_kpis;
  if (!scoped) return null;
  return kpiFromWorkspaceSnapshot(scoped);
}

function buildLegacyKpi(
  dashboard: EnhancedDashboardData,
  cc: CommandCenterResponse,
  teamAnalytics: TeamAnalyticsLite,
): KPIData {
  const series = teamAnalytics?.completion_over_time ?? [];
  let completionDelta: number | null = null;
  if (series.length >= 2) {
    const first = series[0]?.completion_pct;
    const last = series[series.length - 1]?.completion_pct;
    if (typeof first === 'number' && typeof last === 'number') {
      completionDelta = Math.round((last - first) * 10) / 10;
    }
  }

  return {
    enrolled: Math.max(0, cc.metrics.active_reps || dashboard.team_stats.in_progress || 0),
    avg_completion: Math.max(
      0,
      Math.round(dashboard.team_stats.avg_progress_percent || cc.metrics.sim_mastery_pct || 0),
    ),
    sessions: Math.max(0, cc.sessions_this_week || 0),
    graduated: Math.max(0, dashboard.team_stats.graduated || 0),
    deltas: {
      enrolled: cc.metrics.active_reps_delta ?? null,
      completion: completionDelta,
      sessions: null,
      graduated: null,
    },
  };
}

function cardTitle(base: string, range: AnalyticsDateRange, rangeScoped: boolean): string {
  if (!rangeScoped) return base;
  const period = analyticsRangePeriodLabel(range);
  if (period === 'Today') return `${base} · today`;
  return `${base} · ${period}`;
}

export type KpiMetricsStripProps = {
  dateRange: AnalyticsDateRange;
  kpi: KPIData;
  /** When true, the Sessions card title includes the selected range label. */
  rangeScoped?: boolean;
};

export function KpiMetricsStrip({ dateRange, kpi, rangeScoped = true }: KpiMetricsStripProps) {
  const comparisonLead = analyticsRangeComparisonLead(dateRange);
  const metricsCaption = analyticsRangeMetricsCaption(dateRange);

  return (
    <section aria-label="Key metrics" className="shrink-0">
      <p className="mb-2.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
        Key metrics · {metricsCaption}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {CARDS.map((card, index) => {
          const raw = kpi.deltas[card.deltaKey];
          const { text, tone } = formatDelta(raw, card.deltaAsPercent);
          const value = kpi[card.valueKey];
          return (
            <WorkspaceKpiStatisticCard
              key={card.label}
              title={cardTitle(card.label, dateRange, rangeScoped && card.rangeScopedTitle)}
              valueDisplay={formatKpiValueDisplay(value, card.unit)}
              deltaDisplay={text}
              tone={tone}
              comparisonLead={comparisonLead}
              priorDisplay={formatKpiPriorDisplay(value, raw, card.unit, card.deltaAsPercent, card.valueKey)}
              motionDelayMs={index * 55}
              headerIcon={card.headerIcon}
              headerIconShellClassName={card.headerIconShellClassName}
            />
          );
        })}
      </div>
    </section>
  );
}

export function KPICards({ dateRange, dashboard, cc, teamAnalytics }: KPICardsProps) {
  const rangeScoped = Boolean(teamAnalytics?.workspace_kpis);
  const kpi = resolveWorkspaceKpiData(dashboard, cc, teamAnalytics);

  return <KpiMetricsStrip dateRange={dateRange} kpi={kpi} rangeScoped={rangeScoped} />;
}
