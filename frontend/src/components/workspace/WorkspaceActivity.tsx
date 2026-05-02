'use client';

import type { ReactNode } from 'react';

export type WorkspaceActivityVariant = 'success' | 'active' | 'warning' | 'neutral';

export type WorkspaceActivityRow = {
  title: string;
  sub: string;
  time: string;
  variant: WorkspaceActivityVariant;
};

const DOT: Record<WorkspaceActivityVariant, string> = {
  success: 'var(--g)',
  active: 'var(--blue)',
  warning: 'var(--a)',
  neutral: 'var(--t3)',
};

function WorkspaceCardHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <header className="flex h-[46px] shrink-0 items-center justify-between gap-3 border-b border-[color:var(--line)] px-5">
      <h2 className="min-w-0 truncate text-[13px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">{title}</h2>
      {right ? <div className="shrink-0">{right}</div> : null}
    </header>
  );
}

export function WorkspaceActivity({ rows }: { rows: WorkspaceActivityRow[] }) {
  const list = rows.slice(0, 5);
  return (
    <section
      className="flex h-full min-h-[280px] flex-col overflow-hidden rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] md:min-h-[300px]"
      aria-label="Recent activity"
    >
      <WorkspaceCardHeader title="Activity" />

      <ul className="flex min-h-0 flex-1 list-none flex-col p-0">
        {list.map((row, i) => (
          <li
            key={`${row.title}-${i}`}
            className="grid shrink-0 grid-cols-[5px_1fr_76px] items-start gap-x-3 border-b border-[color:var(--line)] px-5 py-3 last:border-b-0"
          >
            <span
              className="mt-[5px] size-[5px] shrink-0 rounded-full"
              style={{ background: DOT[row.variant] }}
              aria-hidden
            />
            <div className="min-w-0">
              <p className="truncate text-[12px] font-medium leading-snug tracking-[-0.01em] text-[color:var(--t1)]">
                {row.title}
              </p>
              {row.sub ? (
                <p className="mt-0.5 truncate text-[11px] leading-snug text-[color:var(--t3)]">{row.sub}</p>
              ) : null}
            </div>
            <p className="shrink-0 pt-[1px] text-right text-[11px] tabular-nums text-[color:var(--t3)]">{row.time}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
