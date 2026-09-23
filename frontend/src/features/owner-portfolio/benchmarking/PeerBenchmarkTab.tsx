'use client';

import { useMemo } from 'react';
import {
  GraduationCap,
  Timer,
  UserMinus,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { CardHeading } from '@/components/analytics/analyticsUi';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import {
  OwnerSelectBranchEmpty,
  useOwnerActiveBranch,
} from '@/features/owner-portfolio/branch';
import {
  type BenchmarkingModel,
  type PeerBenchmarkMetric,
  type PeerMetricId,
} from '@/features/owner-portfolio/benchmarking/model';

function formatMetricValue(m: PeerBenchmarkMetric, value: number) {
  if (m.unit === 'days') return `${Math.round(value)}d`;
  if (m.unit === 'pct') return `${Math.round(value * 10) / 10}%`;
  return String(Math.round(value));
}

function clampPct(n: number) {
  return Math.max(0, Math.min(100, n));
}

function positionPct(value: number, min: number, max: number) {
  if (max <= min) return 50;
  return clampPct(((value - min) / (max - min)) * 100);
}

/** Keep axis labels from stacking on top of each other. */
function spreadLabels(a: number, b: number, minGap = 24): [number, number] {
  if (Math.abs(a - b) >= minGap) return [a, b];
  const mid = (a + b) / 2;
  return [clampPct(mid - minGap / 2), clampPct(mid + minGap / 2)];
}

function aheadOfMedian(metric: PeerBenchmarkMetric): boolean | null {
  if (metric.you == null || metric.peerMedian == null) return null;
  const raw = metric.lowerIsBetter
    ? metric.peerMedian - metric.you
    : metric.you - metric.peerMedian;
  return raw >= 0;
}

const METRIC_META: Record<
  PeerMetricId,
  { icon: LucideIcon; iconShell: string }
> = {
  ramp: { icon: Timer, iconShell: WORKSPACE_KPI_ICON_SHELL.sky },
  readiness: { icon: GraduationCap, iconShell: WORKSPACE_KPI_ICON_SHELL.emerald },
  turnover: { icon: UserMinus, iconShell: WORKSPACE_KPI_ICON_SHELL.orange },
};

/**
 * Bullet gauge: separate card per metric, vivid gradient track, You pin.
 */
function PeerMetricCard({ metric }: { metric: PeerBenchmarkMetric }) {
  // Same track color on every card: brand blue intensity ramp, not status gradient
  const gradient =
    'linear-gradient(90deg, color-mix(in oklab, var(--blue) 28%, var(--s4)), color-mix(in oklab, var(--blue) 55%, var(--s4)), color-mix(in oklab, var(--blue) 88%, var(--s4)))';

  const youPct =
    metric.you != null ? positionPct(metric.you, metric.scaleMin, metric.scaleMax) : null;
  const medianPctRaw =
    metric.peerMedian != null
      ? positionPct(metric.peerMedian, metric.scaleMin, metric.scaleMax)
      : null;
  const topPctRaw =
    metric.topQuartile != null
      ? positionPct(metric.topQuartile, metric.scaleMin, metric.scaleMax)
      : null;

  const showGauge =
    metric.peerAvailable && metric.you != null && medianPctRaw != null && topPctRaw != null;

  const [medianLabelPct, topLabelPct] =
    medianPctRaw != null && topPctRaw != null
      ? spreadLabels(medianPctRaw, topPctRaw)
      : [medianPctRaw, topPctRaw];

  const ahead = aheadOfMedian(metric);
  const meta = METRIC_META[metric.id];
  const Icon = meta.icon;

  return (
    <PeoplePanel
      className={cn(
        showGauge && ahead === false && 'ring-1 ring-[color:color-mix(in_oklab,var(--a)_35%,transparent)]',
      )}
    >
      <CardHeading
        icon={Icon}
        iconShell={meta.iconShell}
        title={metric.label}
        subtitle={metric.directionHint}
        action={
          <div className="text-right">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
              You
            </p>
            <p
              className={cn(
                'mt-0.5 text-[28px] font-bold tabular-nums leading-none tracking-[-0.04em]',
                metric.you == null
                  ? 'text-[color:var(--t2)]'
                  : ahead === false
                    ? 'text-[color:var(--a)]'
                    : 'text-[color:var(--t1)]',
              )}
            >
              {metric.you == null ? '0' : formatMetricValue(metric, metric.you)}
            </p>
          </div>
        }
      />

      {!showGauge ? (
        <div className="mt-5 flex min-h-[56px] items-center rounded-[10px] border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-4 py-3.5">
          <p className="text-[12.5px] leading-relaxed text-[color:var(--t2)]">
            {metric.you == null
              ? 'Source feed not connected yet: this metric stays blank until data lands.'
              : 'Need more rooftops with this metric before median and top-quartile ticks can draw.'}
          </p>
        </div>
      ) : (
        <>
          <div className="relative mt-6 px-1 pt-3 pb-1.5">
            {/* Soft under-glow so the bar doesn’t sit flat */}
            <div
              className="pointer-events-none absolute inset-x-1 top-[10px] h-[14px] rounded-full opacity-40 blur-[6px]"
              style={{ background: gradient }}
              aria-hidden
            />
            <div
              className="relative h-2.5 w-full rounded-full shadow-[inset_0_1px_2px_rgba(0,0,0,0.12)]"
              style={{ background: gradient }}
              role="img"
              aria-label={`${metric.label} peer gauge`}
            />
            {medianPctRaw != null ? (
              <span
                className="absolute top-[12px] h-2.5 w-[2px] -translate-x-1/2 rounded-full bg-[color:var(--t1)] opacity-55"
                style={{ left: `${medianPctRaw}%` }}
                aria-hidden
              />
            ) : null}
            {topPctRaw != null ? (
              <span
                className="absolute top-[12px] h-2.5 w-[2px] -translate-x-1/2 rounded-full bg-[color:var(--t1)] opacity-55"
                style={{ left: `${topPctRaw}%` }}
                aria-hidden
              />
            ) : null}
            {youPct != null ? (
              <span
                className="absolute top-[calc(0.75rem+5px)] size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[color:var(--t1)] shadow-[0_2px_8px_rgba(0,0,0,0.28)]"
                style={{
                  left: `${youPct}%`,
                  border: '3px solid var(--s3)',
                  boxSizing: 'content-box',
                }}
                aria-label={`You: ${formatMetricValue(metric, metric.you!)}`}
              />
            ) : null}
          </div>

          <div className="relative mt-2.5 h-[18px] px-1 text-[11.5px] font-medium text-[color:var(--t2)]">
            {medianLabelPct != null && metric.peerMedian != null ? (
              <span
                className="absolute max-w-[48%] truncate -translate-x-1/2"
                style={{ left: `${medianLabelPct}%` }}
                title={`${metric.peerSource === 'portfolio' ? 'Group median' : 'Median'} · ${formatMetricValue(metric, metric.peerMedian)}`}
              >
                {metric.peerSource === 'portfolio' ? 'Group median' : 'Median'} ·{' '}
                {formatMetricValue(metric, metric.peerMedian)}
              </span>
            ) : null}
            {topLabelPct != null && metric.topQuartile != null ? (
              <span
                className="absolute max-w-[48%] truncate -translate-x-1/2"
                style={{ left: `${topLabelPct}%` }}
                title={`Top quartile · ${formatMetricValue(metric, metric.topQuartile)}`}
              >
                Top quartile · {formatMetricValue(metric, metric.topQuartile)}
              </span>
            ) : null}
          </div>

          {metric.gapSentence ? (
            <p className="mt-4 border-t border-[color:var(--line2)] pt-3.5 text-[12.5px] leading-relaxed text-[color:var(--t2)]">
              {metric.gapSentence}
            </p>
          ) : null}

          <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[color:var(--t2)]">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="size-2.5 rounded-full bg-[color:var(--t1)]"
                style={{ border: '2px solid var(--s3)', boxSizing: 'content-box' }}
                aria-hidden
              />
              You
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-[2px] rounded-full bg-[color:var(--t1)] opacity-55" aria-hidden />
              Median / top quartile
            </span>
          </div>
        </>
      )}
    </PeoplePanel>
  );
}

export function PeerBenchmarkTab({ model }: { model: BenchmarkingModel }) {
  const { active } = useOwnerActiveBranch();
  const current = active
    ? model.leaderboard.find((r) => r.id === active.id || r.store === active.name) ?? null
    : null;

  const peerMetrics = useMemo(
    () =>
      model.peerMetrics.map((m) => {
        if (!current) return m;
        const you =
          m.id === 'ramp'
            ? current.rampDays
            : m.id === 'readiness'
              ? current.readinessAvg
              : current.turnoverRate;
        return { ...m, you };
      }),
    [model.peerMetrics, current],
  );

  const anyPeer = useMemo(
    () => peerMetrics.some((m) => m.peerAvailable),
    [peerMetrics],
  );
  const anyYou = useMemo(
    () => peerMetrics.some((m) => m.you != null),
    [peerMetrics],
  );

  const ordered = useMemo(() => {
    return [...peerMetrics].sort((a, b) => {
      const score = (m: PeerBenchmarkMetric) =>
        m.peerAvailable ? 0 : m.you != null ? 1 : 2;
      return score(a) - score(b);
    });
  }, [peerMetrics]);

  const liveCount = ordered.filter((m) => m.peerAvailable).length;
  const behindCount = ordered.filter((m) => aheadOfMedian(m) === false).length;

  if (!active) {
    return <OwnerSelectBranchEmpty tabName="Peer Benchmark" />;
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-2xl text-[12.5px] leading-relaxed text-[color:var(--t2)]">
          Where {active.name} sits vs group median and top quartile: aggregated only, never named competitors.
          {anyPeer
            ? ' Platform peer cohorts aren’t wired yet; ticks use your own rooftops for now.'
            : null}
        </p>
        {anyPeer || anyYou ? (
          <p className="text-[12px] text-[color:var(--t2)]">
            {liveCount} live
            {behindCount > 0 ? ` · ${behindCount} behind median` : liveCount > 0 ? ' · on pace' : null}
            <span className="mx-1.5 opacity-40">·</span>
            {model.peerSizeBand}
          </p>
        ) : null}
      </div>

      {!anyYou && !anyPeer ? (
        <PeoplePanel>
          <PeopleEmptyState
            icon={Users}
            title="Peer benchmarks not available yet"
            detail={model.peerCohortNote}
          />
        </PeoplePanel>
      ) : (
        <div className="grid gap-4 sm:grid-cols-1 xl:grid-cols-2">
          {ordered.map((m) => (
            <PeerMetricCard key={m.id} metric={m} />
          ))}
        </div>
      )}
    </div>
  );
}
