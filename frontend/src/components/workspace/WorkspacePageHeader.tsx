'use client';

import { AnalyticsDateRangeControl } from '@/components/analytics/AnalyticsDateRangeControl';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { CommandPaletteTrigger } from '@/components/command/CommandPalette';

export type WorkspacePageHeaderProps = {
  roleLabel?: string;
  greeting: string;
  displayFirstName: string;
  company: string;
  industryLine?: string | null;
  /** Client context line — DNA %, new-hire course, module count. */
  contextLine?: string | null;
  /** Short supporting line under the greeting (rep overview). */
  subtitle?: string | null;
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
  subtitle,
  dateRange,
  onDateRangeChange,
  showDateRange = true,
}: WorkspacePageHeaderProps) {
  return (
    <header className="flex w-full min-w-0 shrink-0 flex-wrap items-start justify-between gap-x-4 gap-y-3 bg-[color:var(--bg)] pb-8 pt-7 antialiased">
      <div className="min-w-0 flex-1 basis-[11rem]">
        {roleLabel ? (
          <p className="mb-2 text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">{roleLabel}</p>
        ) : null}
        <h1 className="sn-dashboard-welcome mb-2 text-[color:var(--t1)]">
          {greeting}, {displayFirstName}
        </h1>
        {subtitle ? (
          <p className="max-w-xl text-sn-sm leading-relaxed text-[color:var(--t2)]">{subtitle}</p>
        ) : null}
      </div>
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2 sm:gap-2.5">
        <CommandPaletteTrigger className="w-[11.5rem] max-w-full shrink sm:w-[13rem] lg:w-[15rem]" />
        {showDateRange ? (
          <AnalyticsDateRangeControl
            value={dateRange}
            onChange={onDateRangeChange}
            ariaLabel="Dashboard time range"
            className="max-w-full shrink-0"
          />
        ) : null}
      </div>
    </header>
  );
}
