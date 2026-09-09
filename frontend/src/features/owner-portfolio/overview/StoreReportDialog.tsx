'use client';

import { type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  DollarSign,
  GraduationCap,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { fetchStoreReport, type StoreReport } from '@/features/owner-portfolio/api';
import { formatAsOf, formatUsdCompact, formatUsdExact } from './storeSort';
import { OwnerSideDrawer } from './OwnerSideDrawer';

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5">
      <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
        {label}
      </p>
      <p className="mt-1 text-[18px] font-semibold tabular-nums tracking-[-0.02em] text-[color:var(--t1)]">
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-[11px] text-[color:var(--t3)]">{hint}</p> : null}
    </div>
  );
}

function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof Users;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2.5">
      <h3 className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t3)]">
        <Icon className="size-3.5" aria-hidden />
        {title}
      </h3>
      {children}
    </section>
  );
}

function ReportBody({ report }: { report: StoreReport }) {
  const place = [report.city, report.region].filter(Boolean).join(', ') || report.region;
  const net = report.estimated_gross_profit_mtd - report.cost_of_open_risk_usd;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[13px] text-[color:var(--t2)]">
            {[report.brand, place].filter(Boolean).join(' · ')}
          </p>
          <p className="mt-1 text-[12px] text-[color:var(--t3)]">{formatAsOf(report.as_of)}</p>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
            Health
          </p>
          <p
            className={cn(
              'text-[28px] font-semibold tabular-nums tracking-[-0.03em]',
              report.health_score < 50 ? 'text-[color:var(--r)]' : 'text-[color:var(--t1)]',
            )}
          >
            {report.health_score}
          </p>
          <p className="text-[12px] text-[color:var(--t3)]">
            7-day {report.trend_7d > 0 ? '+' : ''}
            {report.trend_7d}%
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Revenue MTD" value={formatUsdCompact(report.revenue_mtd)} hint={`${Math.round(report.revenue_vs_target_pct)}% of target`} />
        <Stat label="Est. gross profit" value={formatUsdCompact(report.estimated_gross_profit_mtd)} hint="~22% margin proxy" />
        <Stat label="Open risk cost" value={formatUsdCompact(report.cost_of_open_risk_usd)} hint="This week exposure" />
        <Stat
          label="Net after risk"
          value={formatUsdCompact(net)}
          hint={`${report.deals_closed_mtd} deals est.`}
        />
      </div>

      <Section title="Money & performance" icon={DollarSign}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-[13px]">
          <div>
            <p className="text-[color:var(--t3)]">Target</p>
            <p className="font-medium tabular-nums text-[color:var(--t1)]">
              {formatUsdExact(report.revenue_target)}
            </p>
          </div>
          <div>
            <p className="text-[color:var(--t3)]">Lead → sale</p>
            <p className="font-medium tabular-nums text-[color:var(--t1)]">
              {report.lead_to_sale_pct != null ? `${report.lead_to_sale_pct.toFixed(1)}%` : '—'}
            </p>
          </div>
          <div>
            <p className="text-[color:var(--t3)]">CSI</p>
            <p className="font-medium tabular-nums text-[color:var(--t1)]">
              {report.csi_score != null ? report.csi_score.toFixed(1) : '—'}
            </p>
          </div>
          <div>
            <p className="text-[color:var(--t3)]">Deals cracked (est.)</p>
            <p className="font-medium tabular-nums text-[color:var(--t1)]">
              {report.deals_closed_mtd}
            </p>
          </div>
        </div>
      </Section>

      <Section title="People & manager" icon={Users}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Headcount" value={String(report.headcount)} />
          <Stat label="Reps" value={String(report.reps_count)} hint={`${report.admins_count} admin/manager`} />
          <Stat label="New hires" value={String(report.new_hires_active)} />
          <Stat label="Flagged" value={String(report.flagged_reps)} />
        </div>
        <div className="rounded-lg border border-[color:var(--line2)] px-3 py-2.5">
          <p className="text-[11px] text-[color:var(--t3)]">Branch manager</p>
          {report.manager ? (
            <p className="mt-0.5 text-[14px] font-medium text-[color:var(--t1)]">
              {report.manager.full_name || report.manager.email}
              <span className="ml-2 text-[12px] font-normal text-[color:var(--t3)]">
                {report.manager.email}
              </span>
            </p>
          ) : (
            <p className="mt-0.5 text-[14px] text-[color:var(--t2)]">No manager assigned</p>
          )}
        </div>
        {report.team.length > 0 ? (
          <ul className="max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-[color:var(--line2)] px-3 py-2">
            {report.team.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-2 text-[13px]"
              >
                <span className="min-w-0 truncate text-[color:var(--t1)]">
                  {p.full_name || p.email}
                </span>
                <span className="shrink-0 text-[11px] uppercase tracking-wide text-[color:var(--t3)]">
                  {p.role}
                  {p.training_status ? ` · ${p.training_status.replace('_', ' ')}` : ''}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </Section>

      <Section title="Training & new hires" icon={GraduationCap}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="In training" value={String(report.people_in_training)} />
          <Stat label="Completed" value={String(report.people_completed)} />
          <Stat
            label="Module completion"
            value={`${Math.round(report.module_completion_pct)}%`}
          />
          <Stat
            label="Avg quiz"
            value={report.avg_quiz_score != null ? `${Math.round(report.avg_quiz_score)}` : '—'}
            hint={
              report.avg_onboarding_days != null
                ? `Ramp ${report.avg_onboarding_days.toFixed(0)}d`
                : undefined
            }
          />
        </div>
        {report.trainees.length > 0 ? (
          <ul className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-[color:var(--line2)] px-3 py-2">
            {report.trainees.map((t, i) => (
              <li key={`${t.name}-${i}`} className="text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[color:var(--t1)]">{t.name}</span>
                  <span className="text-[11px] text-[color:var(--t3)]">
                    {t.status.replace('_', ' ')}
                    {t.days_in_ramp != null ? ` · ${t.days_in_ramp}d` : ''}
                  </span>
                </div>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-[color:var(--s1)]">
                  <div
                    className="h-full rounded-full bg-[color:var(--t2)]/50"
                    style={{ width: `${Math.min(100, t.progress_pct)}%` }}
                  />
                </div>
                <p className="mt-0.5 text-[11px] text-[color:var(--t3)]">
                  {t.modules_done}/{t.modules_total || '—'} modules · {Math.round(t.progress_pct)}%
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-[color:var(--t3)]">
            No active enrollments yet — {report.new_hires_active} new hire
            {report.new_hires_active !== 1 ? 's' : ''} tracked via overlay metrics.
          </p>
        )}
      </Section>

      {report.open_risks.length > 0 ? (
        <Section title="Open risks" icon={TrendingUp}>
          <ul className="space-y-2">
            {report.open_risks.map((r) => (
              <li
                key={r.id}
                className="rounded-lg border border-[color:var(--line2)] px-3 py-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[color:var(--t1)]">{r.risk_type}</p>
                    <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">{r.root_cause}</p>
                  </div>
                  <p className="shrink-0 text-[14px] font-semibold tabular-nums text-[color:var(--t1)]">
                    {formatUsdCompact(r.impact_usd)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title="Owner analysis" icon={Building2}>
        <ul className="space-y-2">
          {report.analysis.map((line) => (
            <li
              key={line}
              className="border-l-2 border-[color:var(--line2)] pl-3 text-[13px] leading-snug text-[color:var(--t2)]"
            >
              {line}
            </li>
          ))}
        </ul>
        {report.dna_completion_pct != null || report.dna_days_ago != null ? (
          <p className="text-[12px] text-[color:var(--t3)]">
            DNA{' '}
            {report.dna_completion_pct != null
              ? `${Math.round(report.dna_completion_pct)}% complete`
              : 'tracked'}
            {report.dna_days_ago != null
              ? ` · last update ${report.dna_days_ago === 0 ? 'today' : `${report.dna_days_ago}d ago`}`
              : ''}
          </p>
        ) : null}
      </Section>
    </div>
  );
}

export function StoreReportDialog({
  dealershipId,
  open,
  onOpenChange,
}: {
  dealershipId: string | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const report = useQuery({
    queryKey: ['owner-store-report', dealershipId],
    enabled: open && Boolean(dealershipId),
    queryFn: async () => {
      if (!dealershipId) throw new Error('Missing store');
      const res = await fetchStoreReport(dealershipId);
      if (res.error || !res.data) throw new Error(res.error || 'Could not load store report');
      return res.data;
    },
  });

  const place = report.data
    ? [report.data.brand, report.data.city, report.data.region].filter(Boolean).join(' · ')
    : 'Full owner view — money, people, training, risks, and analysis.';

  return (
    <OwnerSideDrawer
      open={open}
      onClose={() => onOpenChange(false)}
      title={report.data?.dealership_name ?? 'Branch report'}
      subtitle={place}
      widthClassName="max-w-2xl"
    >
      {report.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-[color:var(--s3)]" />
          ))}
        </div>
      ) : report.error || !report.data ? (
        <p className="text-[14px] text-[color:var(--t2)]">
          Could not load this branch report. Try again.
        </p>
      ) : (
        <div className="space-y-5 pb-6">
          <ReportBody report={report.data} />
          <p className="inline-flex items-center gap-1.5 text-[12px] text-[color:var(--t3)]">
            <UserPlus className="size-3.5" aria-hidden />
            Invite or message managers from Team &amp; Managers
          </p>
        </div>
      )}
    </OwnerSideDrawer>
  );
}
