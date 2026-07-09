'use client';

import UniqueLoading from '@/components/ui/morph-loading';

/** In-route loader for /training/[sessionId]/results (already inside AppShell). */
export function TrainingResultsRouteLoading() {
  return (
    <div className="flex w-full min-h-[70dvh] flex-1 items-center justify-center bg-[color:var(--bg)]">
      <div className="flex flex-col items-center gap-4">
        <UniqueLoading variant="morph" size="md" />
        <p className="text-xs font-medium tracking-wide text-[color:var(--t2)]">Loading results</p>
      </div>
    </div>
  );
}
