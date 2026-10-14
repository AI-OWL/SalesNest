'use client';

import type { LucideIcon } from 'lucide-react';
import { Activity, GraduationCap, PieChart, Users } from 'lucide-react';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { audienceFromRole, wording } from '@/lib/wording';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { WorkspaceKpiStatisticCard, type WorkspaceKpiStatisticTone } from '@/components/ui/statistics-card-1';
import type { MetricBreakdownRow, MetricExplain } from '@/components/ui/metric-detail-panel';
import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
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

type ValueKey = keyof Pick<KPIData, 'enrolled' | 'avg_completion' | 'sessions' | 'graduated'>;

type CardDef = {
  valueKey: ValueKey;
  deltaKey: keyof KPIData['deltas'];
  unit: '%' | '';
  rangeScoped: boolean;
  icon: LucideIcon;
  iconShell: string;
};

/**
 * Sessions KPI label note:
 * Backend `_compute_workspace_kpis` sums module-progress activity
 * (`_count_practice_sessions_in_window`) plus voice `TrainingSession` rows
 * (`_count_voice_sessions_in_window`). That mix is not purely "AI roleplays" or
 * "training attempts", so we use "Practice sessions" as the closest umbrella.
 */
const CARDS: CardDef[] = [
  { valueKey: 'enrolled', deltaKey: 'enrolled', unit: '', rangeScoped: false, icon: Users, iconShell: WORKSPACE_KPI_ICON_SHELL.sky },
  { valueKey: 'avg_completion', deltaKey: 'completion', unit: '%', rangeScoped: false, icon: PieChart, iconShell: WORKSPACE_KPI_ICON_SHELL.violet },
  { valueKey: 'sessions', deltaKey: 'sessions', unit: '', rangeScoped: true, icon: Activity, iconShell: WORKSPACE_KPI_ICON_SHELL.orange },
  { valueKey: 'graduated', deltaKey: 'graduated', unit: '', rangeScoped: false, icon: GraduationCap, iconShell: WORKSPACE_KPI_ICON_SHELL.yellow },
];

function cardLabel(valueKey: ValueKey, audience: ReturnType<typeof audienceFromRole>): string {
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

export type KPICardsProps = {
  dateRange: AnalyticsDateRange;
  dashboard: EnhancedDashboardData;
  cc: CommandCenterResponse;
  teamAnalytics: TeamAnalyticsLite;
  enrolledProgressReps?: readonly HatchRepProgressRow[];
  loading?: boolean;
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

function formatValue(value: number, unit: CardDef['unit']): string {
  return unit === '%' ? `${value}%` : value.toLocaleString();
}

function deltaParts(delta: number | null, unit: CardDef['unit']): { label?: string; tone: WorkspaceKpiStatisticTone } {
  if (delta == null || !Number.isFinite(delta)) return { tone: 'neutral' };
  const rounded = Math.round(delta * 10) / 10;
  if (rounded === 0) return { label: 'No change', tone: 'neutral' };
  const abs = Math.abs(rounded).toLocaleString();
  return {
    label: `${rounded > 0 ? '+' : '−'}${abs}${unit === '%' ? ' pts' : ''}`,
    tone: rounded > 0 ? 'up' : 'down',
  };
}

function repName(row: HatchRepProgressRow): string {
  return (row.full_name || '').trim() || (row.email || '').split('@')[0] || 'Rep';
}

function repHref(id: string): string {
  return `/hatch/team-progress?rep=${encodeURIComponent(id)}`;
}

function isGraduated(row: HatchRepProgressRow): boolean {
  return String(row.enrollment_status).toLowerCase() === 'graduated';
}

function shareRow(label: string, count: number, total: number): MetricBreakdownRow {
  return { label, value: count.toLocaleString(), share: total > 0 ? (count / total) * 100 : 0 };
}

function buildExplain(input: {
  valueKey: ValueKey;
  kpi: KPIData;
  reps: readonly HatchRepProgressRow[];
  dashboard: EnhancedDashboardData;
  periodLabel: string;
}): MetricExplain {
  const { valueKey, kpi, reps, dashboard, periodLabel } = input;
  const teamAction = { label: 'Open team progress', href: '/hatch/team-progress' };

  if (valueKey === 'enrolled') {
    const total = reps.length || kpi.enrolled;
    const notStarted = reps.filter((r) => !isGraduated(r) && (r.progress_percent ?? 0) <= 0).length;
    const graduated = reps.length ? reps.filter(isGraduated).length : dashboard.team_stats?.graduated ?? 0;
    const inProgress = reps.length ? total - notStarted - graduated : dashboard.team_stats?.in_progress ?? 0;
    return {
      meaning: 'How many sales reps are signed up for your training course.',
      calculation: 'Every rep with an active course enrollment. Matches the Team page.',
      breakdownTitle: 'Where they are',
      breakdown: [
        shareRow('Not started', notStarted, total),
        shareRow('In progress', Math.max(0, inProgress), total),
        shareRow('Graduated', graduated, total),
      ],
      action: teamAction,
    };
  }

  if (valueKey === 'avg_completion') {
    const previous = kpi.deltas.completion != null ? `${Math.round(kpi.avg_completion - kpi.deltas.completion)}%` : null;
    const rows = [...reps]
      .sort((a, b) => (a.progress_percent ?? 0) - (b.progress_percent ?? 0))
      .map((r) => {
        const pct = Math.round(r.progress_percent ?? 0);
        return { label: repName(r), value: `${pct}%`, share: pct, href: repHref(r.user_id) };
      });
    return {
      meaning: 'On average, how much of the training course each rep has finished.',
      calculation: 'Each rep’s finished modules divided by total modules, averaged across all enrolled reps.',
      previous,
      periodLabel: 'End of previous period',
      breakdownTitle: 'Progress by rep (lowest first)',
      breakdown: rows,
      emptyBreakdown: 'No reps enrolled yet.',
      action: teamAction,
    };
  }

  if (valueKey === 'sessions') {
    const previous = kpi.deltas.sessions != null ? Math.max(0, kpi.sessions - kpi.deltas.sessions).toLocaleString() : null;
    return {
      meaning: `How many times reps practiced in the selected period (${periodLabel}).`,
      calculation: 'Module practice attempts plus AI voice practice calls inside the selected dates, compared with the same number of days before.',
      previous,
      periodLabel: 'Previous period',
      action: { label: 'Open practice analytics', href: '/analytics' },
    };
  }

  const grads = reps
    .filter(isGraduated)
    .sort((a, b) => String(b.graduated_at ?? '').localeCompare(String(a.graduated_at ?? '')))
    .map((r) => ({
      label: repName(r),
      value: r.graduated_at ? new Date(r.graduated_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Graduated',
      href: repHref(r.user_id),
    }));
  return {
    meaning: 'Reps who finished every module in the course and graduated.',
    calculation: `Out of ${kpi.enrolled.toLocaleString()} enrolled reps. A rep graduates once all required modules are complete.`,
    breakdownTitle: 'Graduates',
    breakdown: grads,
    emptyBreakdown: 'No one has graduated yet.',
    action: teamAction,
  };
}

export function KPICards({ dateRange, dashboard, cc, teamAnalytics, enrolledProgressReps, loading = false }: KPICardsProps) {
  const role = useAuthRole();
  const audience = audienceFromRole(role);
  const kpi = resolveWorkspaceKpiData(dashboard, cc, teamAnalytics);
  const rangeScoped = Boolean(teamAnalytics?.workspace_kpis);
  const periodLabel = analyticsRangePeriodLabel(dateRange);
  const reps = enrolledProgressReps ?? [];
  const completionTrend = (teamAnalytics?.completion_over_time ?? []).map((p) => p.completion_pct);

  return (
    <section aria-label="Key metrics" className="shrink-0">
      <p className="mb-2.5 text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
        Key metrics · {analyticsRangeMetricsCaption(dateRange)}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {CARDS.map((card) => {
          const value = kpi[card.valueKey];
          const { label, tone } = deltaParts(kpi.deltas[card.deltaKey], card.unit);
          const base = cardLabel(card.valueKey, audience);
          const title = rangeScoped && card.rangeScoped ? `${base} · ${periodLabel}` : base;
          return (
            <WorkspaceKpiStatisticCard
              key={card.valueKey}
              loading={loading}
              title={title}
              valueDisplay={formatValue(value, card.unit)}
              deltaDisplay={label}
              tone={tone}
              priorDisplay={label && label !== 'No change' ? 'vs previous period' : undefined}
              priorMuted
              trend={card.valueKey === 'avg_completion' ? completionTrend : undefined}
              headerIcon={card.icon}
              headerIconShellClassName={card.iconShell}
              explain={buildExplain({ valueKey: card.valueKey, kpi, reps, dashboard, periodLabel })}
            />
          );
        })}
      </div>
    </section>
  );
}
