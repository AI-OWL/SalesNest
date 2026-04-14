import type { ReactNode } from 'react';

/** Uppercase chapter kicker — matches Hatch admin section labels (brand red). */
export function ChapterLabel({ children }: { children: ReactNode }) {
  return (
    <p className="mb-0 text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--sn-red)] sm:text-[11px]">
      {children}
    </p>
  );
}
