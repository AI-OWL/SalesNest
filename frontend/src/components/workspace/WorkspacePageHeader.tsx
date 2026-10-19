'use client';

import { AnalyticsDateRangeControl } from '@/components/analytics/AnalyticsDateRangeControl';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { CommandPaletteTrigger } from '@/components/command/CommandPalette';

export type WorkspacePageHeaderProps = {
  roleLabel: string;
  greeting: string;
  displayFirstName: string;
  company: string;
  industryLine?: string | null;
  /** Client context line — DNA %, new-hire course, module count. */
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
    <header className="flex w-full min-w-0 shrink-0 items-start justify-between gap-4 bg-[color:var(--bg)] pb-8 pt-7 antialiased">
      <div className="min-w-0 flex-1">
        <p className="mb-2 text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">{roleLabel}</p>
        <h1 className="sn-dashboard-welcome mb-2 text-[color:var(--t1)]">
          {greeting}, {displayFirstName}
        </h1>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <CommandPaletteTrigger />
        {showDateRange ? (
          <AnalyticsDateRangeControl
            value={dateRange}
            onChange={onDateRangeChange}
            ariaLabel="Dashboard time range"
            className="shrink-0"
          />
        ) : null}
      </div>
    </header>
  );
}
