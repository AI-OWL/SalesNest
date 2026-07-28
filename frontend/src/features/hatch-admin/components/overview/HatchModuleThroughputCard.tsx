'use client';

import { Layers } from 'lucide-react';
import type { ModuleThroughputRow } from './hatchOverviewTypes';
import { cn } from '@/lib/utils';

type Props = { rows: ModuleThroughputRow[] };

export function HatchModuleThroughputCard({ rows }: Props) {
  return (
    <div className="rounded-2xl border border-nestBorder bg-nestCard p-6">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-nestAccent/10 text-nestAccent">
          <Layers className="h-4 w-4" aria-hidden />
        </span>
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-zinc-100">Module performance</h2>
          <p className="mt-0.5 text-xs text-zinc-500">Pass rate by module across enrolled reps</p>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-zinc-500">Heatmap data will appear after reps start modules.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.moduleId}>
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-xs font-medium text-zinc-200">{row.title}</span>
                <span className="shrink-0 font-mono text-[10px] font-bold text-zinc-400">
                  {row.avgScore != null ? `${row.avgScore} avg` : '—'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-nestBg">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all',
                      row.passRate == null
                        ? 'bg-zinc-600'
                        : row.passRate >= 70
                          ? 'bg-nestGreen'
                          : row.passRate >= 40
                            ? 'bg-nestAccent'
                            : 'bg-zinc-600',
                    )}
                    style={{ width: `${row.passRate == null ? 0 : Math.min(100, row.passRate)}%` }}
                  />
                </div>
                <span className="w-8 shrink-0 text-right text-[10px] font-bold text-zinc-300">
                  {row.passRate != null ? `${row.passRate}%` : '—'}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
