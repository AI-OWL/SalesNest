'use client';

import Link from 'next/link';
import { cn } from '@/lib/utils';
import type { GaugeItem, IncidentBlock } from '@/features/platform-ops/command-center/types';
import { WidgetEmpty } from '@/features/platform-ops/command-center/WidgetCard';

export function LiveGauges({ items }: { items: GaugeItem[] }) {
  if (!items.length) return <WidgetEmpty message="Gauges unavailable." />;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {items.map((item) => {
        const max = item.threshold ?? 100;
        const pct = Math.min(100, (item.value / (max || 1)) * 100);
        return (
          <div
            key={item.key}
            className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)]/40 px-4 py-3"
          >
            <p className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t2)]">
              {item.label}
            </p>
            <div className="mt-1 flex items-start justify-between gap-2">
              <p className="text-xl font-semibold tabular-nums text-[color:var(--t1)]">
                {item.value}
                <span className="ml-1 text-xs font-normal text-[color:var(--t2)]">{item.unit}</span>
              </p>
              <span
                className={cn(
                  'rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                  item.status === 'crit' && 'bg-[color:var(--r)]/15 text-[color:var(--r)]',
                  item.status === 'warn' && 'bg-[color:var(--a)]/15 text-[color:var(--a)]',
                  item.status === 'ok' && 'bg-[color:var(--g)]/15 text-[color:var(--g)]',
                  item.status === 'unavailable' && 'bg-[color:var(--s3)] text-[color:var(--t2)]',
                )}
              >
                {item.status}
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[color:var(--s3)]">
              <div
                className={cn(
                  'h-full rounded-full',
                  item.status === 'crit'
                    ? 'bg-[color:var(--r)]'
                    : item.status === 'warn'
                      ? 'bg-[color:var(--a)]'
                      : 'bg-[color:var(--blue)]',
                )}
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="mt-2 text-[12px] text-[color:var(--t2)]">{item.insight_text}</p>
          </div>
        );
      })}
    </div>
  );
}

export function IncidentTimeline({
  items,
  windowDays,
}: {
  items: IncidentBlock[];
  windowDays: number;
}) {
  if (!items.length) return <WidgetEmpty message="No incidents in this window." />;
  const now = Date.now();
  const start = now - windowDays * 86400000;
  const span = Math.max(now - start, 1);

  return (
    <div className="space-y-4">
      <div className="flex justify-between text-[11px] text-[color:var(--t2)]">
        <span>{windowDays}d ago</span>
        <span>Now</span>
      </div>
      <div className="relative h-8 rounded-md bg-[color:var(--s3)]">
        {items.map((item) => {
          const opened = new Date(item.opened_at).getTime();
          const closed = item.resolved_at ? new Date(item.resolved_at).getTime() : now;
          const left = Math.max(0, ((opened - start) / span) * 100);
          const width = Math.max(1.2, ((closed - opened) / span) * 100);
          const tone = item.severity.includes('0')
            ? 'bg-[color:var(--r)]'
            : item.severity.includes('1')
              ? 'bg-[color:var(--a)]'
              : 'bg-[color:color-mix(in_oklab,var(--a)_70%,white)]';
          return (
            <Link
              key={item.id}
              href={item.href}
              title={`${item.severity} ${item.service}: ${item.title}`}
              className={cn('absolute top-1.5 h-5 rounded-sm opacity-90 hover:opacity-100', tone)}
              style={{ left: `${left}%`, width: `${width}%` }}
            />
          );
        })}
      </div>
      <ul className="space-y-2">
        {items.slice(0, 5).map((item) => (
          <li key={item.id} className="flex items-start gap-2 text-sm text-[color:var(--t1)]">
            <span className="shrink-0 rounded-md border border-[color:var(--line)] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[color:var(--t2)]">
              {item.severity}
            </span>
            <span className="min-w-0 truncate">{item.title}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
