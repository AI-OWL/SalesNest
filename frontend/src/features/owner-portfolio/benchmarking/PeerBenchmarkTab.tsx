'use client';

import { useMemo } from 'react';
import { Gauge, Layers, TrendingDown, TrendingUp } from 'lucide-react';
import { CardHeading } from '@/components/analytics/analyticsUi';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import {
  formatMoneyShort,
  type BenchmarkingModel,
  type PeerBenchmarkMetric,
} from '@/features/owner-portfolio/benchmarking/model';

function formatMetricValue(m: PeerBenchmarkMetric, value: number) {
  if (m.unit === 'days') return `${Math.round(value)}d`;
  if (m.unit === 'money') return formatMoneyShort(value);
  if (m.unit === 'pct') return `${value}%`;
  return String(Math.round(value));
}

function PeerGaugeCard({ metric }: { metric: PeerBenchmarkMetric }) {
  const ahead = metric.vsPeerDelta >= 0;

  const scaleMax = useMemo(() => {
    const vals = [metric.you, metric.peerMedian, metric.topQuartile];
    if (metric.lowerIsBetter) {
      // Invert for bar fill so "better" still reads fuller to the right of context markers
      return Math.max(...vals) * 1.25;
    }
    return Math.max(...vals) * 1.15;
  }, [metric]);

  const pct = (v: number) => {
    if (scaleMax <= 0) return 0;
    if (metric.lowerIsBetter) {
      // Map lower values to longer bars (performance framing)
      const inverted = scaleMax - v;
      return Math.max(6, Math.min(100, (inverted / scaleMax) * 100));
    }
    return Math.max(6, Math.min(100, (v / scaleMax) * 100));
  };

  const rows = [
    {
      key: 'you',
      label: 'You',
      value: metric.you,
      fill: ahead ? 'bg-[color:var(--g)]' : 'bg-[color:var(--a)]',
      track: ahead
        ? 'bg-[color:color-mix(in_oklab,var(--g)_12%,var(--s4))]'
        : 'bg-[color:color-mix(in_oklab,var(--a)_12%,var(--s4))]',
      text: ahead ? 'text-[color:var(--g)]' : 'text-[color:var(--a)]',
    },
    {
      key: 'median',
      label: 'Peer median',
      value: metric.peerMedian,
      fill: 'bg-[color:var(--blue)]',
      track: 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s4))]',
      text: 'text-[color:var(--blue)]',
    },
    {
      key: 'top',
      label: 'Top quartile',
      value: metric.topQuartile,
      fill: 'bg-[color:var(--t2)]',
      track: 'bg-[color:var(--s4)]',
      text: 'text-[color:var(--t1)]',
    },
  ] as const;

  return (
    <PeoplePanel className="flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
            {metric.label}
          </p>
          <p className={cn('mt-1 text-[26px] font-bold tabular-nums tracking-[-0.03em]', rows[0].text)}>
            {formatMetricValue(metric, metric.you)}
          </p>
          <p className="mt-1 text-[12px] text-[color:var(--t2)]">{metric.vsPeerLabel}</p>
        </div>
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold',
            ahead
              ? 'bg-[color:color-mix(in_oklab,var(--g)_14%,var(--s4))] text-[color:var(--g)]'
              : 'bg-[color:color-mix(in_oklab,var(--a)_14%,var(--s4))] text-[color:var(--a)]',
          )}
        >
          {ahead ? (
            <TrendingUp className="size-3.5" aria-hidden />
          ) : (
            <TrendingDown className="size-3.5" aria-hidden />
          )}
          {ahead ? 'On pace' : 'Behind'}
        </span>
      </div>

      <div className="mt-5 space-y-3.5">
        {rows.map((row) => (
          <div key={row.key}>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="text-[12px] text-[color:var(--t2)]">{row.label}</span>
              <span className={cn('text-[12.5px] font-semibold tabular-nums', row.text)}>
                {formatMetricValue(metric, row.value)}
              </span>
            </div>
            <div className={cn('h-2 w-full overflow-hidden rounded-full', row.track)}>
              <div
                className={cn('h-full rounded-full transition-[width] duration-500', row.fill)}
                style={{ width: `${pct(row.value)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </PeoplePanel>
  );
}

export function PeerBenchmarkTab({ model }: { model: BenchmarkingModel }) {
  const behindCount = model.peerMetrics.filter((m) => m.vsPeerDelta < 0).length;
  const ramp = model.peerMetrics.find((m) => m.id === 'ramp');

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="text-[12.5px] text-[color:var(--t2)]">
        Anonymized platform benchmarks for dealership groups of similar size (
        {model.peerSizeBand}). Comparative bars only — no competitor names or raw peer lists.
      </p>

      <PeopleKpiRow
        metrics={[
          {
            title: 'Your avg ramp',
            value: ramp ? `${ramp.you}d` : '—',
            caption: ramp
              ? `Platform median: ${ramp.peerMedian}d · top quartile: ${ramp.topQuartile}d`
              : '—',
            icon: Gauge,
            iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
            valueClassName:
              ramp && ramp.vsPeerDelta < 0 ? 'text-[color:var(--a)]' : 'text-[color:var(--g)]',
          },
          {
            title: 'Peer band',
            value: String(model.storeCount),
            caption: model.peerSizeBand,
            icon: Layers,
            iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
          },
          {
            title: 'Categories behind',
            value: `${behindCount}/4`,
            caption: 'Where peer median beats you',
            icon: TrendingDown,
            iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
            valueClassName: behindCount > 0 ? 'text-[color:var(--a)]' : undefined,
          },
        ]}
      />

      {ramp ? (
        <PeoplePanel>
          <CardHeading
            icon={Gauge}
            iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
            title="Headline comparison"
            subtitle="Plain-language answer to “am I falling behind the market?”"
          />
          <blockquote className="mt-4 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-4 py-4 sm:px-5">
            <p className="text-[15px] leading-relaxed text-[color:var(--t1)]">
              Your average ramp time:{' '}
              <span className="font-semibold tabular-nums">{ramp.you} days</span>. Platform median
              (dealership groups, similar size):{' '}
              <span className="font-semibold tabular-nums">{ramp.peerMedian} days</span>
              {ramp.vsPeerDelta < 0 ? (
                <>
                  {' '}
                  — you are{' '}
                  <span className="font-semibold text-[color:var(--a)]">
                    {Math.abs(Math.round(ramp.vsPeerDelta))} days behind
                  </span>
                  .
                </>
              ) : (
                <>
                  {' '}
                  — you are{' '}
                  <span className="font-semibold text-[color:var(--g)]">
                    {Math.abs(Math.round(ramp.vsPeerDelta))} days ahead
                  </span>
                  .
                </>
              )}
            </p>
          </blockquote>
        </PeoplePanel>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {model.peerMetrics.map((m) => (
          <PeerGaugeCard key={m.id} metric={m} />
        ))}
      </div>
    </div>
  );
}
