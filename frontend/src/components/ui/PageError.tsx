'use client';

import { AlertTriangle } from 'lucide-react';

export function PageError({ page, retry }: { page: string; retry: () => void }) {
  return (
    <div
      className="flex min-h-[300px] flex-col items-center justify-center gap-4 px-4 text-center"
      role="alert"
    >
      <div
        className="flex h-12 w-12 items-center justify-center rounded-xl"
        style={{ background: 'var(--bg-2)' }}
      >
        <AlertTriangle className="h-6 w-6 text-[var(--pivot)]" aria-hidden />
      </div>
      <div>
        <p className="text-base font-semibold text-foreground">{page} couldn&apos;t load</p>
        <p className="mt-1.5 max-w-[320px] text-sm text-muted-foreground">
          There was a problem fetching your data. Your session and sidebar still work.
        </p>
      </div>
      <button
        type="button"
        onClick={retry}
        className="rounded-lg bg-[var(--signal)] px-4 py-2 text-sm font-semibold text-zinc-950 transition-opacity hover:opacity-90"
      >
        Try again
      </button>
    </div>
  );
}
