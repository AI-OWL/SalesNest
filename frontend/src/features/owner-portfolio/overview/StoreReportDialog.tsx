'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TrendSparkline } from '@/components/analytics/analyticsUi';
import { fetchStoreReport, type StoreReport } from '@/features/owner-portfolio/api';
import { shortOwnerCopy } from '@/features/owner-portfolio/ownerPanelShort';
import {
  formatAsOf,
  healthScoreTrendSeries,
  healthTrendStroke,
  inviteManagerHref,
} from './storeSort';
import { OwnerSideDrawer } from './OwnerSideDrawer';

function bandLabel(band: string): string {
  if (band === 'red') return 'On fire';
  if (band === 'yellow') return 'Watch';
  return 'Healthy';
}

function bandTone(band: string): 'bad' | 'warn' | 'good' {
  if (band === 'red') return 'bad';
  if (band === 'yellow') return 'warn';
  return 'good';
}

function BandBadge({ band }: { band: string }) {
  const tone = bandTone(band);
  return (
    <span
      className={cn(
        'rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
        tone === 'bad' && 'bg-[color:var(--rt)] text-[color:var(--r)]',
        tone === 'warn' && 'bg-[color:var(--at)] text-[color:var(--a)]',
        tone === 'good' && 'bg-[color:var(--gt)] text-[color:var(--g)]',
      )}
    >
      {bandLabel(band)}
    </span>
  );
}

function StatPills({ stats }: { stats: { label: string; value: string }[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {stats.map((s) => (
        <div
          key={s.label}
          className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)]/80 px-3 py-1.5"
        >
          <span className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
            {s.label}
          </span>
          <span className="ml-1.5 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
            {s.value}
          </span>
        </div>
      ))}
    </div>
  );
}

function CompactReportBody({ report }: { report: StoreReport }) {
  const series = healthScoreTrendSeries(report.health_score, report.trend_7d);
  const delta = report.trend_7d;
  const deltaLabel = delta > 0 ? `+${delta}` : delta < 0 ? String(delta) : '0';
  const deltaTone =
    delta > 0
      ? 'text-[color:var(--g)]'
      : delta < 0
        ? 'text-[color:var(--r)]'
        : 'text-[color:var(--t3)]';

  const stats: { label: string; value: string }[] = [
    { label: 'Modules', value: `${Math.round(report.module_completion_pct)}%` },
    { label: 'Flagged', value: report.flagged_reps > 0 ? String(report.flagged_reps) : '—' },
    { label: 'Team', value: String(report.headcount) },
  ];
  if (report.new_hires_active > 0) {
    stats.push({ label: 'New hires', value: String(report.new_hires_active) });
  }
  if (report.avg_quiz_score != null && report.avg_quiz_score > 0) {
    stats.push({ label: 'Quiz avg', value: String(Math.round(report.avg_quiz_score)) });
  }

  const topRisks = report.open_risks.slice(0, 2);
  const nextStep = shortOwnerCopy(
    report.open_risks[0]?.primary_action ||
      report.analysis[0] ||
      (report.flagged_reps > 0
        ? 'Open Coaching Actions and work flagged reps first.'
        : 'Share playbooks from a healthy store if modules lag.'),
    120,
  );

  const managerName = report.manager?.full_name?.trim() || report.manager?.email;

  return (
    <div className="flex min-h-full flex-col gap-5 pb-2">
      <div
        className={cn(
          'rounded-[14px] border border-[color:var(--line2)] px-4 py-4',
          'bg-gradient-to-br from-[color:var(--s2)]/70 via-[color:var(--s1)]/40 to-transparent',
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
              Health score
            </p>
            <p
              className={cn(
                'mt-1 text-4xl font-bold tabular-nums tracking-[-0.04em]',
                report.health_score < 50 ? 'text-[color:var(--r)]' : 'text-[color:var(--t1)]',
              )}
            >
              {report.health_score}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <BandBadge band={report.health_band} />
              <span className={cn('text-sn-xs font-semibold tabular-nums', deltaTone)}>
                {deltaLabel}
                <span className="ml-1 font-medium text-[color:var(--t3)]">7d</span>
              </span>
            </div>
          </div>
          <div className="w-[88px] shrink-0 pt-1">
            <TrendSparkline values={series} stroke={healthTrendStroke(delta)} className="w-full" />
          </div>
        </div>
        <p className="mt-3 text-sn-xs text-[color:var(--t3)]">{formatAsOf(report.as_of)}</p>
      </div>

      <StatPills stats={stats.slice(0, 4)} />

      <section className="rounded-[12px] border border-[color:var(--line2)]/90 bg-[color:var(--s1)]/40 p-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
          Manager
        </p>
        {managerName ? (
          <p className="mt-1 text-sn-sm font-semibold text-[color:var(--t1)]">{managerName}</p>
        ) : (
          <Link
            href={inviteManagerHref(report.dealership_id)}
            className="mt-1 inline-flex items-center gap-1.5 text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
          >
            <UserPlus className="size-3.5" aria-hidden />
            Invite manager
          </Link>
        )}
      </section>

      {topRisks.length > 0 ? (
        <section>
          <h3 className="mb-2.5 text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
            Open risks
          </h3>
          <div className="space-y-2">
            {topRisks.map((r) => (
              <div
                key={r.id}
                className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)]/60 p-3"
              >
                <p className="text-sn-sm font-semibold text-[color:var(--t1)]">
                  {shortOwnerCopy(r.risk_type, 48)}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="rounded-md bg-[color:var(--s3)]/90 px-2 py-0.5 text-[11px] font-medium tabular-nums text-[color:var(--t2)]">
                    P{r.priority_score}
                  </span>
                  {r.primary_action ? (
                    <span className="rounded-md bg-[color:var(--s3)]/90 px-2 py-0.5 text-[11px] font-medium text-[color:var(--t2)]">
                      {shortOwnerCopy(r.primary_action, 36)}
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
            {report.open_risks.length > 2 ? (
              <p className="text-sn-xs text-[color:var(--t3)]">
                +{report.open_risks.length - 2} more on the Risks tab
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      <footer className="mt-auto rounded-[12px] border border-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s1))] px-3.5 py-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">
          Do this next
        </p>
        <p className="mt-1 text-sn-sm leading-snug text-[color:var(--t1)]">{nextStep}</p>
      </footer>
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
    : undefined;

  return (
    <OwnerSideDrawer
      open={open}
      onClose={() => onOpenChange(false)}
      title={report.data?.dealership_name ?? 'Store'}
      subtitle={place}
      widthClassName="max-w-md"
    >
      {report.isLoading ? (
        <p className="text-sn-sm text-[color:var(--t2)]">Loading…</p>
      ) : report.error || !report.data ? (
        <p className="text-sn-sm text-[color:var(--t2)]">Could not load this store. Try again.</p>
      ) : (
        <CompactReportBody report={report.data} />
      )}
    </OwnerSideDrawer>
  );
}
