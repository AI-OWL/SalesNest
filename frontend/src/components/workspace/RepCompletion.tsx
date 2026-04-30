'use client';

import { useRouter } from 'next/navigation';

export type RepCompletionRow = {
  id: string;
  name: string;
  initials: string;
  completion_pct: number;
};

function bandColors(pct: number): { bg: string; fg: string } {
  if (pct >= 80) return { bg: 'rgba(48,209,88,.12)', fg: 'var(--g)' };
  if (pct >= 60) return { bg: 'rgba(79,142,247,.12)', fg: 'var(--blue)' };
  if (pct >= 40) return { bg: 'rgba(255,159,10,.12)', fg: 'var(--a)' };
  return { bg: 'rgba(255,69,58,.12)', fg: 'var(--r)' };
}

export function RepCompletion({ reps }: { reps: RepCompletionRow[] }) {
  const router = useRouter();
  const list = reps.slice(0, 5);

  return (
    <section
      className="flex min-h-0 flex-col overflow-hidden rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]"
      aria-label="Rep completion"
    >
      <div className="border-b border-[color:var(--line)] px-[18px] pb-2.5 pt-3">
        <p className="text-[10px] font-medium uppercase tracking-[0.04em] text-[color:var(--t3)]">Cohort</p>
        <h2 className="mt-0.5 text-[13px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Rep completion</h2>
      </div>
      <div className="px-[18px] pb-3 pt-[14px]">
        {list.length === 0 ? (
          <p className="py-4 text-[11px] text-[color:var(--t3)]">No rep completion data yet.</p>
        ) : (
          list.map((r, i) => {
            const c = bandColors(r.completion_pct);
            const isLast = i === list.length - 1;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => router.push(`/sessions?rep=${encodeURIComponent(r.id)}`)}
                className={`flex w-full cursor-pointer items-center gap-[9px] border-[color:var(--line)] py-[7px] text-left transition-colors duration-150 hover:bg-[color:var(--s3)] ${
                  isLast ? '' : 'border-b'
                }`}
              >
                <span
                  className="flex size-5 shrink-0 items-center justify-center rounded-full text-[8px] font-bold"
                  style={{ background: c.bg, color: c.fg }}
                >
                  {r.initials}
                </span>
                <span className="min-w-[70px] max-w-[90px] shrink-0 truncate text-[11px] font-medium text-[color:var(--t1)]">
                  {r.name}
                </span>
                <span className="mx-1 min-w-0 flex-1">
                  <span className="block h-[3px] overflow-hidden rounded-sm bg-[color:var(--s4)]">
                    <span className="block h-full rounded-sm" style={{ width: `${r.completion_pct}%`, background: c.fg }} />
                  </span>
                </span>
                <span className="min-w-[28px] shrink-0 text-right text-[11px] font-semibold tabular-nums" style={{ color: c.fg }}>
                  {r.completion_pct}%
                </span>
              </button>
            );
          })
        )}
        <button
          type="button"
          onClick={() => router.push('/sessions')}
          className="mt-2 cursor-pointer border-0 bg-transparent p-0 text-left text-[11px] font-medium text-[color:var(--blue)]"
        >
          View all →
        </button>
      </div>
    </section>
  );
}
