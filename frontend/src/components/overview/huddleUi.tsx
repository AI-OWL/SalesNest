'use client';

import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowsLeftRight,
  CalendarCheck,
  CurrencyCircleDollar,
  Flame,
  Gauge,
  MagnifyingGlass,
  type Icon as PhosphorIcon,
} from '@phosphor-icons/react';
import { AlertCircle, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Toast, useToast } from '@/app/(shell)/settings/settings-sections';
import { OVERVIEW_PILL } from '@/components/workspace/AdminOverviewKpis';
import { OverviewKpiInfoTip } from '@/components/workspace/OverviewWeekGlanceKpi';
import { cn } from '@/lib/utils';

export const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2';
export const EDGE = 'border-[color:color-mix(in_oklab,var(--t1)_10%,transparent)]';

// `cn` drops text-sn-* sizes when merged with a text color, so merged classes use px sizes.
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
export const DIALOG_BTN = 'h-10 px-4 text-[14px]';
export const DIALOG_SHELL =
  'flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden rounded-2xl bg-[color:var(--s2)] p-0 text-[color:var(--t1)]';
export const DIALOG_TITLE = 'font-sans text-[17px] font-medium leading-snug tracking-[-0.01em] text-[color:var(--t1)]';
export const CARD_HEAD = 'flex min-h-[60px] flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 sm:px-5';
export const CARD_FOOT = cn('flex min-h-[52px] flex-wrap items-center justify-between gap-2 border-t px-4 py-2 sm:px-5', EDGE);
export const ROW_HOVER = cn(
  'group transition-colors duration-150 hover:bg-[color:color-mix(in_oklab,var(--blue)_6%,transparent)] focus-visible:bg-[color:color-mix(in_oklab,var(--blue)_6%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--blue)]',
);
export const DIVIDER = 'divide-y divide-[color:color-mix(in_oklab,var(--t1)_7%,transparent)]';

export const AMBER_TEXT = 'text-[color:color-mix(in_oklab,var(--a)_58%,var(--t1))]';
export const RED_TEXT = 'text-[color:color-mix(in_oklab,var(--r)_80%,var(--t1))]';
export const BLUE_TEXT = 'text-[color:color-mix(in_oklab,var(--blue)_78%,var(--t1))]';

export const noHyphens = (s: string) => s.replace(/(\w)[-–—](\w)/g, '$1 $2').replace(/\s*[–—]\s*/g, ' ');

/** One scale for every score: red below 50, amber below target, blue at or above it. */
export function scoreTone(score: number, target = 80) {
  if (score < 50) return { bar: 'bg-[color:var(--r)]', text: RED_TEXT, pill: OVERVIEW_PILL.red, label: 'Needs urgent focus' };
  if (score < target) return { bar: 'bg-[color:var(--a)]', text: AMBER_TEXT, pill: OVERVIEW_PILL.amber, label: 'Below target' };
  return { bar: 'bg-[color:var(--blue)]', text: BLUE_TEXT, pill: OVERVIEW_PILL.blue, label: 'On target' };
}

// Each kind of action keeps its own colour. The extra hues blend existing tokens so dark mode follows.
export const VIOLET = 'bg-[color:color-mix(in_oklab,var(--pu)_15%,transparent)] text-[color:color-mix(in_oklab,var(--pu)_85%,var(--t1))]';
const INDIGO =
  'bg-[color:color-mix(in_oklab,color-mix(in_oklab,var(--blue),var(--pu))_16%,transparent)] text-[color:color-mix(in_oklab,color-mix(in_oklab,var(--blue),var(--pu))_85%,var(--t1))]';
const ROSE =
  'bg-[color:color-mix(in_oklab,color-mix(in_oklab,var(--r),var(--pu))_16%,transparent)] text-[color:color-mix(in_oklab,color-mix(in_oklab,var(--r),var(--pu))_85%,var(--t1))]';
const ORANGE =
  'bg-[color:color-mix(in_oklab,color-mix(in_oklab,var(--a)_60%,var(--r))_16%,transparent)] text-[color:color-mix(in_oklab,color-mix(in_oklab,var(--a)_60%,var(--r))_80%,var(--t1))]';

const SKILL_LOOK: Record<string, { icon: PhosphorIcon; tone: string; label: string }> = {
  payment: { icon: CurrencyCircleDollar, tone: OVERVIEW_PILL.blue, label: 'Payment objections' },
  trade_in: { icon: ArrowsLeftRight, tone: ROSE, label: 'Trade in pushback' },
  product: { icon: Gauge, tone: VIOLET, label: 'Trim knowledge' },
  appointment: { icon: CalendarCheck, tone: INDIGO, label: 'Appointments' },
  discovery: { icon: MagnifyingGlass, tone: ORANGE, label: 'Needs discovery' },
};
const WARMUP = { icon: Flame, tone: ORANGE, label: 'Warmup' };
export const skillLook = (key: string) => SKILL_LOOK[key] ?? WARMUP;

export function CardTitle({ title, info }: { title: string; info: string }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <h3 className="text-[15px] font-medium leading-snug tracking-[-0.005em] text-[color:var(--t1)]">{title}</h3>
      <OverviewKpiInfoTip title={title} meaning={info} />
    </div>
  );
}

export function useHuddleToast() {
  const { toast, show } = useToast();
  const node = toast
    ? createPortal(
        <div role="status" aria-live="polite">
          <Toast toast={toast} />
        </div>,
        document.body,
      )
    : null;
  return { show, node };
}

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
