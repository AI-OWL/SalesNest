'use client';

import { TrendingUp } from 'lucide-react';
import type { CompletionPointLite } from './hatchOverviewTypes';

type Props = {
  points: CompletionPointLite[];
  rangeDays: number;
};

export function HatchCompletionTrendMini({ points, rangeDays }: Props) {
  const slice = points.length > 24 ? points.slice(-24) : points;
  const vals = slice.map((p) => p.completion_pct);
  const maxV = Math.max(1, ...vals, 100);
  const w = 320;
  const h = 72;
  const pad = 4;
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;
  const n = Math.max(2, slice.length);
  const coords = slice.map((p, i) => {
    const x = pad + (innerW * i) / Math.max(1, n - 1);
    const y = pad + innerH - (p.completion_pct / maxV) * innerH;
    return `${x},${y}`;
  });
  const polyline = coords.join(' ');

  return (
    <div className="rounded-2xl border border-nestBorder bg-nestCard p-6">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-nestGreen/15 text-nestGreen">
            <TrendingUp className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-zinc-100">Completion trend</h2>
            <p className="mt-0.5 text-xs text-zinc-500">Modeled cohort completion % · last {rangeDays} days</p>
          </div>
        </div>
      </div>
      {slice.length < 2 ? (
        <p className="text-xs text-zinc-500">Trend appears once analytics load for your range.</p>
      ) : (
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="h-20 w-full text-nestGreen"
          role="img"
          aria-label="Completion percentage trend"
        >
          <polyline
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            points={polyline}
          />
          {slice.map((p, i) => {
            const x = pad + (innerW * i) / Math.max(1, n - 1);
            const y = pad + innerH - (p.completion_pct / maxV) * innerH;
            return <circle key={p.date} cx={x} cy={y} r={2.5} fill="currentColor" />;
          })}
        </svg>
      )}
    </div>
  );
}
