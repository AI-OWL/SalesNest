'use client';

import { cn } from '@/lib/utils';
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens';

const RANGE_OPTIONS = [7, 30, 90] as const;

export type WorkspaceTopBarProps = {
  greeting: string;
  displayFirstName: string;
  company: string;
  productLine: string;
  roleLabel: string;
  rangeDays: number;
  onRangeDaysChange: (days: number) => void;
};

export function WorkspaceTopBar({
  greeting,
  displayFirstName,
  company,
  productLine,
  roleLabel,
  rangeDays,
  onRangeDaysChange,
}: WorkspaceTopBarProps) {
  const meta = [company, productLine, roleLabel].filter(Boolean).join(' · ');
  return (
    <header className="shrink-0 border-b border-[color:var(--line)] bg-[color:var(--s1)] px-[28px] pt-1 pb-1">
      <div className={cn('mx-auto flex min-h-[52px] w-full items-center justify-between gap-6', WORKSPACE_CONTENT_MAX)}>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold tracking-[-0.025em] text-[color:var(--t1)]">
            {greeting}, {displayFirstName}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-[color:var(--t3)]">{meta}</p>
        </div>
        <div
          className="flex shrink-0 items-center gap-px rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] p-[3px]"
          role="group"
          aria-label="Reporting range"
        >
          {RANGE_OPTIONS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => onRangeDaysChange(d)}
              className={cn(
                'cursor-pointer rounded-md px-[11px] py-1 text-[11px] font-medium tracking-[-0.01em] text-[color:var(--t3)] transition-colors duration-150',
                rangeDays === d && 'bg-[color:var(--s4)] text-[color:var(--t1)]',
              )}
            >
              {d}D
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
