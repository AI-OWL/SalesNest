'use client';

import { useQuery } from '@tanstack/react-query';
import { TrendingUp, Building2, Download, BarChart3 } from 'lucide-react';
import { fetchOwnerDashboard, ownerReportUrl } from '@/features/owner-portfolio/api';
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { getAuthToken } from '@/lib/api/authFetch';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import {
  SETTINGS_PRIMARY_BUTTON,
} from '@/components/settings/settingsFormTokens';
import {
  A_BODY,
  A_META,
  AnalyticsCard,
  CardHeading,
  ToneChip,
  ViewMotion,
  type AnalyticsTone,
} from '@/components/analytics/analyticsUi';
import {
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableHeadRow,
  teamTableDataRowClass,
} from '@/features/team/TeamTablePanel';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';

function scoreTone(v: number | null): AnalyticsTone {
  if (v == null) return 'neutral';
  if (v >= 70) return 'green';
  if (v >= 50) return 'amber';
  return 'red';
}

export function OwnerBenchmarkingPage() {
  const { activeId } = useOwnerActiveBranch();
  const dash = useQuery({
    queryKey: ['owner-dashboard', activeId ?? 'all'],
    queryFn: async () => {
      const res = await fetchOwnerDashboard();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load portfolio');
      return res.data;
    },
  });

  async function downloadReport() {
    const token = await getAuthToken();
    const res = await fetch(ownerReportUrl(), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'owner-board-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  if (dash.isLoading) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <RouteMorphLoading label="Loading benchmarking data" variant="embedded" />
      </div>
    );
  }

  const data = dash.data;
  if (!data) return null;

  const groupAvgCompletion =
    data.stores.length > 0
      ? Math.round(data.stores.reduce((s, r) => s + r.module_completion_pct, 0) / data.stores.length)
      : 0;

  const groupAvgOnboard =
    data.stores.filter((s) => s.avg_onboarding_days != null).length > 0
      ? Math.round(
          data.stores
            .filter((s) => s.avg_onboarding_days != null)
            .reduce((s, r) => s + (r.avg_onboarding_days ?? 0), 0) /
            data.stores.filter((s) => s.avg_onboarding_days != null).length,
        )
      : null;

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      {/* Header */}
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
            Owner · Executive Suite
          </p>
          <h1 className="mt-1 text-[28px] font-bold leading-[1.08] tracking-[-0.04em] text-[color:var(--t1)]">
            Group ROI & Benchmarking
          </h1>
          <p className="mt-1 text-[13px] text-[color:var(--t2)]">
            Comparative performance across every rooftop in {data.group_name}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void downloadReport()}
          className={cn(SETTINGS_PRIMARY_BUTTON, 'mt-1 flex shrink-0 items-center gap-2')}
        >
          <Download className="size-4" aria-hidden />
          Export CSV
        </button>
      </header>

      <ViewMotion>
        {/* Group averages */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Stores', value: String(data.stores.length), sub: 'active rooftops' },
            { label: 'Active new hires', value: String(data.macro.active_onboardees), sub: 'across group' },
            { label: 'Avg completion', value: `${groupAvgCompletion}%`, sub: 'mandatory modules' },
            { label: 'Avg days to ready', value: groupAvgOnboard != null ? `${groupAvgOnboard}d` : '—', sub: 'onboarding velocity' },
          ].map((stat) => (
            <div
              key={stat.label}
              className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col gap-1 p-4')}
            >
              <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
                {stat.label}
              </p>
              <p className="text-[22px] font-bold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]">
                {stat.value}
              </p>
              <p className={A_META}>{stat.sub}</p>
            </div>
          ))}
        </div>

        {/* Rooftop comparison table */}
        <AnalyticsCard padded={false}>
          <div className="border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
            <CardHeading
              icon={Building2}
              iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
              title="Rooftop Comparison"
              subtitle="All stores ranked by module completion. Group avg shown for context."
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] border-collapse text-left text-[13px]">
              <thead className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]/55">
                <TeamTableHeadRow>
                  <TeamTableHeadCell>Store</TeamTableHeadCell>
                  <TeamTableHeadCell>Brand</TeamTableHeadCell>
                  <TeamTableHeadCell>Active hires</TeamTableHeadCell>
                  <TeamTableHeadCell>Onboarding speed</TeamTableHeadCell>
                  <TeamTableHeadCell>30-day modules</TeamTableHeadCell>
                  <TeamTableHeadCell>Quiz avg</TeamTableHeadCell>
                  <TeamTableHeadCell>90-day retention risk</TeamTableHeadCell>
                </TeamTableHeadRow>
              </thead>
              <tbody>
                {data.stores
                  .slice()
                  .sort((a, b) => b.module_completion_pct - a.module_completion_pct)
                  .map((s) => (
                    <tr key={s.dealership_id} className={teamTableDataRowClass()}>
                      <TeamTableCell compact className="font-medium">{s.dealership_name}</TeamTableCell>
                      <TeamTableCell compact className="text-[color:var(--t2)]">{s.brand}</TeamTableCell>
                      <TeamTableCell compact className="tabular-nums">{s.active_new_hires}</TeamTableCell>
                      <TeamTableCell compact>
                        <ToneChip tone={s.avg_onboarding_days == null ? 'neutral' : s.avg_onboarding_days <= 14 ? 'green' : s.avg_onboarding_days <= 21 ? 'amber' : 'red'}>
                          {s.avg_onboarding_days == null ? '—' : `${s.avg_onboarding_days}d`}
                        </ToneChip>
                      </TeamTableCell>
                      <TeamTableCell compact>
                        <ToneChip tone={scoreTone(s.module_completion_pct)}>
                          {s.module_completion_pct}%
                        </ToneChip>
                      </TeamTableCell>
                      <TeamTableCell compact>
                        <ToneChip tone={scoreTone(s.avg_quiz_score)}>
                          {s.avg_quiz_score != null ? `${s.avg_quiz_score}%` : '—'}
                        </ToneChip>
                      </TeamTableCell>
                      <TeamTableCell compact>
                        <ToneChip tone={s.risk === 'High' ? 'red' : s.risk === 'Medium' ? 'amber' : 'green'}>
                          {s.risk}
                        </ToneChip>
                      </TeamTableCell>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </AnalyticsCard>

        {/* Training vs Results correlations */}
        <AnalyticsCard>
          <CardHeading
            icon={BarChart3}
            iconShell={WORKSPACE_KPI_ICON_SHELL.emerald}
            title="Training vs Store Results"
            subtitle="Onboarding speed alongside close rate and CSI scores where available."
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {data.correlations.map((c) => (
              <div
                key={c.store}
                className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s4)] px-4 py-3"
              >
                <p className="truncate text-[13px] font-semibold text-[color:var(--t1)]">{c.store}</p>
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5">
                  <span className={A_META}>{c.onboarding_days != null ? `${c.onboarding_days}d onboard` : 'No onboard data'}</span>
                  {c.quiz_score != null && <span className={A_META}>Quiz {c.quiz_score}%</span>}
                  {c.lead_to_sale_pct != null && <span className={A_META}>{c.lead_to_sale_pct}% close</span>}
                  {c.csi_score != null && <span className={A_META}>CSI {c.csi_score}</span>}
                </div>
              </div>
            ))}
          </div>
          {data.correlations.every((c) => c.lead_to_sale_pct == null && c.csi_score == null) && (
            <p className={cn('mt-4', A_META)}>
              Add CSI or close-rate data to your store KPIs to unlock full correlation analysis.
            </p>
          )}
        </AnalyticsCard>

        {/* Bottlenecks */}
        {data.bottlenecks.length > 0 && (
          <AnalyticsCard>
            <CardHeading
              icon={TrendingUp}
              iconShell={WORKSPACE_KPI_ICON_SHELL.amber}
              title="Curriculum Bottlenecks"
              subtitle="Modules that consistently take longer at one store than others — usually a coaching gap, not a content problem."
            />
            <ul className={cn('mt-4 space-y-3', A_BODY)}>
              {data.bottlenecks.map((b) => (
                <li key={b.module_title} className="flex items-start gap-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[color:var(--a)]" />
                  {b.message}
                </li>
              ))}
            </ul>
          </AnalyticsCard>
        )}
      </ViewMotion>
    </div>
  );
}
