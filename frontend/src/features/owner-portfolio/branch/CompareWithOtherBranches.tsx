'use client';

import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PR } from '@/features/owner-portfolio/people-readiness/peopleUi';

/**
 * Portfolio comparison, collapsed by default. Primary tab content stays branch-locked.
 */
export function CompareWithOtherBranches({
  children,
  label = 'Compare with other branches',
  className,
}: {
  children: ReactNode;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className={cn('space-y-3', className)}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'inline-flex items-center gap-1.5 text-[13px] font-semibold text-[color:var(--blue)]',
          PR.ease,
          'hover:underline',
        )}
      >
        {open ? 'Hide comparison' : label}
        <ChevronDown
          className={cn('size-3.5 transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>
      {open ? <div className="space-y-4">{children}</div> : null}
    </div>
  );
}
