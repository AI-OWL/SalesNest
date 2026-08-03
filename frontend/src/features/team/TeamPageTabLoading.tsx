'use client';

import { useAppTopLoader } from '@/hooks/useAppTopLoader';

type TeamPageTabLoadingProps = {
  label: string;
  /** Extra context for screen readers */
  srDetail?: string;
  /**
   * When false (inactive keep-alive tab), do not hold the global top bar.
   * Defaults to true for the visible tab.
   */
  active?: boolean;
};

/** Tab loading , top progress bar only while this tab is active. */
export function TeamPageTabLoading({ label, srDetail, active = true }: TeamPageTabLoadingProps) {
  useAppTopLoader(active);
  return (
    <div aria-busy="true" aria-live="polite" className="min-h-[40vh]">
      <span className="sr-only">
        {label}
        {srDetail ? ` , ${srDetail}` : ''}
      </span>
    </div>
  );
}
