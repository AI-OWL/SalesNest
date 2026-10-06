'use client';

import { statusLabel, type Listing } from '@/features/open-house/api';

export function StatusBanner({
  listing,
  checking,
  onRecheck,
}: {
  listing: Listing | null;
  checking?: boolean;
  onRecheck?: () => void;
}) {
  const status = listing?.status ?? 'unknown';
  const live = Boolean(listing?.eligible_on_last_check);
  const checked = listing?.last_verified_at
    ? new Date(listing.last_verified_at).toLocaleString()
    : 'not checked yet';

  return (
    <section
      className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3 dark:border-[color:var(--line)] dark:bg-[color:var(--s3)]"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-[color:var(--t3)]">Listing status</p>
          <p className="mt-1 text-base font-semibold capitalize text-[color:var(--t1)]">{statusLabel(status)}</p>
          <p className="mt-1 text-sm text-[color:var(--t2)]">
            Last checked {checked}
            {listing?.verification_source ? ` · ${listing.verification_source.replace(/_/g, ' ')}` : ''}
            {listing && !listing.verification_current ? ' · check is due again' : ''}
          </p>
        </div>
        {onRecheck ? (
          <button
            type="button"
            onClick={onRecheck}
            disabled={checking}
            className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s2)] px-3 py-2 text-sm font-medium text-[color:var(--t1)] disabled:opacity-60"
          >
            {checking ? 'Checking MLS…' : 'Check MLS again'}
          </button>
        ) : null}
      </div>
      {live ? (
        <p className="mt-3 text-sm text-[color:var(--t1)]">
          Cleared for a live open house on the last check. A practice call checks the MLS again before it starts.
        </p>
      ) : (
        <p className="mt-3 text-sm text-[color:var(--t1)]">
          {listing?.action_required ||
            'Live open house practice is blocked. Historical practice stays available and is labeled as historical.'}
        </p>
      )}
    </section>
  );
}
