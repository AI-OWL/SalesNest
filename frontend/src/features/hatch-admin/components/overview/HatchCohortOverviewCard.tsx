'use client';

import type { TeamStats } from '@/features/hatch-admin/api';
import { cohortSegments } from './hatchOverviewDerived';

type Props = { stats: TeamStats };

export function HatchCohortOverviewCard({ stats }: Props) {
  const total = Math.max(0, stats.total_enrolled);
  const segments = cohortSegments(stats);
  const pctSum = segments.reduce((s, x) => s + x.value, 0);
  const barFlex = segments.map((seg) => {
    if (pctSum <= 0) return 1;
    return Math.max(0.08, seg.value / pctSum);
  });
  const showBar = total > 0 && segments.length > 0 && pctSum > 0;

  return (
    <div className="rounded-2xl border border-nestBorder bg-nestCard p-6">
      <h2 className="text-sm font-semibold tracking-tight text-zinc-100">Cohort snapshot</h2>
      <p className="mt-1 text-xs text-zinc-500">Enrollment mix across your Hatch program</p>
      <div className="mt-5 flex items-baseline justify-between gap-2">
        <p className="text-3xl font-bold tabular-nums text-zinc-100">{total}</p>
        <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">enrolled</span>
      </div>
      {total === 0 ? (
        <p className="mt-4 text-xs text-zinc-500">Invite reps to see progress split here.</p>
      ) : !showBar ? (
        <p className="mt-4 text-xs text-zinc-500">Status breakdown will appear as reps advance through modules.</p>
      ) : (
        <>
          <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-nestBg">
            {segments.map((seg, i) => (
              <div
                key={seg.key}
                className={`${seg.tone} first:rounded-l-full last:rounded-r-full`}
                style={{ flex: barFlex[i] ?? 1 }}
                title={`${seg.label}: ${seg.value}`}
              />
            ))}
          </div>
          <ul className="mt-4 space-y-2">
            {segments.map((seg) => (
              <li key={seg.key} className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 text-zinc-400">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${seg.tone}`} />
                  {seg.label}
                </span>
                <span className="font-mono font-semibold text-zinc-200">{seg.value}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="mt-4 border-t border-nestBorder pt-4">
        <div className="flex items-center justify-between text-xs">
          <span className="text-zinc-500">Avg. cohort progress</span>
          <span className="font-bold text-nestAccent">{Math.round(stats.avg_progress_percent)}%</span>
        </div>
      </div>
    </div>
  );
}
