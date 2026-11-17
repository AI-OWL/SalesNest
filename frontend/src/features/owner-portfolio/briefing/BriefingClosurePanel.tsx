'use client';

import { ArrowRight } from 'lucide-react';
import type { AlertsHistorySummary } from './api';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';

export function BriefingClosurePanel({
  summary,
  onOpenHistory,
}: {
  summary: AlertsHistorySummary;
  onOpenHistory: () => void;
}) {
  const resolved = summary.resolution_rate_within_window;
  const avgDays = summary.avg_days_to_resolution;
  const recurrence = summary.recurrence_rate;

  return (
    <section
      className={cn(
        ENTERPRISE_SURFACE_STATIC,
        'flex min-h-[280px] flex-col rounded-lg p-4 pb-0 sm:p-5 sm:pb-0',
      )}
      aria-label="How fast flags close"
    >
      <div>
        <h2 className="text-sn-sm font-semibold text-[color:var(--t1)]">How fast flags close</h2>
        <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">
          Resolved within {summary.within_days} days · portfolio average
        </p>
      </div>
      <dl className="mt-5 flex flex-1 flex-col gap-4 py-2">
        <div className="flex items-baseline justify-between gap-3 border-b border-[color:var(--line2)] pb-3">
          <dt className="text-sn-sm text-[color:var(--t2)]">Resolved within {summary.within_days} days</dt>
          <dd className="text-sn-lg font-semibold tabular-nums text-[color:var(--t1)]">
            {resolved % 1 === 0 ? resolved : resolved.toFixed(1)}%
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 border-b border-[color:var(--line2)] pb-3">
          <dt className="text-sn-sm text-[color:var(--t2)]">Average time</dt>
          <dd className="text-sn-lg font-semibold tabular-nums text-[color:var(--t1)]">
            {avgDays.toFixed(1)} days
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-sn-sm text-[color:var(--t2)]">Recurrence</dt>
          <dd className="text-sn-lg font-semibold tabular-nums text-[color:var(--t1)]">
            {recurrence % 1 === 0 ? recurrence : recurrence.toFixed(1)}%
          </dd>
        </div>
      </dl>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--line2)] py-3 pb-4 text-sn-sm sm:pb-5">
        <button
          type="button"
          onClick={onOpenHistory}
          className="inline-flex items-center gap-1 font-semibold text-[color:var(--blue)] hover:underline"
        >
          Open alert history
          <ArrowRight className="size-3.5" aria-hidden />
        </button>
      </div>
    </section>
  );
}