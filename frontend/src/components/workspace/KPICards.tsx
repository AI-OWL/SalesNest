'use client';

import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Activity, GraduationCap, PieChart, Users } from 'lucide-react';
import { InsightSidePanel, type InsightFact } from '@/components/analytics/InsightSidePanel';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import type { CommandCenterResponse, TeamAnalyticsLite, WorkspaceKpiSnapshot } from '@/features/hatch-admin/types/commandCenterTypes';
import {
  analyticsRangeMetricsCaption,
  analyticsRangePeriodLabel,
  effectiveRangeDays,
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

const KPI_NO_PRIOR_PERIOD = 'No prior-period data';

/** "the previous day" / "the previous 30 days" — matches dashboard comparison copy. */
function analyticsRangePreviousPeriodPhrase(range: AnalyticsDateRange): string {
  const days = effectiveRangeDays(range);
  if (days === 1) return 'the previous day';
  return `the previous ${days} days`;
}

/**
 * One sentence pattern for every metric card comparison line, e.g.
 * "Up 55 from the previous 30 days." / "Down 12% from the previous 30 days."
 */
function formatKpiComparisonSentence(
  n: number | null | undefined,
  asPercent: boolean,
  previousPeriod: string,
): string {
  if (n == null || Number.isNaN(n) || n === 0) {
    return KPI_NO_PRIOR_PERIOD;
  }
  const up = n > 0;
  const abs = Math.abs(n);
  const body = Number.isInteger(abs) ? String(abs) : abs.toFixed(1);
  const pct = asPercent ? '%' : '';
  return `${up ? 'Up' : 'Down'} ${body}${pct} from ${previousPeriod}.`;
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

function kpiReview(
  label: string,
  value: string,
  comparison: string,
  dashboard: EnhancedDashboardData,
): { summary: string; facts: InsightFact[]; learn: string[] } {
  const stats = dashboard.team_stats;
  const facts: InsightFact[] = [
    { label: 'Enrolled', detail: String(stats?.total_enrolled ?? 0) },
    { label: 'In progress', detail: String(stats?.in_progress ?? 0) },
    { label: 'Completed', detail: String(stats?.completed ?? 0) },
    { label: 'Graduated', detail: String(stats?.graduated ?? 0) },
  ];
  const movement = comparison === KPI_NO_PRIOR_PERIOD ? 'No change from the previous period.' : comparison;

  if (label.startsWith('Enrolled')) {
    return {
      summary: `${value} reps are enrolled. ${movement}`,
      facts,
      learn: ['Invite anyone who should be practicing.', 'Open Team to see who has started.'],
    };
  }
  if (label.startsWith('Average completion')) {
    return {
      summary: `Average progress is ${value}. ${movement}`,
      facts,
      learn: ['Look at reps under halfway.', 'Assign the next module instead of a long catch-up.'],
    };
  }
  if (label.startsWith('Practice sessions')) {
    return {
      summary: `${value} practice sessions in this period. ${movement}`,
      facts: facts.slice(0, 3),
      learn: ['A short practice keeps the streak.', 'Start with the module most reps have not opened.'],
    };
  }
  return {
    summary: `${value} reps have finished the path. ${movement}`,
    facts,
    learn: ['Note who finished and what they practiced.', 'Point the next group at the same path.'],
  };
}

export function KpiMetricsStrip({
  dateRange,
  kpi,
  rangeScoped = true,
  dashboard,
}: KpiMetricsStripProps & { dashboard?: EnhancedDashboardData }) {
  const previousPeriod = analyticsRangePreviousPeriodPhrase(dateRange);
  const metricsCaption = analyticsRangeMetricsCaption(dateRange);
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const selectedCard = CARDS.find((card) => card.label === selectedLabel) ?? null;
  const selectedTitle = selectedCard
    ? cardTitle(selectedCard.label, dateRange, rangeScoped && selectedCard.rangeScopedTitle)
    : '';
  const selectedValue = selectedCard
    ? formatKpiValueDisplay(kpi[selectedCard.valueKey], selectedCard.unit)
    : '';
  const selectedComparison = selectedCard
    ? formatKpiComparisonSentence(
        kpi.deltas[selectedCard.deltaKey],
        selectedCard.deltaAsPercent,
        previousPeriod,
      )
    : '';
  const review =
    selectedCard && dashboard
      ? kpiReview(selectedCard.label, selectedValue, selectedComparison, dashboard)
      : null;

  return (
    <section aria-label="Key metrics" className="shrink-0">
      <p className="mb-2.5 text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
        Key metrics · {metricsCaption}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {CARDS.map((card, index) => {
          const raw = kpi.deltas[card.deltaKey];
          const comparisonText = formatKpiComparisonSentence(raw, card.deltaAsPercent, previousPeriod);
          const value = kpi[card.valueKey];
          const title = cardTitle(card.label, dateRange, rangeScoped && card.rangeScopedTitle);
          return (
            <WorkspaceKpiStatisticCard
              key={card.label}
              title={title}
              valueDisplay={formatKpiValueDisplay(value, card.unit)}
              comparisonLead=""
              priorDisplay={comparisonText}
              motionDelayMs={index * 55}
              headerIcon={card.headerIcon}
              headerIconShellClassName={card.headerIconShellClassName}
              selected={selectedLabel === card.label}
              onClick={dashboard ? () => setSelectedLabel(card.label) : undefined}
            />
          );
        })}
      </div>
      {dashboard ? (
        <InsightSidePanel
          open={Boolean(review)}
          onClose={() => setSelectedLabel(null)}
          title={selectedTitle}
          value={selectedValue}
          summary={review?.summary ?? ''}
          facts={review?.facts}
          learnTitle="How to improve"
          learn={review?.learn}
        />
      ) : null}
    </section>
  );
}

export function KPICards({ dateRange, dashboard, cc, teamAnalytics }: KPICardsProps) {
  const rangeScoped = Boolean(teamAnalytics?.workspace_kpis);
  const kpi = resolveWorkspaceKpiData(dashboard, cc, teamAnalytics);

  return <KpiMetricsStrip dateRange={dateRange} kpi={kpi} rangeScoped={rangeScoped} dashboard={dashboard} />;
}
