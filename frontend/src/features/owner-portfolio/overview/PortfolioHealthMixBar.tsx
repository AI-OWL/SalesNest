'use client';

import { cn } from '@/lib/utils';
import type { StoreSnapshot } from '@/features/owner-portfolio/api';
import { bucketPortfolioStores, type PortfolioHealthTotals } from './portfolioHealthKpi';

const SEGMENT_CLASS: Record<'green' | 'yellow' | 'red' | 'gathering', string> = {
  green: 'bg-[color:color-mix(in_oklab,var(--g)_88%,transparent)]',
  yellow: 'bg-[color:color-mix(in_oklab,var(--a)_88%,transparent)]',
  red: 'bg-[color:color-mix(in_oklab,var(--r)_88%,transparent)]',
  gathering: 'bg-[color:var(--s4)]',
};

type SegmentKey = keyof typeof SEGMENT_CLASS;

function segmentsFromStores(stores: StoreSnapshot[]) {
  const buckets = bucketPortfolioStores(stores);
  return [
    { key: 'green' as SegmentKey, count: buckets.healthy.length, label: 'Healthy' },
    { key: 'yellow' as SegmentKey, count: buckets.watch.length, label: 'Watch' },
    { key: 'red' as SegmentKey, count: buckets.onFire.length, label: 'On fire' },
    { key: 'gathering' as SegmentKey, count: buckets.gathering.length, label: 'New data' },
  ].filter((s) => s.count > 0);
}

export function PortfolioHealthMixBar({
  stores,
  totals,
  className,
}: {
  stores: StoreSnapshot[];
  totals: PortfolioHealthTotals;
  className?: string;
}) {
  const segments = segmentsFromStores(stores);
  const total = stores.length;

  if (total === 0) return null;

  const metaParts: string[] = [];
  if (totals.healthy > 0) metaParts.push(`${totals.healthy} healthy`);
  if (totals.watch > 0) metaParts.push(`${totals.watch} watch`);
  if (totals.onFire > 0) metaParts.push(`${totals.onFire} on fire`);
  if (totals.gathering > 0) metaParts.push(`${totals.gathering} gathering data`);
  if (totals.avgHealth != null) metaParts.push(`Avg ${totals.avgHealth}`);

  return (
    <div className={cn('space-y-2.5', className)}>
      <div
        className="flex h-2.5 w-full overflow-hidden rounded-full bg-[color:var(--s3)] ring-1 ring-inset ring-[color:var(--line2)]"
        role="img"
        aria-label={`Portfolio mix: ${metaParts.join(', ')}`}
      >
        {segments.map((seg) => (
          <div
            key={seg.key}
            className={cn('h-full min-w-[3px] transition-[flex-grow]', SEGMENT_CLASS[seg.key])}
            style={{ flexGrow: seg.count }}
            title={`${seg.label}: ${seg.count}`}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sn-xs text-[color:var(--t2)]">
        {segments.map((seg) => (
          <span key={seg.key} className="inline-flex items-center gap-1.5">
            <span
              className={cn('size-2 shrink-0 rounded-full', SEGMENT_CLASS[seg.key])}
              aria-hidden
            />
            <span className="font-medium tabular-nums text-[color:var(--t1)]">{seg.count}</span>
            <span>{seg.label}</span>
          </span>
        ))}
        <span className="text-[color:var(--t3)]">·</span>
        <span className="tabular-nums">
          <span className="font-medium text-[color:var(--t1)]">{total}</span> stores
        </span>
      </div>
    </div>
  );
}
