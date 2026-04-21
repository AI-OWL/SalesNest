'use client';

import { BarChart3 } from 'lucide-react';
import type { ScoreBucketRow } from './hatchOverviewTypes';

type Props = { buckets: ScoreBucketRow[] };

export function HatchScoreDistributionCard({ buckets }: Props) {
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const total = buckets.reduce((s, b) => s + b.count, 0);

  return (
    <div className="rounded-2xl border border-nestBorder bg-nestCard p-6">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-nestAccent/10 text-nestAccent">
          <BarChart3 className="h-4 w-4" aria-hidden />
        </span>
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-zinc-100">Score bands</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Rep count by average assessment band
            {total > 0 ? ` · ${total} reps` : ''}
          </p>
        </div>
      </div>
      <ul className="space-y-2.5">
        {buckets.map((b) => (
          <li key={b.label}>
            <div className="mb-0.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-zinc-500">
              <span>{b.label}</span>
              <span className="font-mono text-zinc-300">{b.count}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-nestBg">
              <div
                className="h-full rounded-full bg-nestAccent/80"
                style={{ width: `${Math.round((b.count / max) * 100)}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
