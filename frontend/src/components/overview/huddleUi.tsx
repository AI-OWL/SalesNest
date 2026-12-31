'use client';

import type { ReactNode } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2';
export const EDGE = 'border-[color:color-mix(in_oklab,var(--t1)_10%,transparent)]';

const BTN = cn(
  'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
  FOCUS_RING,
);
export const PRIMARY_BTN = cn(BTN, 'bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)] disabled:hover:bg-[color:var(--blue)]');
export const QUIET_BTN = cn(
  BTN,
  EDGE,
  'border text-[color:var(--t1)] hover:bg-[color:var(--s3)]',
);
export const LINK_BTN = cn(
  'inline-flex items-center gap-1 rounded text-[12px] font-medium text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)]',
  FOCUS_RING,
);

export const TEXT_LINK = cn(LINK_BTN, 'text-[13px]');
export const DIALOG_SHELL =
  'flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden rounded-2xl bg-[color:var(--s2)] p-0 text-[color:var(--t1)]';
export const DIALOG_TITLE = 'font-sans text-[16px] font-medium leading-snug tracking-[-0.01em] text-[color:var(--t1)]';
export const DIVIDER = 'divide-y divide-[color:color-mix(in_oklab,var(--t1)_7%,transparent)]';

export const AMBER_TEXT = 'text-[color:color-mix(in_oklab,var(--a)_58%,var(--t1))]';
export const RED_TEXT = 'text-[color:color-mix(in_oklab,var(--r)_80%,var(--t1))]';
export const BLUE_TEXT = 'text-[color:color-mix(in_oklab,var(--blue)_78%,var(--t1))]';

export const OVERVIEW_PILL = {
  blue: 'bg-[color:var(--bt)] text-[color:color-mix(in_oklab,var(--blue)_78%,var(--t1))]',
  amber: 'bg-[color:var(--at)] text-[color:color-mix(in_oklab,var(--a)_62%,var(--t1))]',
  red: 'bg-[color:var(--rt)] text-[color:color-mix(in_oklab,var(--r)_80%,var(--t1))]',
};

export function InlineError({
  message,
  onRetry,
  onDismiss,
}: {
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
}) {
  return (
    <div role="alert" className={cn('flex items-center gap-2 rounded-lg px-3 py-2 text-[13px]', OVERVIEW_PILL.red)}>
      <AlertCircle className="size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">{message}</span>
      {onRetry ? (
        <button type="button" onClick={onRetry} className={cn('rounded font-semibold underline-offset-2 hover:underline', FOCUS_RING)}>
          Retry
        </button>
      ) : null}
      {onDismiss ? (
        <button type="button" aria-label="Dismiss" onClick={onDismiss} className={cn('rounded opacity-70 hover:opacity-100', FOCUS_RING)}>
          <X className="size-3.5" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

export function Pager({
  page,
  pageSize,
  total,
  onChange,
  label,
  extra,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
  label: string;
  extra?: ReactNode;
}) {
  const pages = Math.ceil(total / pageSize);
  if (pages <= 1) return extra ? <div>{extra}</div> : null;
  const step = cn(
    'inline-flex size-7 items-center justify-center rounded-md text-[color:var(--t2)] transition-colors enabled:hover:bg-[color:var(--s3)] enabled:hover:text-[color:var(--t1)] disabled:opacity-35',
    FOCUS_RING,
  );
  return (
    <nav aria-label={label} className="flex items-center justify-between gap-2 text-sn-xs text-[color:var(--t2)]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="tabular-nums" aria-live="polite">
          {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, total)} of {total}
        </span>
        {extra}
      </div>
      <div className="flex items-center gap-0.5">
        <button type="button" aria-label="Previous page" className={step} disabled={page <= 1} onClick={() => onChange(page - 1)}>
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        {pages <= 5 ? (
          Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`Page ${n}`}
              aria-current={n === page ? 'page' : undefined}
              className={cn(step, 'tabular-nums', n === page && cn('font-medium', OVERVIEW_PILL.blue))}
              onClick={() => onChange(n)}
            >
              {n}
            </button>
          ))
        ) : (
          <span className="px-1.5 tabular-nums">
            {page} / {pages}
          </span>
        )}
        <button type="button" aria-label="Next page" className={step} disabled={page >= pages} onClick={() => onChange(page + 1)}>
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
    </nav>
  );
}
