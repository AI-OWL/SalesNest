'use client';

import type { ReactNode } from 'react';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

type OpsQueryStateProps = {
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  isEmpty?: boolean;
  emptyMessage?: string;
  onRetry?: () => void;
  isFetching?: boolean;
  /** When true, keep previous children visible while a background refetch runs. */
  hasData?: boolean;
  children: ReactNode;
};

export function OpsQueryState({
  isLoading,
  isError,
  error,
  isEmpty,
  emptyMessage = 'No records yet.',
  onRetry,
  isFetching,
  hasData,
  children,
}: OpsQueryStateProps) {
  // Only block the page on the first load — refetches stay in place.
  if (isLoading && !hasData) {
    return <RouteMorphLoading label="Loading platform data" variant="embedded" />;
  }

  if (isError && !hasData) {
    return (
      <div className="mx-5 my-6 rounded-xl border border-[color:var(--danger)]/30 bg-[color:var(--s2)] p-6 sm:mx-8">
        <p className="text-sm font-medium text-[color:var(--t1)]">Could not load data.</p>
        <p className="mt-2 text-sm text-[color:var(--t2)]">
          {error instanceof Error ? error.message : 'Check your connection and try again.'}
        </p>
        {onRetry ? (
          <button
            type="button"
            className="mt-4 text-sm font-medium text-[color:var(--blue)] hover:underline"
            onClick={() => void onRetry()}
          >
            {isFetching ? 'Retrying…' : 'Try again'}
          </button>
        ) : null}
      </div>
    );
  }

  if (isEmpty && !hasData) {
    return (
      <div className="mx-5 my-10 rounded-xl border border-dashed border-[color:var(--line)] bg-[color:var(--s2)]/40 px-6 py-12 text-center sm:mx-8">
        <p className="text-sm text-[color:var(--t2)]">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="relative">
      {isFetching && hasData ? (
        <div className="pointer-events-none absolute right-5 top-0 z-10 text-[10px] uppercase tracking-wide text-[color:var(--t2)] sm:right-8">
          Updating…
        </div>
      ) : null}
      {children}
    </div>
  );
}
