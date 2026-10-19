'use client';

import { cn } from '@/lib/utils';
import { ANALYTICS_SECONDARY } from '@/components/analytics/ui/motion';

const HATCH =
  'repeating-linear-gradient(-45deg, color-mix(in oklab, var(--line2) 80%, transparent) 0 6px, transparent 6px 12px)';

export function GhostBars({ className }: { className?: string }) {
  const heights = [42, 68, 50, 76, 58, 36, 64];
  return (
    <div className={cn('flex h-full min-h-[148px] items-end gap-2 px-1', className)} aria-hidden>
      {heights.map((height, index) => (
        <div
          key={index}
          className="min-w-0 flex-1 rounded-t-[6px] opacity-70"
          style={{ height: `${height}%`, background: HATCH }}
        />
      ))}
    </div>
  );
}

export function GhostSparkline({ label = 'No trend yet' }: { label?: string }) {
  return (
    <div className="relative h-9 overflow-hidden rounded-[8px]" aria-hidden>
      <div className="absolute inset-x-0 bottom-0 top-2 opacity-80" style={{ background: HATCH }} />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  ghost = true,
  className,
}: {
  title: string;
  hint?: string;
  ghost?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('relative min-h-[168px]', className)}>
      {ghost ? <GhostBars className="absolute inset-0 opacity-80" /> : null}
      <div className="relative flex min-h-[168px] flex-col items-center justify-center px-4 py-6 text-center">
        <p className="text-sn-sm font-semibold tracking-[-0.01em] text-[color:var(--t1)]">{title}</p>
        {hint ? <p className={cn('mt-1 max-w-[42ch] text-sn-xs leading-relaxed', ANALYTICS_SECONDARY)}>{hint}</p> : null}
      </div>
    </div>
  );
}
