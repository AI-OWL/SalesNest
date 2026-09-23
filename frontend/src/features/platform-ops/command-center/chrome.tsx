'use client';

import Link from 'next/link';
import { cn } from '@/lib/utils';
import { useCommandCenterStore } from '@/features/platform-ops/command-center/store';
import { RANGE_OPTIONS, ROLE_OPTIONS } from '@/features/platform-ops/command-center/layout';
import { AlertsBellButton } from '@/features/platform-ops/command-center/AlertsDrawer';
import type { SystemStatus } from '@/features/platform-ops/command-center/types';

export function StatusStrip({
  status,
  message,
  onOpenAlerts,
}: {
  status: SystemStatus;
  message: string;
  onOpenAlerts: () => void;
}) {
  const ok = status === 'healthy';
  const down = status === 'down';
  return (
    <button
      type="button"
      onClick={onOpenAlerts}
      className={cn(
        'flex w-full items-center gap-2 border-b px-5 py-1.5 text-left text-[12px] sm:px-8',
        down
          ? 'border-[color:var(--r)]/30 bg-[color:color-mix(in_oklab,var(--r)_12%,transparent)] text-[color:var(--r)]'
          : ok
            ? 'border-[color:var(--line)] bg-[color:var(--s2)]/80 text-[color:var(--g)]'
            : 'border-[color:var(--a)]/30 bg-[color:color-mix(in_oklab,var(--a)_12%,transparent)] text-[color:var(--a)]',
      )}
    >
      <span className="text-[13px]" aria-hidden>
        {down ? '🔴' : ok ? '🟢' : '🟠'}
      </span>
      <span className="font-medium">{message}</span>
      <span className="ml-auto text-[11px] uppercase tracking-wide opacity-70">Incidents</span>
    </button>
  );
}

export function FilterBar({
  viewingAs,
  unread,
}: {
  viewingAs: string;
  unread: number;
}) {
  const roleView = useCommandCenterStore((s) => s.roleView);
  const setRoleView = useCommandCenterStore((s) => s.setRoleView);
  const range = useCommandCenterStore((s) => s.range);
  const setRange = useCommandCenterStore((s) => s.setRange);
  const density = useCommandCenterStore((s) => s.density);
  const setDensity = useCommandCenterStore((s) => s.setDensity);
  const resetLayout = useCommandCenterStore((s) => s.resetLayout);
  const customOrder = useCommandCenterStore((s) => s.customOrder);

  return (
    <div className="flex flex-col gap-3 border-b border-[color:var(--line)] px-5 py-3 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
          Viewing as: {viewingAs}
        </span>
        <div className="flex flex-wrap gap-1">
          {ROLE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRoleView(opt.id)}
              className={cn(
                'rounded-full px-2.5 py-1 text-[12px] font-medium',
                roleView === opt.id
                  ? 'bg-[color:var(--blue)] text-white'
                  : 'bg-[color:var(--s3)] text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-0.5">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={cn(
                'rounded-lg px-2 py-1 text-[11px] font-medium',
                range === opt.id
                  ? 'bg-[color:var(--s3)] text-[color:var(--t1)]'
                  : 'text-[color:var(--t2)]',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setDensity(density === 'compact' ? 'comfortable' : 'compact')}
          className="rounded-xl border border-[color:var(--line)] px-2.5 py-1 text-[11px] font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
        >
          {density === 'compact' ? 'Compact' : 'Comfortable'}
        </button>
        {customOrder ? (
          <button
            type="button"
            onClick={resetLayout}
            className="text-[11px] font-medium text-[color:var(--blue)] hover:underline"
          >
            Reset layout
          </button>
        ) : null}
        <Link
          href="/ops/notifications"
          className="hidden text-[11px] text-[color:var(--t2)] hover:underline sm:inline"
        >
          Alert log
        </Link>
        <AlertsBellButton count={unread} />
      </div>
    </div>
  );
}
