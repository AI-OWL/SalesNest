'use client';

import { CheckCircle2, X } from 'lucide-react';

type TeamInviteAlertsProps = {
  successMessage: string | null;
  error: string | null;
  onDismissSuccess: () => void;
};

export function TeamInviteAlerts({ successMessage, error, onDismissSuccess }: TeamInviteAlertsProps) {
  if (!successMessage && !error) return null;

  return (
    <div className="space-y-3">
      {successMessage ? (
        <div
          className="flex items-start gap-3 rounded-xl border border-[color:color-mix(in_oklab,var(--blue)_30%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] px-4 py-3"
          role="status"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" />
          <p className="flex-1 text-[13px] leading-relaxed text-[color:var(--t1)]">{successMessage}</p>
          <button
            type="button"
            onClick={onDismissSuccess}
            className="shrink-0 rounded-md p-1 text-[color:var(--t3)] hover:text-[color:var(--t1)]"
            aria-label="Dismiss"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}

      {error ? (
        <div
          className="rounded-xl border border-[color:color-mix(in_oklab,var(--r)_30%,var(--line2))] bg-[color:color-mix(in_oklab,var(--r)_8%,var(--s2))] px-4 py-3 text-[13px] text-[color:var(--r)]"
          role="alert"
        >
          {error}
        </div>
      ) : null}
    </div>
  );
}
