'use client';

import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

type TeamPageTabLoadingProps = {
  /** Visible label under the morph spinner */
  label: string;
  /** Extra context for screen readers */
  srDetail?: string;
};

export function TeamPageTabLoading({ label, srDetail }: TeamPageTabLoadingProps) {
  return (
    <div
      className="mx-auto flex w-full max-w-[1400px] flex-col px-7 pb-10 pt-6"
      aria-busy="true"
      aria-live="polite"
    >
      {srDetail ? (
        <span className="sr-only">
          {label} — {srDetail}
        </span>
      ) : null}
      <RouteMorphLoading label={label} variant="embedded" />
    </div>
  );
}
