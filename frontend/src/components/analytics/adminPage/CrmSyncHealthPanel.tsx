'use client';

import { useEffect, useMemo, useState } from 'react';
import { A_META, EmptyPanel, ToneChip } from '@/components/analytics/analyticsUi';
import { AdminBlock } from '@/components/analytics/adminPage/adminAnalyticsShared';
import { DonutChart, type DonutChartSegment } from '@/components/ui/donut-chart';
import {
  connectionTone,
  healthFill,
  type ConnectionHealth,
  type ConnectionHealthBucket,
  type CrmSyncSummary,
} from '@/lib/analytics/crmAnalyticsDerived';
import { cn } from '@/lib/utils';

const HEALTH_TONE: Record<ConnectionHealth, 'green' | 'amber' | 'red' | 'neutral'> = {
  healthy: 'green',
  warning: 'amber',
  error: 'red',
  inactive: 'neutral',
};

const ALL_HEALTH: ConnectionHealth[] = ['error', 'warning', 'healthy', 'inactive'];

type Props = {
  buckets: ConnectionHealthBucket[];
  summary: CrmSyncSummary;
  className?: string;
};

export function CrmSyncHealthPanel({ buckets, summary, className }: Props) {
  const bucketMap = useMemo(() => new Map(buckets.map((b) => [b.health, b])), [buckets]);

  const defaultFocus = useMemo(() => {
    for (const health of ALL_HEALTH) {
      const bucket = bucketMap.get(health);
      if (bucket && bucket.count > 0) return health;
    }
    return 'healthy' as const;
  }, [bucketMap]);

  const [focused, setFocused] = useState<ConnectionHealth>(defaultFocus);

  useEffect(() => {
    setFocused(defaultFocus);
  }, [defaultFocus, summary.totalConnections]);

  const activeBucket = bucketMap.get(focused);

  const segments: DonutChartSegment[] = useMemo(
    () =>
      buckets.map((b) => ({
        value: b.count,
        color: healthFill(b.health),
        label: b.label,
      })),
    [buckets],
  );

  const healthyPct =
    summary.totalConnections > 0
      ? Math.round((summary.healthyConnections / summary.totalConnections) * 100)
      : 0;

  if (summary.totalConnections === 0) {
    return (
      <AdminBlock
        title="Connection health"
        subtitle="Whether your tools are connected and up to date"
        className={cn('h-full', className)}
      >
        <EmptyPanel
          title="No integrations connected"
          hint="Connect HubSpot, Salesforce, or Follow Up Boss to see connection health."
          minHeight={0}
        />
      </AdminBlock>
    );
  }

  return (
    <AdminBlock
      title="Connection health"
      subtitle={
        summary.syncSuccessRate == null
          ? `${summary.healthyConnections} of ${summary.totalConnections} connections ready · ${summary.syncErrors} issues in this period`
          : `${summary.syncSuccessRate}% of updates succeeded · ${summary.syncErrors} issue${summary.syncErrors === 1 ? '' : 's'} in this period`
      }
      className={cn('h-full', className)}
    >
      <div className="space-y-2.5">
        <div className="flex h-1.5 overflow-hidden rounded-full bg-[color:var(--s2)]">
          {ALL_HEALTH.map((health) => {
            const bucket = bucketMap.get(health);
            if (!bucket || bucket.count <= 0) return null;
            const pct = (bucket.count / summary.totalConnections) * 100;
            const active = focused === health;
            return (
              <button
                key={health}
                type="button"
                onClick={() => setFocused(health)}
                className={cn('h-full transition-opacity', active ? 'opacity-100' : 'opacity-75 hover:opacity-100')}
                style={{ width: `${pct}%`, background: healthFill(health) }}
                title={`${bucket.label}: ${bucket.count}`}
                aria-label={`${bucket.label}, ${bucket.count} connections`}
              />
            );
          })}
        </div>

        <div className="flex items-start gap-4">
          <div className="shrink-0 pt-0.5">
            <DonutChart
              data={segments}
              size={108}
              strokeWidth={13}
              highlightOnHover
              peerHoveredLabel={activeBucket?.label ?? null}
              onSegmentHover={(seg) => {
                if (!seg) return;
                const match = buckets.find((b) => b.label === seg.label);
                if (match) setFocused(match.health);
              }}
              centerContent={
                <div className="text-center">
                  <p className="text-sn-lg font-semibold tabular-nums leading-none text-[color:var(--t1)]">
                    {summary.syncSuccessRate ?? healthyPct}%
                  </p>
                  <p className="mt-1 text-[9px] font-medium uppercase tracking-[0.08em] text-[color:var(--t2)]">
                    {summary.syncSuccessRate == null ? 'Healthy' : 'Success'}
                  </p>
                </div>
              }
            />
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            {ALL_HEALTH.map((health) => {
              const bucket = bucketMap.get(health);
              if (!bucket || bucket.count <= 0) return null;
              const active = focused === health;
              const pct = Math.round((bucket.count / summary.totalConnections) * 100);
              return (
                <button
                  key={health}
                  type="button"
                  onClick={() => setFocused(health)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-[10px] border px-3 py-2.5 text-left transition-colors',
                    active
                      ? 'border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] bg-[color:var(--bt)]'
                      : 'border-[color:var(--line2)] bg-[color:var(--s2)]/25 hover:bg-[color:var(--s2)]/40',
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: healthFill(health) }}
                      aria-hidden
                    />
                    <span className="truncate text-sn-xs font-semibold text-[color:var(--t1)]">
                      {bucket.label}
                    </span>
                    <span className="text-sn-xs tabular-nums text-[color:var(--t2)]">{pct}%</span>
                  </div>
                  <ToneChip tone={HEALTH_TONE[health]}>{bucket.count}</ToneChip>
                </button>
              );
            })}

            <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-3 py-2.5">
              <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
                {activeBucket?.label ?? 'Connections'}
              </p>
              {activeBucket && activeBucket.connections.length > 0 ? (
                <ul className="mt-1.5 space-y-2">
                  {activeBucket.connections.slice(0, 4).map((c) => (
                    <li key={c.key} className="min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sn-xs font-medium text-[color:var(--t1)]">
                          {c.provider}
                        </span>
                        <ToneChip tone={connectionTone(activeBucket.health)} className="shrink-0 text-sn-xs">
                          {c.kind}
                        </ToneChip>
                      </div>
                      <p className={cn('mt-0.5 line-clamp-2', A_META)}>{c.detail}</p>
                    </li>
                  ))}
                  {activeBucket.connections.length > 4 ? (
                    <li className="text-sn-xs text-[color:var(--t2)]">
                      +{activeBucket.connections.length - 4} more
                    </li>
                  ) : null}
                </ul>
              ) : (
                <p className={cn('mt-1.5', A_META)}>No connections in this bucket.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </AdminBlock>
  );
}
