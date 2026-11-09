'use client';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { A_FOCUS } from '@/components/analytics/analyticsUi';
import { SELECT_TRIGGER_COMPACT } from '@/components/analytics/adminPage/adminAnalyticsShared';
import { RepPerformanceDateRangeControl } from '@/features/analytics/rep/RepPerformanceDateRangeControl';
import {
  ANALYTICS_COMPARE_MODES,
  analyticsCompareModeLabel,
  type AnalyticsCompareMode,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import { cn } from '@/lib/utils';

export type TeamAnalyticsHeaderFiltersProps = {
  selectedTeamId: string;
  onTeamChange: (id: string) => void;
  teams: { id: string; name: string }[];
  dateRange: AnalyticsDateRange;
  onDateRangeChange: (range: AnalyticsDateRange) => void;
  compareMode: AnalyticsCompareMode;
  onCompareModeChange: (mode: AnalyticsCompareMode) => void;
  className?: string;
};

export function TeamAnalyticsHeaderFilters({
  selectedTeamId,
  onTeamChange,
  teams,
  dateRange,
  onDateRangeChange,
  compareMode,
  onCompareModeChange,
  className,
}: TeamAnalyticsHeaderFiltersProps) {
  const compareTriggerLabel = analyticsCompareModeLabel(compareMode, dateRange);

  const filterChrome =
    'border border-[color:var(--line2)] shadow-[0_1px_2px_rgba(15,23,42,0.04)]';

  return (
    <div
      className={cn(
        'flex w-full min-w-0 flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:gap-2.5',
        className,
      )}
    >
      <Select value={selectedTeamId} onValueChange={onTeamChange}>
        <SelectTrigger
          className={cn(
            A_FOCUS,
            SELECT_TRIGGER_COMPACT,
            filterChrome,
            'w-full sm:w-auto sm:min-w-[10.5rem] sm:max-w-[15rem]',
          )}
          aria-label="Team filter"
        >
          <SelectValue placeholder="All teams" />
        </SelectTrigger>
        <SelectContent align="end">
          {teams.map((t) => (
            <SelectItem key={t.id} value={t.id}>
              {t.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <RepPerformanceDateRangeControl
        value={dateRange}
        onChange={onDateRangeChange}
        className="w-full shrink-0 sm:w-auto sm:min-w-[11.5rem]"
      />

      <Select value={compareMode} onValueChange={(v) => onCompareModeChange(v as AnalyticsCompareMode)}>
        <SelectTrigger
          className={cn(
            A_FOCUS,
            SELECT_TRIGGER_COMPACT,
            filterChrome,
            'w-full sm:w-auto sm:min-w-[19.5rem] sm:max-w-[24rem]',
          )}
          aria-label="Comparison period"
        >
          <span className="min-w-0 text-left sm:whitespace-nowrap">
            Compare: {compareTriggerLabel}
          </span>
        </SelectTrigger>
        <SelectContent align="end">
          {ANALYTICS_COMPARE_MODES.map((mode) => (
            <SelectItem key={mode} value={mode}>
              {analyticsCompareModeLabel(mode, dateRange)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
