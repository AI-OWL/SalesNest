'use client';

import { cn } from '@/lib/utils';

const RANGE_OPTIONS = [
  { key: '7d' as const, days: 7, label: '7D' },
  { key: '30d' as const, days: 30, label: '30D' },
  { key: '90d' as const, days: 90, label: '90D' },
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
    <header className="flex shrink-0 items-start justify-between bg-[color:var(--bg)] px-7 pb-0 pt-7 antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
      <div className="min-w-0">
        <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">{roleLabel}</p>
        <h1 className="mb-1 text-[30px] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
          {greeting}, {displayFirstName}
        </h1>
        <p className="text-[12px] font-normal tracking-[-0.01em] text-[color:var(--t3)]">
          {company}
          {industryLine?.trim() ? (
            <>
              <span> · </span>
              {industryLine.trim()}
            </>
          ) : null}
        </p>
      </div>
      <div
        className="flex shrink-0 gap-px rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] p-[3px]"
        role="group"
        aria-label="Time range"
      >
        {RANGE_OPTIONS.map((opt) => {
          const active = rangeDays === opt.days;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => onRangeDaysChange(opt.days)}
              className={cn(
                'cursor-pointer rounded-md px-3 py-[5px] text-[11px] font-medium tracking-[-0.01em] transition-colors duration-150',
                active ? 'bg-[color:var(--s4)] text-[color:var(--t1)]' : 'bg-transparent text-[color:var(--t3)] hover:text-[color:var(--t2)]',
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </header>
  );
}
