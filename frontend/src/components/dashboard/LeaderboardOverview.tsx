'use client';

import { useMemo } from 'react';
import { Crown, Lightbulb } from 'lucide-react';
import type { SkillMatrixRow, SkillRadarRepSeries } from '@/features/hatch-admin/types/commandCenterTypes';
import { ProgramDashboardPanel } from '@/components/dashboard/ProgramDashboardPanel';
import { cn } from '@/lib/utils';

const HREF = '/leaderboard';
const PODIUM = 3;

function skillAvg(row: SkillMatrixRow) {
  const { pitch, objections, technical, closing } = row.scores;
  return Math.round((pitch + objections + technical + closing) / 4);
}

function radarAvg(rep: SkillRadarRepSeries) {
  const vals = Object.values(rep.dimensions);
  if (!vals.length) return 0;
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

type RankEntry =
  | { source: 'matrix'; name: string; initials: string; score: number }
  | { source: 'radar'; name: string; initials: string; score: number };

type Props = {
  totalEnrolled: number;
  avgProgressPercent: number;
  graduated: number;
  topSkills: SkillMatrixRow[];
  /** When matrix is thin, radar reps (same cohort) can still supply names for the podium. */
  radarFallback: SkillRadarRepSeries[];
};

function buildRankedEntries(matrix: SkillMatrixRow[], radar: SkillRadarRepSeries[]): RankEntry[] {
  if (matrix.length) {
    return [...matrix]
      .map((row) => ({
        source: 'matrix' as const,
        name: row.name,
        initials: row.initials,
        score: skillAvg(row),
      }))
      .sort((a, b) => b.score - a.score);
  }
  if (radar.length) {
    return [...radar]
      .map((rep) => ({
        source: 'radar' as const,
        name: rep.name,
        initials: rep.initials,
        score: radarAvg(rep),
      }))
      .sort((a, b) => b.score - a.score);
  }
  return [];
}

/** Top 3 rankers always visible; micro KPI strip; calm business styling. */
export function LeaderboardOverview({
  totalEnrolled,
  avgProgressPercent,
  graduated,
  topSkills,
  radarFallback,
}: Props) {
  const ranked = useMemo(() => buildRankedEntries(topSkills, radarFallback), [topSkills, radarFallback]);
  const podium = useMemo(() => {
    const slots: (RankEntry | null)[] = ranked.slice(0, PODIUM);
    while (slots.length < PODIUM) slots.push(null);
    return slots;
  }, [ranked]);

  const footer = (
    <p className="flex gap-2.5 text-xs leading-relaxed text-muted-foreground">
      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/80" aria-hidden />
      <span>
        Cohort <span className="font-medium text-foreground">{Math.round(avgProgressPercent)}%</span> avg progress ·{' '}
        <span className="font-medium text-foreground">{totalEnrolled}</span> enrolled · open the board for full rankings.
      </span>
    </p>
  );

  return (
    <ProgramDashboardPanel
      href={HREF}
      eyebrow="Leaderboard"
      title="Top rankers"
      actionLabel="Full board"
      footer={footer}
    >
      <div className="mb-3 grid grid-cols-3 gap-2">
        <Kpi label="Enrolled" value={String(totalEnrolled)} tone="slate" />
        <Kpi label="Avg" value={`${Math.round(avgProgressPercent)}%`} tone="indigo" />
        <Kpi label="Graduated" value={String(graduated)} tone="amber" />
      </div>

      <ul className="divide-y divide-border/80 rounded-lg border border-border/70 bg-muted/10">
        {podium.map((entry, i) => {
          const rank = i + 1;
          if (!entry) {
            return (
              <li key={`empty-${i}`} className="flex items-center gap-3 px-3 py-2.5">
                <span className="flex w-6 shrink-0 justify-center text-xs font-semibold tabular-nums text-muted-foreground">
                  {rank}
                </span>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-dashed border-border bg-background/50 text-[10px] font-medium text-muted-foreground">
                  —
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-muted-foreground">Slot open</p>
                  <p className="text-[11px] text-muted-foreground/90">Enroll and score sims to populate</p>
                </div>
                <span className="text-sm font-medium tabular-nums text-muted-foreground">—</span>
              </li>
            );
          }
          return (
            <li key={`${entry.name}-${rank}`} className="flex items-center gap-3 px-3 py-2.5">
              <span className="flex w-6 shrink-0 justify-center">
                {rank === 1 ? (
                  <Crown className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-label="1st" />
                ) : (
                  <span className="text-xs font-semibold tabular-nums text-muted-foreground">{rank}</span>
                )}
              </span>
              <span
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                  rank === 1 ? 'bg-amber-500/12 text-amber-950 ring-1 ring-amber-500/25 dark:text-amber-50' : 'bg-muted text-foreground',
                )}
              >
                {entry.initials}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">{entry.name}</p>
                <p className="text-[11px] text-muted-foreground">
                  {entry.source === 'matrix' ? 'Matrix index' : 'Voice profile index'}
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">{entry.score}</span>
            </li>
          );
        })}
      </ul>
    </ProgramDashboardPanel>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone: 'slate' | 'indigo' | 'amber' }) {
  const toneCls =
    tone === 'indigo'
      ? 'border-primary/15 bg-primary/[0.06]'
      : tone === 'amber'
        ? 'border-amber-500/20 bg-amber-500/[0.06]'
        : 'border-border bg-background/80';
  return (
    <div className={cn('rounded-md border px-2 py-2 text-center', toneCls)}>
      <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground sm:text-base">{value}</p>
    </div>
  );
}
