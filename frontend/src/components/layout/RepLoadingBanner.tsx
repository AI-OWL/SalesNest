'use client';

import { useEffect, useState } from 'react';
import {
  loadingHintFor,
  loadingLinesFor,
  type LoadingContext,
} from '@/lib/copy/loadingCopy';
import { cn } from '@/lib/utils';

type RepLoadingBannerProps = {
  context?: LoadingContext;
  /** Accessible label when you only have a route string. */
  label?: string;
  className?: string;
};

export function RepLoadingBanner({
  context = 'generic',
  label,
  className,
}: RepLoadingBannerProps) {
  const lines = loadingLinesFor(context);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (lines.length <= 1) return undefined;
    const id = window.setInterval(() => {
      setIndex((current) => (current + 1) % lines.length);
    }, 2800);
    return () => window.clearInterval(id);
  }, [lines.length]);

  const headline = lines[index] ?? label ?? 'Loading…';
  const hint = loadingHintFor(context);

  return (
    <div
      className={cn(
        'flex items-center gap-3.5 rounded-2xl border border-[color:color-mix(in_oklab,var(--blue)_24%,var(--line2))]',
        'bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] px-4 py-3.5 shadow-[0_12px_40px_-32px_rgba(0,0,0,0.85)]',
        'sm:px-5',
        className,
      )}
      role="status"
      aria-live="polite"
      aria-label={label ?? headline}
    >
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]">
        <div className="h-1 w-7 overflow-hidden rounded-full bg-[color:var(--s4)]" aria-hidden>
          <div className="sn-route-loading-progress h-full w-2/5 rounded-full bg-[color:var(--blue)]" />
        </div>
      </div>
      <div className="min-w-0">
        <p className="text-sn-base font-semibold leading-snug tracking-[-0.01em] text-[color:var(--t1)]">
          {headline}
        </p>
        <p className="mt-0.5 text-sn-xs leading-relaxed text-[color:var(--t3)]">{hint}</p>
      </div>
    </div>
  );
}
