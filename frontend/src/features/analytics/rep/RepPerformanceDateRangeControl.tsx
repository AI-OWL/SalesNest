'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { CalendarRange, Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  allRange,
  analyticsRangeLabel,
  customRange,
  defaultCustomRange,
  effectiveRangeDays,
  isoDateOnly,
  isSameAnalyticsRange,
  presetRange,
  REP_ANALYTICS_PRESET_OPTIONS,
  type AnalyticsDateRange,
  type AnalyticsPresetDays,
} from '@/lib/analytics/analyticsDateRange';
import { repAnalyticsUi } from './repAnalyticsUi';

type RepPerformanceDateRangeControlProps = {
  value: AnalyticsDateRange;
  onChange: (range: AnalyticsDateRange) => void;
  className?: string;
};

export function RepPerformanceDateRangeControl({
  value,
  onChange,
  className,
}: RepPerformanceDateRangeControlProps) {
  const popoverId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [customMode, setCustomMode] = useState(false);
  const [draftStart, setDraftStart] = useState('');
  const [draftEnd, setDraftEnd] = useState('');

  const customActive = value.mode === 'custom';
  const allActive = value.mode === 'all';

  useEffect(() => {
    if (value.mode === 'custom') {
      setDraftStart(value.start);
      setDraftEnd(value.end);
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setCustomMode(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const selectPreset = (days: AnalyticsPresetDays) => {
    onChange(presetRange(days));
    setOpen(false);
    setCustomMode(false);
  };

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
    setCustomMode(true);
  };

  const customSpan = draftStart && draftEnd ? effectiveRangeDays(customRange(draftStart, draftEnd)) : 0;
  const customTooLong = customSpan > 365;

  const applyCustom = () => {
    if (!draftStart || !draftEnd || customTooLong) return;
    onChange(customRange(draftStart, draftEnd));
    setOpen(false);
    setCustomMode(false);
  };

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          repAnalyticsUi.interactive,
          'inline-flex h-9 min-w-[168px] items-center justify-between gap-2 rounded-[10px]',
          'border border-[color:var(--line2)] bg-[color:var(--s2)]/80 px-3',
          'text-[13px] font-medium text-[color:var(--t1)]',
          'transition-colors hover:border-[color:rgba(16,24,40,0.16)] hover:bg-[color:var(--s1)] dark:hover:border-[color:rgba(255,255,255,0.12)] dark:hover:bg-[color:var(--s3)]',
          open && 'border-[color:var(--blue)]/30 bg-[color:var(--blue)]/[0.06]',
        )}
      >
        <span className="flex min-w-0 items-center gap-2 truncate">
          <CalendarRange className="size-3.5 shrink-0 text-[color:var(--blue)]" aria-hidden />
          <span className="truncate">{analyticsRangeLabel(value)}</span>
        </span>
        <ChevronDown
          className={cn('size-4 shrink-0 text-[color:var(--t3)] transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>

      {open ? (
        <div
          id={popoverId}
          role="dialog"
          aria-label="Select date range"
          className="absolute right-0 top-[calc(100%+6px)] z-[220] w-[min(280px,calc(100vw-24px))] overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[0_16px_40px_-8px_rgba(0,0,0,0.5)]"
        >
          {!customMode ? (
            <ul className="p-1.5">
              <li>
                <button
                  type="button"
                  onClick={() => {
                    onChange(allRange());
                    setOpen(false);
                    setCustomMode(false);
                  }}
                  className={cn(
                    repAnalyticsUi.interactive,
                    'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-[13px]',
                    allActive
                      ? 'bg-[color:var(--blue)]/[0.1] font-semibold text-[color:var(--blue)]'
                      : 'text-[color:var(--t1)] hover:bg-[color:var(--s2)]/60',
                  )}
                >
                  All time
                  {allActive ? <Check className="size-4 shrink-0" aria-hidden /> : null}
                </button>
              </li>
              {REP_ANALYTICS_PRESET_OPTIONS.map((opt) => {
                const candidate = presetRange(opt.days);
                const active = isSameAnalyticsRange(value, candidate);
                return (
                  <li key={opt.days}>
                    <button
                      type="button"
                      onClick={() => selectPreset(opt.days)}
                      className={cn(
                        repAnalyticsUi.interactive,
                        'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-[13px]',
                        active
                          ? 'bg-[color:var(--blue)]/[0.1] font-semibold text-[color:var(--blue)]'
                          : 'text-[color:var(--t1)] hover:bg-[color:var(--s2)]/60',
                      )}
                    >
                      {opt.label}
                      {active ? <Check className="size-4 shrink-0" aria-hidden /> : null}
                    </button>
                  </li>
                );
              })}
              <li className="mt-1 border-t border-[color:var(--line2)] pt-1">
                <button
                  type="button"
                  onClick={openCustom}
                  className={cn(
                    repAnalyticsUi.interactive,
                    'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-[13px]',
                    customActive
                      ? 'bg-[color:var(--blue)]/[0.1] font-semibold text-[color:var(--blue)]'
                      : 'text-[color:var(--t1)] hover:bg-[color:var(--s2)]/60',
                  )}
                >
                  Custom range
                  {customActive ? <Check className="size-4 shrink-0" aria-hidden /> : null}
                </button>
              </li>
            </ul>
          ) : (
            <div className="p-4">
              <p className="text-[12px] font-medium text-[color:var(--t2)]">Pick your dates</p>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">From</span>
                  <input
                    type="date"
                    value={draftStart}
                    max={draftEnd || isoDateOnly(new Date())}
                    onChange={(e) => setDraftStart(e.target.value)}
                    className="h-9 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 text-[12px] text-[color:var(--t1)] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/30"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">To</span>
                  <input
                    type="date"
                    value={draftEnd}
                    min={draftStart || undefined}
                    max={isoDateOnly(new Date())}
                    onChange={(e) => setDraftEnd(e.target.value)}
                    className="h-9 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 text-[12px] text-[color:var(--t1)] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/30"
                  />
                </label>
              </div>
              {customTooLong ? (
                <p className="mt-2 text-[11px] text-amber-400/90">Maximum range is 365 days.</p>
              ) : null}
              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCustomMode(false)}
                  className="rounded-lg px-3 py-1.5 text-[12px] text-[color:var(--t2)] hover:text-[color:var(--t1)]"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={applyCustom}
                  disabled={!draftStart || !draftEnd || customTooLong}
                  className="rounded-lg bg-[color:var(--blue)] px-3 py-1.5 text-[12px] font-semibold text-white disabled:opacity-50"
                >
                  Apply
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
