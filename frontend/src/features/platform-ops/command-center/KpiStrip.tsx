'use client';

import { cn } from '@/lib/utils';
import type { KpiCard } from '@/features/platform-ops/command-center/types';
import { SparkArea } from '@/features/platform-ops/command-center/charts';
import { useCommandCenterStore } from '@/features/platform-ops/command-center/store';

export function KpiStrip({ items }: { items: KpiCard[] }) {
  const density = useCommandCenterStore((s) => s.density);
  const roleView = useCommandCenterStore((s) => s.roleView);
  const openDetail = useCommandCenterStore((s) => s.openDetail);

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
      {items.map((kpi) => {
        const emphasized =
          roleView !== 'all' && (kpi.role_tags.includes(roleView) || kpi.role_tags.includes('all'));
        return (
          <button
            key={kpi.key}
            type="button"
            onClick={() => openDetail(kpi.key)}
            className={cn(
              'rounded-2xl border bg-[color:var(--s2)]/70 p-4 text-left shadow-[0_8px_30px_-18px_rgba(0,0,0,0.4)] transition-colors hover:border-[color:var(--blue)]/40',
              kpi.alert
                ? 'border-[color:color-mix(in_oklab,var(--r)_50%,var(--line))]'
                : 'border-[color:var(--line)]',
              emphasized && roleView !== 'all' ? 'ring-1 ring-[color:var(--blue)]/25' : null,
              density === 'compact' ? 'p-3' : 'p-4',
            )}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
              {kpi.label}
            </p>
            <div className="mt-1 flex items-end justify-between gap-2">
              <p
                className={cn(
                  'font-semibold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]',
                  density === 'compact' ? 'text-[22px]' : 'text-[32px] leading-none',
                  kpi.alert && 'text-[color:var(--r)]',
                )}
              >
                {kpi.value}
              </p>
              {kpi.alert ? (
                <span className="mb-1 inline-flex size-2.5 animate-pulse rounded-full bg-[color:var(--r)]" />
              ) : null}
            </div>
            <p className="mt-2 text-[12px] text-[color:var(--t2)]">{kpi.insight_text}</p>
            {kpi.sparkline.length > 0 ? (
              <div className="mt-2 pointer-events-none">
                <SparkArea values={kpi.sparkline} />
              </div>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function KpiStripSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="h-[132px] animate-pulse rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]/40"
        />
      ))}
    </div>
  );
}
