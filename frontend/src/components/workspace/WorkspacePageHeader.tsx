'use client';

import { RangeSegmentedControl, type RangeSegmentOption } from '@/components/ui/range-segmented-control';
import { GlobalChromeActions } from '@/components/layout/GlobalChromeActions';

const RANGE_OPTIONS: readonly RangeSegmentOption[] = [
  { key: '7d', value: 7, label: '7D' },
  { key: '30d', value: 30, label: '30D' },
  { key: '90d', value: 90, label: '90D' },
];

export type WorkspacePageHeaderProps = {
  roleLabel: string;
  greeting: string;
  displayFirstName: string;
  company: string;
  industryLine?: string | null;
  rangeDays: number;
  onRangeDaysChange: (days: number) => void;
};

export function WorkspacePageHeader({
  roleLabel,
  greeting,
  displayFirstName,
  company,
  industryLine,
  rangeDays,
  onRangeDaysChange,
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
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <RangeSegmentedControl
          value={rangeDays}
          options={RANGE_OPTIONS}
          onChange={onRangeDaysChange}
          ariaLabel="Dashboard time range"
          className="shrink-0"
        />
        <GlobalChromeActions />
      </div>
    </header>
  );
}
