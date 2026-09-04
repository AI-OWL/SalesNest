'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Building2,
  Clapperboard,
  Download,
  Flag,
  MapPin,
  Megaphone,
  Shield,
  Timer,
  TrendingUp,
  Users,
  UserPlus,
  Zap,
} from 'lucide-react';
import {
  fetchOwnerDashboard,
  ownerReportUrl,
  postOwnerAnnouncement,
  remindSlowStores,
} from '@/features/owner-portfolio/api';
import { FingerprintIntelPanel } from '@/features/owner-portfolio/FingerprintIntelPanel';
import { getAuthToken } from '@/lib/api/authFetch';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { HATCH_LEARN_LIST_PANEL_CLASS, WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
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
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import {
  TeamTableCell,
  TeamTableDataRow,
  TeamTableHeadCell,
  TeamTableHeadRow,
} from '@/features/team/TeamTablePanel';
import {
  AnimatedTableSkeleton,
  Table,
  TableBody,
  TableHeader,
} from '@/components/ui/animated-table';
import {
  SETTINGS_INPUT_CLASS,
  SETTINGS_PRIMARY_BUTTON,
} from '@/components/settings/settingsFormTokens';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

function riskTone(risk: string): AnalyticsTone {
  if (risk === 'High') return 'red';
  if (risk === 'Medium') return 'amber';
  return 'green';
}

function lagTone(label: string): AnalyticsTone {
  if (label === 'Slow to review') return 'red';
  if (label === 'Watch') return 'amber';
  return 'green';
}

/* ─── Intervention row ────────────────────────────────────────── */
function InterventionRow({
  tone,
  store,
  message,
  action,
}: {
  tone: AnalyticsTone;
  store: string;
  message: string;
  action?: string;
}) {
  const dot =
    tone === 'red'
      ? 'bg-[color:var(--r)]'
      : tone === 'amber'
        ? 'bg-[color:var(--a)]'
        : 'bg-[color:var(--g)]';
  return (
    <div className="flex items-start gap-3 py-2.5">
      <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', dot)} />
      <div className="min-w-0 flex-1">
        <span className="text-[13px] font-semibold text-[color:var(--t1)]">{store}: </span>
        <span className="text-[13px] text-[color:var(--t2)]">{message}</span>
      </div>
      {action && (
        <span className="shrink-0 rounded-[6px] border border-[color:var(--line2)] px-2 py-0.5 text-[11px] font-medium text-[color:var(--t2)]">
          {action}
        </span>
      )}
    </div>
  );
}

/* ─── Readiness mini-bar ──────────────────────────────────────── */
function ReadinessBar({ value, max, label, tone }: { value: number; max: number; label: string; tone: AnalyticsTone }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  const fill =
    tone === 'red'
      ? 'bg-[color:var(--r)]'
      : tone === 'amber'
        ? 'bg-[color:var(--a)]'
        : 'bg-[color:var(--blue)]';
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between">
        <span className="text-[12px] text-[color:var(--t2)]">{label}</span>
        <span className="text-[13px] font-bold tabular-nums text-[color:var(--t1)]">{value}</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-[color:var(--s4)]">
        <motion.div
          className={cn('h-1.5 rounded-full', fill)}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        />
      </div>
    </div>
  );
}

/* ─── Main dashboard ──────────────────────────────────────────── */
export function OwnerPortfolioDashboard() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  const dash = useQuery({
    queryKey: ['owner-dashboard'],
    queryFn: async () => {
      const res = await fetchOwnerDashboard();
      if (res.error || !res.data) throw new Error(res.error || 'Could not load portfolio');
      return res.data;
    },
  });

  const remind = useMutation({
    mutationFn: async () => {
      const res = await remindSlowStores();
      if (res.error) throw new Error(res.error);
      return res.data;
    },
  });

  const announce = useMutation({
    mutationFn: async () => {
      const res = await postOwnerAnnouncement(title.trim(), body.trim());
      if (res.error) throw new Error(res.error);
    },
    onSuccess: () => {
      setTitle('');
      setBody('');
      void dash.refetch();
    },
  });

  const data = dash.data;
  const brands = data ? Object.entries(data.macro.onboarding_velocity_by_brand) : [];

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
        <div className="mb-6 h-8 w-56 animate-pulse rounded bg-[color:var(--s3)]" />
        <AnimatedTableSkeleton columns={6} rows={6} />
      </div>
    );
  }
  if (dash.error || !data) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <p className={A_BODY}>
          Could not load the owner dashboard. Refresh once — if it stays blank, the API is still
          failing.
        </p>
      </div>
    );
  }

  /* Derived values for Key Interventions panel */
  const criticalStores = data.stores.filter((s) => s.risk === 'High');
  const slowManagers = data.manager_lag.filter((m) => m.lag_label === 'Slow to review');
  const repAtRisk = data.stores.reduce((n, s) => n + s.high_risk_dropoffs, 0);
  const repsOnPace = data.macro.active_onboardees - repAtRisk;

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      {/* ── Page header ──────────────────────────────────────────── */}
      <header className="flex w-full min-w-0 items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
            Owner · Portfolio Health
          </p>
          <h1 className="text-[28px] font-bold leading-[1.06] tracking-[-0.04em] text-[color:var(--t1)]">
            Good {greeting()}, <span className="text-[color:var(--t2)] font-normal">{data.group_name}</span>
          </h1>
          <p className="mt-1 text-[13px] text-[color:var(--t2)]">
            Managing {data.stores.length} rooftop{data.stores.length !== 1 ? 's' : ''} &nbsp;·&nbsp; Group DNA&nbsp;
            <span className="font-semibold text-[color:var(--t1)]">{data.macro.network_compliance_pct}%</span> complete
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button variant="outline" className="rounded-xl" asChild>
            <Link href="/owner/managers">
              <UserPlus className="mr-1.5 size-3.5" aria-hidden />
              Invite manager
            </Link>
          </Button>
          <Button variant="outline" className="rounded-xl" asChild>
            <Link href="/owner/locations">
              <MapPin className="mr-1.5 size-3.5" aria-hidden />
              Locations
            </Link>
          </Button>
        </div>
      </header>

      <ViewMotion>
        {/* ── KPI strip ────────────────────────────────────────────── */}
        <section aria-label="Portfolio KPIs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
            <WorkspaceKpiStatisticCard
              title="Active new hires"
              valueDisplay={String(data.macro.active_onboardees)}
              comparisonLead=""
              priorDisplay="Across every rooftop"
              headerIcon={Users}
              headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.sky}
              motionDelayMs={0}
            />
            <WorkspaceKpiStatisticCard
              title="Network compliance"
              valueDisplay={`${data.macro.network_compliance_pct}%`}
              comparisonLead=""
              priorDisplay="Mandatory modules finished"
              headerIcon={Shield}
              headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.violet}
              motionDelayMs={40}
            />
            <WorkspaceKpiStatisticCard
              title="Avg days to ready"
              valueDisplay={brands.length ? `${brands[0][1]}d` : '—'}
              comparisonLead=""
              priorDisplay={
                brands.length
                  ? brands.map(([b, d]) => `${b} ${d}d`).join(' · ')
                  : 'Not enough completions yet'
              }
              headerIcon={TrendingUp}
              headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.orange}
              motionDelayMs={80}
            />
          </div>
        </section>

        {/* ── Row 1: Key Interventions + Manager Accountability ───── */}
        <div className="grid gap-4 lg:grid-cols-2">

          {/* Key Interventions (was Panel A) */}
          <AnalyticsCard>
            <CardHeading
              icon={Zap}
              iconShell={WORKSPACE_KPI_ICON_SHELL.amber}
              title="Key Interventions"
              subtitle="Situations that need your attention today."
            />
            <div className="mt-4 divide-y divide-[color:var(--line2)]">
              {criticalStores.length === 0 && slowManagers.length === 0 ? (
                <p className={cn('py-3', A_META)}>No critical interventions right now — all stores are on track.</p>
              ) : (
                <>
                  {criticalStores.map((s) => (
                    <InterventionRow
                      key={s.dealership_id}
                      tone="red"
                      store={s.dealership_name}
                      message={`${s.high_risk_dropoffs} stalled new hire${s.high_risk_dropoffs !== 1 ? 's' : ''} · ${s.module_completion_pct}% modules done`}
                      action="Nudge"
                    />
                  ))}
                  {slowManagers.map((m) => (
                    <InterventionRow
                      key={m.dealership_name}
                      tone="amber"
                      store={m.dealership_name}
                      message={`Manager lagging — ${m.pending_reviews} task${m.pending_reviews !== 1 ? 's' : ''} pending · ${m.lag_label}`}
                      action="Flag HR"
                    />
                  ))}
                  {data.bottlenecks.slice(0, 2).map((b) => (
                    <InterventionRow
                      key={b.module_title}
                      tone="amber"
                      store={b.slowest_store}
                      message={`Onboarding pace ${b.extra_days_vs_peers}d behind on "${b.module_title}"`}
                    />
                  ))}
                </>
              )}
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => remind.mutate()}
                disabled={remind.isPending}
                className={SETTINGS_PRIMARY_BUTTON}
              >
                {remind.isPending ? 'Sending…' : 'Send reminders'}
              </button>
              {remind.data ? (
                <span className={cn(A_META, 'self-center')}>{remind.data.notified} notified</span>
              ) : null}
            </div>
          </AnalyticsCard>

          {/* Manager Accountability (was Panel B) */}
          <AnalyticsCard padded={false}>
            <div className="border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
              <CardHeading
                icon={Timer}
                iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
                title="Manager Accountability"
                subtitle="Coaching velocity and onboarding lag per store."
              />
            </div>
            <div className="overflow-x-auto">
              <Table className="min-w-[520px] text-left text-[13px]" containerClassName="overflow-visible">
                <TableHeader>
                  <TeamTableHeadRow>
                    <TeamTableHeadCell>Dealership</TeamTableHeadCell>
                    <TeamTableHeadCell>Manager</TeamTableHeadCell>
                    <TeamTableHeadCell>Modules</TeamTableHeadCell>
                    <TeamTableHeadCell>Onboarding lag</TeamTableHeadCell>
                    <TeamTableHeadCell>Action</TeamTableHeadCell>
                  </TeamTableHeadRow>
                </TableHeader>
                <TableBody>
                  {data.manager_lag.length === 0 ? (
                    <TeamTableDataRow index={0} className="hover:bg-transparent">
                      <TeamTableCell colSpan={5} className={A_META}>No manager data yet.</TeamTableCell>
                    </TeamTableDataRow>
                  ) : (
                    data.manager_lag.map((m, index) => {
                      const store = data.stores.find((s) => s.dealership_name === m.dealership_name);
                      const tone = lagTone(m.lag_label);
                      return (
                        <TeamTableDataRow key={m.dealership_name} index={index}>
                          <TeamTableCell compact className="font-medium">{m.dealership_name}</TeamTableCell>
                          <TeamTableCell compact className="text-[color:var(--t2)]">—</TeamTableCell>
                          <TeamTableCell compact>
                            <ToneChip tone={store ? riskTone(store.risk) : 'neutral'}>
                              {store ? `${store.module_completion_pct}%` : '—'}
                            </ToneChip>
                          </TeamTableCell>
                          <TeamTableCell compact>
                            <ToneChip tone={tone}>
                              {m.oldest_pending_hours != null
                                ? `${(m.oldest_pending_hours / 24).toFixed(1)} days`
                                : '—'}
                            </ToneChip>
                          </TeamTableCell>
                          <TeamTableCell compact>
                            {tone === 'red' ? (
                              <span className="rounded-[6px] border border-[color:var(--r)]/40 bg-[color:var(--rt)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--r)]">
                                Flag HR
                              </span>
                            ) : tone === 'amber' ? (
                              <span className="rounded-[6px] border border-[color:var(--a)]/40 bg-[color:var(--at)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--a)]">
                                Nudge
                              </span>
                            ) : (
                              <span className="text-[11px] text-[color:var(--t3)]">On track</span>
                            )}
                          </TeamTableCell>
                        </TeamTableDataRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
            <div className="px-5 py-3 sm:px-6">
              <Link
                href="/owner/managers"
                className="text-[12px] font-medium text-[color:var(--blue)] hover:underline"
              >
                Manage & invite managers →
              </Link>
            </div>
          </AnalyticsCard>
        </div>

        {/* ── Row 2: Rep Readiness + Rooftop Performance ───────────── */}
        <div className="grid gap-4 lg:grid-cols-2">

          {/* Rep Readiness (was Panel C) */}
          <AnalyticsCard>
            <CardHeading
              icon={Users}
              iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
              title="Rep Readiness Scores"
              subtitle="Week 2 onboarding pace — reps on track vs. at risk."
            />
            <div className="mt-5 space-y-3.5">
              <ReadinessBar
                value={repsOnPace}
                max={data.macro.active_onboardees}
                label="Reps on Pace"
                tone="info"
              />
              <ReadinessBar
                value={repAtRisk}
                max={data.macro.active_onboardees}
                label="Reps At-Risk"
                tone="red"
              />
            </div>
            {data.bottlenecks.length > 0 && (
              <div className="mt-5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s4)] px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                  Predictor insight
                </p>
                <p className="mt-1 text-[13px] text-[color:var(--t2)]">
                  {data.bottlenecks[0].message}
                </p>
              </div>
            )}
            <div className="mt-4 grid grid-cols-2 gap-3">
              {data.correlations.slice(0, 4).map((c) => (
                <div
                  key={c.store}
                  className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s4)] px-3 py-2.5"
                >
                  <p className="truncate text-[11px] font-medium text-[color:var(--t1)]">{c.store}</p>
                  <p className={A_META}>
                    {c.onboarding_days != null ? `${c.onboarding_days}d onboard` : 'No data'}
                    {c.lead_to_sale_pct != null ? ` · ${c.lead_to_sale_pct}% close` : ''}
                  </p>
                </div>
              ))}
            </div>
          </AnalyticsCard>

          {/* Rooftop Performance Matrix (was Panel D) */}
          <AnalyticsCard padded={false}>
            <div className="border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
              <div className="flex items-start justify-between gap-3">
                <CardHeading
                  icon={Building2}
                  iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
                  title="Rooftop Performance Matrix"
                  subtitle="Rank stores. Spot execution gaps instantly."
                />
                <span className="shrink-0 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[color:var(--t2)]">
                  {data.stores.length}
                </span>
              </div>
            </div>
            <div className="min-h-0 overflow-x-auto">
              <Table className="min-w-[680px] text-left text-[13px]" containerClassName="overflow-visible">
                <TableHeader>
                  <TeamTableHeadRow>
                    <TeamTableHeadCell>Store</TeamTableHeadCell>
                    <TeamTableHeadCell>Brand</TeamTableHeadCell>
                    <TeamTableHeadCell>Active hires</TeamTableHeadCell>
                    <TeamTableHeadCell>Onboarding speed</TeamTableHeadCell>
                    <TeamTableHeadCell>Modules</TeamTableHeadCell>
                    <TeamTableHeadCell>Retention risk</TeamTableHeadCell>
                  </TeamTableHeadRow>
                </TableHeader>
                <TableBody>
                  {data.stores.length === 0 ? (
                    <TeamTableDataRow index={0} className="hover:bg-transparent">
                      <TeamTableCell colSpan={6} className={A_META}>
                        No stores yet. Add a location to start.
                      </TeamTableCell>
                    </TeamTableDataRow>
                  ) : (
                    data.stores.map((s, index) => (
                      <TeamTableDataRow key={s.dealership_id} index={index}>
                        <TeamTableCell compact className="font-medium">{s.dealership_name}</TeamTableCell>
                        <TeamTableCell compact className="text-[color:var(--t2)]">{s.brand}</TeamTableCell>
                        <TeamTableCell compact className="tabular-nums">{s.active_new_hires}</TeamTableCell>
                        <TeamTableCell compact>
                          <ToneChip tone={s.avg_onboarding_days == null ? 'neutral' : s.avg_onboarding_days <= 14 ? 'green' : s.avg_onboarding_days <= 21 ? 'amber' : 'red'}>
                            {s.avg_onboarding_days == null ? '—' : `${s.avg_onboarding_days}d`}
                          </ToneChip>
                        </TeamTableCell>
                        <TeamTableCell compact>
                          <ToneChip tone={s.module_completion_pct >= 70 ? 'green' : s.module_completion_pct >= 50 ? 'amber' : 'red'}>
                            {s.module_completion_pct}%
                          </ToneChip>
                        </TeamTableCell>
                        <TeamTableCell compact>
                          <ToneChip tone={riskTone(s.risk)}>
                            {s.risk}
                          </ToneChip>
                        </TeamTableCell>
                      </TeamTableDataRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
            <div className="px-5 py-3 sm:px-6">
              <Link
                href="/owner/benchmarking"
                className="text-[12px] font-medium text-[color:var(--blue)] hover:underline"
              >
                Full benchmarking report →
              </Link>
            </div>
          </AnalyticsCard>
        </div>

        {/* ── Intelligence Pinpointers ──────────────────────────────── */}
        <FingerprintIntelPanel
          data={
            data.fingerprints ?? {
              rep_readiness: [],
              manager_friction: [],
              product_gaps: [],
            }
          }
        />

        {/* ── Video vs Fallback ─────────────────────────────────────── */}
        <AnalyticsCard>
          <CardHeading
            icon={Clapperboard}
            iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
            title="Video vs Fallback Lessons"
            subtitle="Stores on carousels and scenarios compared with video stores."
          />
          <p className={cn('mt-4', A_BODY)}>{data.fallback.note}</p>
          <p className={cn('mt-2', A_META)}>
            Video {data.fallback.video_stores_completion_pct}% · Fallback{' '}
            {data.fallback.fallback_stores_completion_pct}%
          </p>
        </AnalyticsCard>

        {/* ── Broadcast ────────────────────────────────────────────── */}
        <AnalyticsCard>
          <CardHeading
            icon={Megaphone}
            iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
            title="Broadcast to all stores"
            subtitle="Sits on top of local brand. Does not change store DNA."
          />
          <form
            className="mt-5 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (title.trim() && body.trim()) announce.mutate();
            }}
          >
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Subject line"
              className={SETTINGS_INPUT_CLASS}
            />
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={3}
              placeholder="Keep it short — store managers will see this in their inbox."
              className={cn(SETTINGS_INPUT_CLASS, 'h-auto min-h-[88px] py-2.5')}
            />
            <div className="flex items-center gap-3">
              <button type="submit" className={SETTINGS_PRIMARY_BUTTON} disabled={announce.isPending}>
                {announce.isPending ? 'Posting…' : 'Post to all managers'}
              </button>
              {data.announcements.length > 0 && (
                <span className={A_META}>{data.announcements.length} previous broadcast{data.announcements.length !== 1 ? 's' : ''}</span>
              )}
            </div>
          </form>
        </AnalyticsCard>

        {/* ── Footer actions ────────────────────────────────────────── */}
        <div className="flex items-center gap-4 border-t border-[color:var(--line2)] pt-2">
          <button
            type="button"
            onClick={() => void downloadReport()}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
          >
            <Download className="size-3.5" aria-hidden />
            Download board report (CSV)
          </button>
          <Link
            href="/owner/benchmarking"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
          >
            <TrendingUp className="size-3.5" aria-hidden />
            Full benchmarking
          </Link>
        </div>
      </ViewMotion>
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}
