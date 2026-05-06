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
      <div
        className="flex shrink-0 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-1 shadow-sm"
        role="group"
        aria-label="Dashboard time range"
      >
        {RANGE_OPTIONS.map((opt) => {
          const active = rangeDays === opt.days;
          return (
            <button
              key={opt.key}
              type="button"
              aria-pressed={active}
              aria-label={`${opt.days} day window`}
              onClick={() => onRangeDaysChange(opt.days)}
              className={cn(
                'min-h-9 min-w-[3.25rem] cursor-pointer rounded-md px-3 py-2 text-[12px] font-semibold tabular-nums tracking-tight transition-[background-color,color,box-shadow] duration-150 ease-out',
                active
                  ? 'bg-[color:var(--bt)] text-[color:var(--blue)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                  : 'bg-transparent text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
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
