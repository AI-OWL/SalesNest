import type { ReactNode } from 'react';
import { flockCopy } from '@/lib/wording/flock';

export const DROP_COLUMN_FRAME = 'overflow-hidden rounded-2xl border border-[color:var(--line)] bg-[color:var(--s1)]';

/** Rows separated by hairlines, like a timeline. Pair with <DropCard variant="row" />. */
export function DropColumn({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className ?? 'flex flex-col divide-y divide-[color:var(--line)]'}>{children}</div>;
}

export function DropSkeletons({ count = 3 }: { count?: number }) {
  return (
    <div className="divide-y divide-[color:var(--line)]" aria-busy aria-live="polite">
      <span className="sr-only">{flockCopy.loading}</span>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex animate-pulse gap-3 px-4 py-4">
          <div className="size-12 shrink-0 rounded-full bg-[color:var(--s4)]" />
          <div className="flex flex-1 flex-col gap-2 pt-1">
            <div className="h-3.5 w-1/3 rounded-full bg-[color:var(--s4)]" />
            <div className="h-3.5 w-11/12 rounded-full bg-[color:var(--s4)]" />
            <div className="h-3.5 w-2/3 rounded-full bg-[color:var(--s4)]" />
          </div>
        </div>
      ))}
    </div>
  );
}
