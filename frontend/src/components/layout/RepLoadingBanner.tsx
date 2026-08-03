'use client';

import {
  loadingHintFor,
  loadingLinesFor,
  type LoadingContext,
} from '@/lib/copy/loadingCopy';

type RepLoadingBannerProps = {
  context?: LoadingContext;
  /** Accessible label when you only have a route string. */
  label?: string;
  className?: string;
};

/**
 * Legacy banner API — no center morph.
 * Does not drive the global top bar (callers are often left mounted on rep pages).
 */
export function RepLoadingBanner({
  context = 'generic',
  label,
}: RepLoadingBannerProps) {
  const lines = loadingLinesFor(context);
  const headline = lines[0] ?? label ?? 'Loading…';
  const hint = loadingHintFor(context);

  return (
    <span className="sr-only">
      {headline}. {hint}
    </span>
  );
}
