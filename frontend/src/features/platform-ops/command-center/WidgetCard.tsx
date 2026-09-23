'use client';

import type { ReactNode, MouseEvent } from 'react';
import { cn } from '@/lib/utils';
import type { DataStatus } from '@/features/platform-ops/command-center/types';
import { useCommandCenterStore } from '@/features/platform-ops/command-center/store';

export function WidgetCard({
  title,
  insight,
  detailKey,
  dataStatus,
  emphasized,
  children,
  className,
}: {
  title: string;
  insight: string;
  detailKey: string;
  dataStatus?: DataStatus;
  emphasized?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const density = useCommandCenterStore((s) => s.density);
  const openDetail = useCommandCenterStore((s) => s.openDetail);
  const compact = density === 'compact';

  function open(e?: MouseEvent) {
    e?.stopPropagation();
    openDetail(detailKey);
  }

  return (
    <section
      role="button"
      tabIndex={0}
      onClick={() => open()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      }}
      className={cn(
        'flex min-h-0 cursor-pointer flex-col rounded-2xl border bg-[color:var(--s2)]/70 shadow-[0_8px_30px_-18px_rgba(0,0,0,0.45)] transition-colors hover:border-[color:var(--blue)]/35',
        emphasized
          ? 'border-[color:color-mix(in_oklab,var(--blue)_45%,var(--line))]'
          : 'border-[color:var(--line)]',
        compact ? 'p-3' : 'p-5',
        className,
      )}
    >
      <header className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
              {title}
            </h3>
            {dataStatus && dataStatus !== 'live' ? (
              <span className="rounded-md bg-[color:var(--s3)] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[color:var(--t2)]">
                {dataStatus}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-[12px] leading-snug text-[color:var(--t2)]">{insight}</p>
        </div>
        <button
          type="button"
          onClick={open}
          className="shrink-0 text-[12px] font-medium text-[color:var(--blue)] hover:underline"
        >
          View details
        </button>
      </header>
      <div className="min-h-0 flex-1">{children}</div>
    </section>
  );
}

export function WidgetEmpty({ message }: { message: string }) {
  return (
    <div className="flex h-[180px] items-center justify-center rounded-xl border border-dashed border-[color:var(--line)] px-4 text-center text-[13px] text-[color:var(--t2)]">
      {message}
    </div>
  );
}

export function WidgetSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'h-[220px] animate-pulse rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]/40',
        className,
      )}
    />
  );
}
