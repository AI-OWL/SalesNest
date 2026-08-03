'use client';

import { AnalyticsDateRangeControl } from '@/components/analytics/AnalyticsDateRangeControl';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';

export type WorkspacePageHeaderProps = {
  roleLabel: string;
  greeting: string;
  displayFirstName: string;
  company: string;
  industryLine?: string | null;
  /** Client context line , DNA %, new-hire course, module count. */
  contextLine?: string | null;
  dateRange: AnalyticsDateRange;
  onDateRangeChange: (range: AnalyticsDateRange) => void;
  /** When false, hides the date range filter (e.g. all KPIs are zero). */
  showDateRange?: boolean;
};

export function WorkspacePageHeader({
  roleLabel,
  greeting,
  displayFirstName,
  company,
  industryLine,
  contextLine,
  dateRange,
  onDateRangeChange,
  showDateRange = true,
}: WorkspacePageHeaderProps) {
  return (
    <header className="flex w-full min-w-0 shrink-0 items-start justify-between gap-4 bg-[color:var(--bg)] pb-8 pt-7 antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
      <div className="min-w-0 flex-1">
        <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">{roleLabel}</p>
        <h1 className="mb-2 text-[30px] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
          {greeting}, {displayFirstName}
        </h1>
        <p className="text-[13px] font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
          {company}
          {industryLine?.trim() ? (
            <>
              <span className="text-[color:var(--t3)]"> · </span>
              <span className="text-[color:color-mix(in_oklab,var(--t2)_88%,var(--t1)_12%)]">{industryLine.trim()}</span>
            </>
          ) : null}
        </p>
        {contextLine?.trim() ? (
          <p className="mt-1.5 text-[12px] leading-relaxed text-[color:var(--t3)]">{contextLine.trim()}</p>
        ) : null}
      </div>
      {showDateRange ? (
        <div className="flex shrink-0 items-center gap-2">
          <AnalyticsDateRangeControl
            value={dateRange}
            onChange={onDateRangeChange}
            ariaLabel="Dashboard time range"
            className="shrink-0"
          />
        </div>
      ) : null}
    </header>
  );
}
