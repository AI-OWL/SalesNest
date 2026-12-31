'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { CalendarRange } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  ANALYTICS_CALENDAR_OPTIONS,
  analyticsRangeLabel,
  analyticsRangePeriodLabel,
  calendarRange,
  customRange,
  defaultCustomRange,
  effectiveRangeDays,
  isoDateOnly,
  isSameAnalyticsRange,
  type AnalyticsCalendarPreset,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';

type AnalyticsDateRangeControlProps = {
  value: AnalyticsDateRange;
  onChange: (range: AnalyticsDateRange) => void;
  ariaLabel?: string;
  className?: string;
};

export function AnalyticsDateRangeControl({
  value,
  onChange,
  ariaLabel = 'Analytics time range',
  className,
}: AnalyticsDateRangeControlProps) {
  const popoverId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [draftStart, setDraftStart] = useState('');
  const [draftEnd, setDraftEnd] = useState('');

  const customActive = value.mode === 'custom';
  const calendarActive: AnalyticsCalendarPreset | null =
    value.mode === 'calendar'
      ? value.preset
      : value.mode === 'preset' && value.days === 1
        ? 'today'
        : value.mode === 'preset' && value.days === 30
          ? 'last_30_days'
          : null;

  useEffect(() => {
    if (value.mode === 'custom') {
      setDraftStart(value.start);
      setDraftEnd(value.end);
    }
  }, [value]);

  useEffect(() => {
    if (!customOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setCustomOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [customOpen]);

  const openCustom = () => {
    if (value.mode === 'custom') {
      setDraftStart(value.start);
      setDraftEnd(value.end);
    } else {
      const seed = defaultCustomRange();
      if (seed.mode === 'custom') {
        setDraftStart(seed.start);
        setDraftEnd(seed.end);
      }
    }
    setCustomOpen(true);
  };

  const customSpan = draftStart && draftEnd ? effectiveRangeDays(customRange(draftStart, draftEnd)) : 0;
  const customTooLong = customSpan > 365;

  const applyCustom = () => {
    if (!draftStart || !draftEnd) return;
    const next = customRange(draftStart, draftEnd);
    const span = effectiveRangeDays(next);
    if (span < 1 || span > 365) return;
    onChange(next);
    setCustomOpen(false);
  };

  const customSummary =
    customActive && value.mode === 'custom'
      ? `${analyticsRangePeriodLabel(value)} · ${analyticsRangeLabel(value)}`
      : 'Pick dates';

  const customButtonLabel = customActive ? analyticsRangePeriodLabel(value) : 'Custom date range';

  return (
    <div ref={rootRef} className={cn('relative inline-flex items-center', className)}>
      <div
        role="group"
        aria-label={ariaLabel}
        className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-[18px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-1 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:border-[color:color-mix(in_oklab,var(--line)_72%,transparent)] dark:bg-[color:color-mix(in_oklab,var(--s1)_90%,black_10%)] dark:shadow-[inset_0_1px_0_color-mix(in_oklab,var(--line)_24%,transparent)] sm:gap-1 sm:p-1.5"
      >
        {ANALYTICS_CALENDAR_OPTIONS.map((opt) => {
          const active = calendarActive === opt.preset;
          return (
            <button
              key={opt.preset}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(calendarRange(opt.preset))}
              className={cn(
                'min-w-[2.75rem] rounded-[12px] px-2 py-2 text-sn-xs font-semibold leading-none tracking-[-0.02em] transition-colors duration-150 sm:min-w-[52px] sm:px-3 sm:py-2.5 sm:text-sn-sm',
                active
                  ? 'bg-[color:var(--bt)] text-[color:var(--blue)] dark:bg-[color:color-mix(in_oklab,var(--blue)_30%,var(--s1)_70%)] dark:text-[color:var(--blue)]'
                  : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] dark:hover:bg-[color:var(--s2)]',
              )}
            >
              {opt.label}
            </button>
          );
        })}

        <button
          type="button"
          aria-expanded={customOpen}
          aria-controls={popoverId}
          aria-pressed={customActive}
          onClick={openCustom}
          className={cn(
            'inline-flex items-center gap-1 rounded-[12px] px-2 py-2 text-sn-xs font-semibold leading-none tracking-[-0.02em] transition-colors duration-150 sm:gap-1.5 sm:px-3 sm:py-2.5 sm:text-sn-sm',
            customActive
              ? 'bg-[color:var(--bt)] text-[color:var(--blue)] dark:bg-[color:color-mix(in_oklab,var(--blue)_30%,var(--s1)_70%)] dark:text-[color:var(--blue)]'
              : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] dark:hover:bg-[color:var(--s2)]',
          )}
        >
          <CalendarRange className="size-3.5 shrink-0" aria-hidden />
          {customButtonLabel}
        </button>
      </div>

      {customOpen ? (
        <div
          id={popoverId}
          role="dialog"
          aria-label="Custom date range"
          className="absolute right-0 top-[calc(100%+8px)] z-[220] w-[min(320px,calc(100vw-24px))] rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.14)] dark:shadow-[0_20px_48px_-12px_rgba(0,0,0,0.45)]"
        >
          <p className="mb-3 text-sn-xs font-medium text-[color:var(--t2)]">{customSummary}</p>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">From</span>
              <input
                type="date"
                value={draftStart}
                max={draftEnd || isoDateOnly(new Date())}
                onChange={(e) => setDraftStart(e.target.value)}
                className="h-10 rounded-lg border border-[color:var(--line)] bg-[color:var(--s2)] px-2.5 text-sn-sm text-[color:var(--t1)] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">To</span>
              <input
                type="date"
                value={draftEnd}
                min={draftStart || undefined}
                max={isoDateOnly(new Date())}
                onChange={(e) => setDraftEnd(e.target.value)}
                className="h-10 rounded-lg border border-[color:var(--line)] bg-[color:var(--s2)] px-2.5 text-sn-sm text-[color:var(--t1)] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
              />
            </label>
          </div>
          <div className="mt-4 flex flex-col items-end gap-2">
            {customTooLong ? (
              <p className="w-full text-sn-xs text-[color:var(--r)]">Maximum range is 365 days (12 months).</p>
            ) : null}
            <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCustomOpen(false)}
              className="rounded-lg px-3 py-2 text-sn-xs font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={applyCustom}
              disabled={!draftStart || !draftEnd || customTooLong}
              className="rounded-lg bg-[color:var(--blue)] px-3 py-2 text-sn-xs font-semibold text-white disabled:opacity-50"
            >
              Apply
            </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export { isSameAnalyticsRange };
