'use client';

import { ClipboardCheck } from 'lucide-react';
import type { ActionItem } from './api';
import { cn } from '@/lib/utils';

function expiresInDays(iso?: string | null): number | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(ms) || ms <= 0) return null;
  return Math.ceil(ms / 86_400_000);
}

export function BriefingApprovalBanner({
  pendingCount,
  highlight,
  onReview,
}: {
  pendingCount: number;
  highlight: ActionItem | null;
  onReview: () => void;
}) {
  if (pendingCount <= 0 || !highlight) return null;

  const days = expiresInDays(highlight.expires_at);
  const risk = highlight.is_bulk_approvable ? 'low risk' : 'needs review';

  return (
    <div
      className={cn(
        'flex flex-col gap-3 rounded-[14px] border border-[color:color-mix(in_oklab,var(--a)_28%,var(--line2))]',
        'bg-[color:color-mix(in_oklab,var(--a)_8%,var(--s1))] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between',
      )}
      role="status"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--a)_16%,var(--s1))] text-[color:var(--a)]">
          <ClipboardCheck className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">
            {pendingCount} approval{pendingCount === 1 ? '' : 's'} {pendingCount === 1 ? 'is' : 'are'} waiting on you.
          </p>
          <p className="mt-0.5 text-sn-xs leading-snug text-[color:var(--t2)]">
            {highlight.headline} for {highlight.store_name} is {risk}
            {days != null ? ` and expires in ${days} day${days === 1 ? '' : 's'}` : ''}.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onReview}
        className="inline-flex shrink-0 items-center justify-center rounded-[10px] bg-[color:var(--blue)] px-3.5 py-2 text-sn-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
      >
        Review approval
      </button>
    </div>
  );
}