'use client';

import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Activity, GraduationCap, PieChart, Users } from 'lucide-react';
import { RoleKpiDrilldown } from '@/components/analytics/RoleKpiDrilldown';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import {
  audienceFromRole,
  buildReadinessPanel,
  getComparisonText,
  getRiskFallback,
  firstName,
  peopleFromWorkspace,
  READINESS_TARGET_PCT,
  wording,
  type RoleKpiPanelModel,
} from '@/lib/wording';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import type { CommandCenterResponse, TeamAnalyticsLite, WorkspaceKpiSnapshot } from '@/features/hatch-admin/types/commandCenterTypes';
import {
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

/**
 * Sessions KPI label note:
 * Backend `_compute_workspace_kpis` sums module-progress activity
 * (`_count_practice_sessions_in_window`) plus voice `TrainingSession` rows
 * (`_count_voice_sessions_in_window`). That mix is not purely "AI roleplays" or
 * "training attempts", so we use "Practice sessions" as the closest umbrella.
 */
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
    label: 'Average completion',
    valueKey: 'avg_completion',
    deltaKey: 'completion',
    unit: '%',
    deltaAsPercent: true,
    rangeScopedTitle: false,
    headerIcon: PieChart,
    headerIconShellClassName: WORKSPACE_KPI_ICON_SHELL.violet,
  },
  {
    label: 'Practice sessions',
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

function cardLabel(
  valueKey: CardDef['valueKey'],
  audience: ReturnType<typeof audienceFromRole>,
): string {
  if (audience === 'owner') {
    if (valueKey === 'avg_completion') return 'Location readiness';
    if (valueKey === 'enrolled') return 'Reps at this location';
    if (valueKey === 'graduated') return 'Finished Hatch';
    return 'Practice sessions';
  }
  if (audience === 'company') {
    if (valueKey === 'avg_completion') return wording.company.screens.revenue;
    if (valueKey === 'enrolled') return 'Reps in the sample';
    if (valueKey === 'graduated') return 'Finished Hatch';
    return 'Practice sessions';
  }
  if (valueKey === 'avg_completion') return wording.manager.screens.hatch.teamReadiness;
  if (valueKey === 'enrolled') return wording.manager.screens.hatch.enrolled;
  if (valueKey === 'graduated') return wording.manager.screens.hatch.graduated;
  return wording.manager.screens.hatch.sessions;
}

function formatKpiValueDisplay(value: number, unit: string | null): string {
  if (unit === '%') return `${value}${unit}`;
  return value.toLocaleString();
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
  /** When true, the Practice sessions card title includes the selected range label. */
  rangeScoped?: boolean;
};

export function KpiMetricsStrip({
  dateRange,
  kpi,
  rangeScoped = true,
  dashboard,
  teamAnalytics,
}: KpiMetricsStripProps & {
  dashboard?: EnhancedDashboardData;
  teamAnalytics?: TeamAnalyticsLite;
}) {
  const role = useAuthRole();
  const audience = audienceFromRole(role);
  const metricsCaption = analyticsRangeMetricsCaption(dateRange);
  const [selectedKey, setSelectedKey] = useState<CardDef['valueKey'] | null>(null);
  const people = peopleFromWorkspace({ heatmap: teamAnalytics?.heatmap ?? [] });
  const risk = getRiskFallback(people);
  const selectedCard = CARDS.find((card) => card.valueKey === selectedKey) ?? null;
  const panel: RoleKpiPanelModel | null = selectedCard
    ? buildReadinessPanel({
        audience,
        title: cardTitle(cardLabel(selectedCard.valueKey, audience), dateRange, rangeScoped && selectedCard.rangeScopedTitle),
        current: kpi[selectedCard.valueKey],
        delta: kpi.deltas[selectedCard.deltaKey],
        target: selectedCard.unit === '%' ? READINESS_TARGET_PCT : null,
        people,
        unit: selectedCard.unit === '%' ? '%' : '',
      })
    : null;

  const stripLabel =
    audience === 'manager'
      ? wording.manager.screens.analytics.defaultView
      : audience === 'company'
        ? wording.company.screens.revenue
        : audience === 'owner'
          ? 'Riskiest signals'
          : 'Key metrics';

  return (
    <section aria-label={stripLabel} className="shrink-0">
      <p className="mb-2.5 text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
        {stripLabel} · {metricsCaption}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {CARDS.map((card, index) => {
          const value = kpi[card.valueKey];
          const title = cardTitle(cardLabel(card.valueKey, audience), dateRange, rangeScoped && card.rangeScopedTitle);
          const comparison = getComparisonText({
            current: value,
            delta: kpi.deltas[card.deltaKey],
            target: card.unit === '%' ? READINESS_TARGET_PCT : null,
            unit: card.unit === '%' ? '%' : '',
            audience,
          });
          const named = people
            .slice(0, 2)
            .map((person) => firstName(person.name))
            .join(', ');
          const prior = [comparison, card.valueKey === 'avg_completion' ? risk : named].filter(Boolean).join(' · ');
          const canOpen = Boolean(
            dashboard &&
              buildReadinessPanel({
                audience,
                title,
                current: value,
                delta: kpi.deltas[card.deltaKey],
                target: card.unit === '%' ? READINESS_TARGET_PCT : null,
                people,
                unit: card.unit === '%' ? '%' : '',
              }),
          );
          return (
            <WorkspaceKpiStatisticCard
              key={card.valueKey}
              title={title}
              valueDisplay={formatKpiValueDisplay(value, card.unit)}
              comparisonLead=""
              priorDisplay={prior || (card.unit === '%' ? `target ${READINESS_TARGET_PCT}%` : 'Open a rep to act')}
              motionDelayMs={index * 55}
              headerIcon={card.headerIcon}
              headerIconShellClassName={card.headerIconShellClassName}
              selected={selectedKey === card.valueKey}
              onClick={canOpen ? () => setSelectedKey(card.valueKey) : undefined}
            />
          );
        })}
      </div>
      <RoleKpiDrilldown open={Boolean(panel)} onClose={() => setSelectedKey(null)} panel={panel} />
    </section>
  );
}

export function KPICards({ dateRange, dashboard, cc, teamAnalytics }: KPICardsProps) {
  const rangeScoped = Boolean(teamAnalytics?.workspace_kpis);
  const kpi = resolveWorkspaceKpiData(dashboard, cc, teamAnalytics);

  return (
    <KpiMetricsStrip
      dateRange={dateRange}
      kpi={kpi}
      rangeScoped={rangeScoped}
      dashboard={dashboard}
      teamAnalytics={teamAnalytics}
    />
  );
}
