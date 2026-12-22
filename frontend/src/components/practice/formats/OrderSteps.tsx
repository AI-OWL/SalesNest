'use client';

type Props = {
  steps: string[];
  order: string[];
  onChange: (order: string[]) => void;
  disabled?: boolean;
};

export function OrderSteps({ steps, order, onChange, disabled }: Props) {
  const pool = steps.length ? steps : order;
  const move = (from: number, dir: -1 | 1) => {
    const to = from + dir;
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    const tmp = next[from];
    next[from] = next[to];
    next[to] = tmp;
    onChange(next);
  };

  const current = order.length ? order : pool;

  return (
    <ol className="flex flex-col gap-2">
      {current.map((step, i) => (
        <li
          key={`${step}-${i}`}
          className="flex items-center gap-2 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2"
        >
          <span className="tabular-nums text-sn-xs text-[color:var(--t3)]">{i + 1}</span>
          <span className="flex-1 text-sn-sm text-[color:var(--t1)]">{step}</span>
          <div className="flex gap-1">
            <button
              type="button"
              disabled={disabled || i === 0}
              onClick={() => move(i, -1)}
              className="rounded-md px-2 py-1 text-sn-xs text-[color:var(--t2)] hover:bg-[color:var(--s3)]/50 disabled:opacity-40"
              aria-label="Move up"
            >
              ↑
            </button>
            <button
              type="button"
              disabled={disabled || i === current.length - 1}
              onClick={() => move(i, 1)}
              className="rounded-md px-2 py-1 text-sn-xs text-[color:var(--t2)] hover:bg-[color:var(--s3)]/50 disabled:opacity-40"
              aria-label="Move down"
            >
              ↓
            </button>
          </div>
        </li>
      ))}
    </ol>
  );
}
