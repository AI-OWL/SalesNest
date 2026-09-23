'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';
import { useCommandCenterStore } from '@/features/platform-ops/command-center/store';
import { fetchCommandCenterAlerts } from '@/features/platform-ops/api/services';
import { useOpsQuery } from '@/features/platform-ops/hooks/useOpsQuery';
import { cn } from '@/lib/utils';
import type { AlertSeverity, CommandAlert } from '@/features/platform-ops/command-center/types';

const SEV: Record<AlertSeverity, { label: string; cls: string }> = {
  p0: { label: 'P0', cls: 'text-[color:var(--r)]' },
  p1: { label: 'P1', cls: 'text-[color:var(--a)]' },
  warn: { label: 'WARN', cls: 'text-[color:var(--a)]' },
  info: { label: 'INFO', cls: 'text-[color:var(--g)]' },
};

export function AlertsBellButton({ count }: { count: number }) {
  const setOpen = useCommandCenterStore((s) => s.setAlertsOpen);
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="relative flex size-9 items-center justify-center rounded-xl text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
      aria-label="Open live alerts"
    >
      <Bell className="size-[17px]" strokeWidth={1.75} />
      {count > 0 ? (
        <span className="absolute right-1 top-1 inline-flex min-w-4 items-center justify-center rounded-full bg-[color:var(--r)] px-1 text-[9px] font-semibold text-white">
          {count > 99 ? '99+' : count}
        </span>
      ) : null}
    </button>
  );
}

export function AlertsDrawer() {
  const open = useCommandCenterStore((s) => s.alertsOpen);
  const setOpen = useCommandCenterStore((s) => s.setAlertsOpen);
  const [severity, setSeverity] = useState<'all' | AlertSeverity>('all');

  const query = useOpsQuery({
    queryKey: ['platform-ops', 'command-center', 'alerts'],
    queryFn: fetchCommandCenterAlerts,
    enabled: open,
    refetchInterval: open ? 15_000 : false,
  });

  const items = useMemo(() => {
    const list = query.data?.items ?? [];
    if (severity === 'all') return list;
    return list.filter((item) => item.severity === severity);
  }, [query.data, severity]);

  return (
    <OwnerSideDrawer
      open={open}
      onClose={() => setOpen(false)}
      title="Live alerts"
      subtitle="Newest first · generated from jobs, spend spikes, and client health"
      widthClassName="max-w-md"
    >
      <div className="mb-4 flex flex-wrap gap-1.5">
        {(['all', 'p0', 'p1', 'warn', 'info'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setSeverity(key)}
            className={cn(
              'rounded-full px-2.5 py-1 text-[11px] font-medium uppercase tracking-wide',
              severity === key
                ? 'bg-[color:var(--blue)] text-white'
                : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
            )}
          >
            {key}
          </button>
        ))}
      </div>
      {query.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-[color:var(--s3)]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="text-sm text-[color:var(--t2)]">No alerts in this filter.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <AlertRow key={item.id} item={item} onOpen={() => setOpen(false)} />
          ))}
        </ul>
      )}
    </OwnerSideDrawer>
  );
}

function AlertRow({ item, onOpen }: { item: CommandAlert; onOpen: () => void }) {
  const tone = SEV[item.severity] ?? SEV.info;
  const inner = (
    <div
      className={cn(
        'rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] px-3 py-2.5',
        item.resolved && 'opacity-60',
      )}
    >
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide">
        <span className={tone.cls}>{tone.label}</span>
        <span className="text-[color:var(--t2)]">[{item.module}]</span>
        <span className="ml-auto font-normal normal-case text-[color:var(--t2)]">
          {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>
      <p className="mt-1 text-[13px] text-[color:var(--t1)]">{item.message}</p>
    </div>
  );
  if (!item.href) return inner;
  return (
    <li>
      <Link href={item.href} onClick={onOpen}>
        {inner}
      </Link>
    </li>
  );
}
