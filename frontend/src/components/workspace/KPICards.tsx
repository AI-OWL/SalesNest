'use client';

import { GraduationCap, Target, Users, Zap } from 'lucide-react';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { audienceFromRole, wording } from '@/lib/wording';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import type { MetricBreakdownRow, MetricExplain } from '@/components/ui/metric-detail-panel';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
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
};

/**
 * Sessions KPI label note:
 * Backend `_compute_workspace_kpis` sums module-progress activity
 * (`_count_practice_sessions_in_window`) plus voice `TrainingSession` rows
 * (`_count_voice_sessions_in_window`). That mix is not purely "AI roleplays" or
 * "training attempts", so we use "Practice sessions" as the closest umbrella.
 */
const CARDS: CardDef[] = [
  { valueKey: 'enrolled', deltaKey: 'enrolled', unit: '', rangeScoped: false },
  { valueKey: 'avg_completion', deltaKey: 'completion', unit: '%', rangeScoped: false },
  { valueKey: 'sessions', deltaKey: 'sessions', unit: '', rangeScoped: true },
  { valueKey: 'graduated', deltaKey: 'graduated', unit: '', rangeScoped: false },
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

function workspaceKpiSnapshotHasSignal(scoped: WorkspaceKpiSnapshot | null | undefined): boolean {
  if (!scoped) return false;
  return (
    (scoped.enrolled ?? 0) > 0 ||
    (scoped.avg_completion ?? 0) > 0 ||
    (scoped.sessions ?? 0) > 0 ||
    (scoped.graduated ?? 0) > 0
  );
}

export function resolveWorkspaceKpiData(
  dashboard: EnhancedDashboardData,
  cc: CommandCenterResponse,
  teamAnalytics: TeamAnalyticsLite,
  enrolledProgressReps?: readonly HatchRepProgressRow[],
): KPIData {
  const scoped = buildKpiFromTeamAnalytics(teamAnalytics);
  // Prefer scoped KPIs only when they carry real signal — empty zeros from a
  // race must not hide legacy / progress-row fallbacks on revisit.
  if (scoped && workspaceKpiSnapshotHasSignal(teamAnalytics?.workspace_kpis)) {
    return scoped;
  }
  const legacy = buildLegacyKpi(dashboard, cc, teamAnalytics);
  if (legacy.enrolled > 0 || legacy.avg_completion > 0 || legacy.sessions > 0 || legacy.graduated > 0) {
    return legacy;
  }
  const reps = enrolledProgressReps ?? [];
  if (reps.length > 0) {
    const graduated = reps.filter(
      (r) => String(r.enrollment_status).toLowerCase() === 'graduated',
    ).length;
    const avg = Math.round(
      reps.reduce((s, r) => s + (r.progress_percent ?? 0), 0) / reps.length,
    );
    return {
      enrolled: reps.length,
      avg_completion: avg,
      sessions: legacy.sessions,
      graduated,
      deltas: legacy.deltas,
    };
  }
  return scoped ?? legacy;
}

/** True when team analytics are loaded and at least one scoped KPI is non-zero. */
export function hasWorkspaceKpiData(
  _dashboard: EnhancedDashboardData,
  _cc: CommandCenterResponse,
  teamAnalytics: TeamAnalyticsLite,
  options?: { analyticsReady?: boolean },
): boolean {
  if (options?.analyticsReady !== true) return false;
  return workspaceKpiSnapshotHasSignal(teamAnalytics?.workspace_kpis);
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

function deltaTone(delta: number | null): 'up' | 'down' | 'neutral' {
  if (delta == null || !Number.isFinite(delta) || delta === 0) return 'neutral';
  return delta > 0 ? 'up' : 'down';
}

function deltaDisplay(delta: number | null): string | undefined {
  if (delta == null || !Number.isFinite(delta)) return undefined;
  if (delta === 0) return '0%';
  const rounded = Math.round(delta * 10) / 10;
  return `${rounded > 0 ? '+' : ''}${rounded}%`;
}

const KPI_ICONS = {
  enrolled: Users,
  avg_completion: Target,
  sessions: Zap,
  graduated: GraduationCap,
} as const;

const KPI_SHELLS = {
  enrolled: WORKSPACE_KPI_ICON_SHELL.sky,
  avg_completion: WORKSPACE_KPI_ICON_SHELL.emerald,
  sessions: WORKSPACE_KPI_ICON_SHELL.blue,
  graduated: WORKSPACE_KPI_ICON_SHELL.amber,
} as const;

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
  const kpi = resolveWorkspaceKpiData(dashboard, cc, teamAnalytics, enrolledProgressReps);
  const rangeScoped = workspaceKpiSnapshotHasSignal(teamAnalytics?.workspace_kpis);
  const periodLabel = analyticsRangePeriodLabel(dateRange);
  const reps = enrolledProgressReps ?? [];

  return (
    <section aria-label="Key metrics" className="shrink-0">
      <p className="mb-2.5 text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
        Key metrics · {analyticsRangeMetricsCaption(dateRange)}
      </p>
      <div className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4">
        {CARDS.map((card, i) => {
          const value = kpi[card.valueKey];
          const delta = kpi.deltas[card.deltaKey];
          const tone = deltaTone(delta);
          const base = cardLabel(card.valueKey, audience);
          const completionSeries = teamAnalytics?.completion_over_time ?? [];
          const isZero = Math.round(value) === 0;
          const trend = isZero
            ? [0, 0]
            : card.valueKey === 'avg_completion' && completionSeries.length >= 2
              ? completionSeries.map((p) => p.completion_pct)
              : delta != null && Number.isFinite(delta)
                ? [Math.max(0, value - delta), value]
                : undefined;
          const title = rangeScoped && card.rangeScoped ? `${base} · ${periodLabel}` : base;
          const display =
            card.unit === '%'
              ? `${Math.round(value)}%`
              : Math.round(value).toLocaleString();
          return (
            <WorkspaceKpiStatisticCard
              key={card.valueKey}
              loading={loading}
              title={title}
              valueDisplay={display}
              deltaDisplay={deltaDisplay(delta)}
              tone={isZero ? 'neutral' : tone}
              headerIcon={KPI_ICONS[card.valueKey]}
              headerIconShellClassName={KPI_SHELLS[card.valueKey]}
              motionDelayMs={70 + i * 75}
              trend={trend}
              explain={buildExplain({ valueKey: card.valueKey, kpi, reps, dashboard, periodLabel })}
            />
          );
        })}
      </div>
    </section>
  );
}
