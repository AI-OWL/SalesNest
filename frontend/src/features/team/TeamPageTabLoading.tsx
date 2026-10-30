'use client';

import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

type TeamPageTabLoadingProps = {
  /** Visible label under the morph spinner */
  label: string;
  /** Extra context for screen readers */
  srDetail?: string;
  /**
   * Drive NextTopLoader while this panel is shown.
   * Set false when a parent already owns the bar, or when the tab is hidden.
   */
  topLoader?: boolean;
};

export function TeamPageTabLoading({
  label,
  srDetail,
  topLoader = true,
}: TeamPageTabLoadingProps) {
  return (
    <div
      className="mx-auto flex w-full min-w-0 max-w-none flex-col px-4 pb-10 pt-6 sm:px-7"
      aria-busy="true"
      aria-live="polite"
    >
      {srDetail ? (
        <span className="sr-only">
          {label} — {srDetail}
        </span>
      ) : null}
      <RouteMorphLoading label={label} variant="embedded" topLoader={topLoader} />
    </div>
  );
}
