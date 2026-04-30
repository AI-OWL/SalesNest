'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowSquareOut, DotsThreeVertical } from '@phosphor-icons/react';
import type { RepDetail } from '@/features/hatch-admin/types/commandCenterTypes';
import { WORKSPACE_CARD_CLASS } from '@/components/hatch/hatchUiTokens';
import { SKILL_RADAR_DIMENSIONS } from '@/features/hatch-admin/types/commandCenterTypes';
import { cn } from '@/lib/utils';

function avgScore(dimensions: RepDetail['dimensions']): number {
  const vals = SKILL_RADAR_DIMENSIONS.map((d) => Number(dimensions[d] ?? 0)).filter(Number.isFinite);
  if (!vals.length) return 0;
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

function topAndWeak(dimensions: RepDetail['dimensions']): { top: string; weak: string } {
  const pairs = SKILL_RADAR_DIMENSIONS.map((d) => ({ d, v: Number(dimensions[d] ?? 0) }));
  const sorted = [...pairs].sort((a, b) => b.v - a.v);
  const top = sorted[0]?.d ?? '—';
  const weak = sorted[sorted.length - 1]?.d ?? '—';
  return { top, weak };
}

function scoreClass(score: number): string {
  if (score >= 80) return 'text-primary';
  if (score >= 60) return 'text-foreground';
  if (score >= 40) return 'text-amber-600 dark:text-amber-400';
  return 'text-destructive';
}

type SortKey = 'name' | 'score' | 'sessions';

export type TeamAnalysisProps = {
  reps: RepDetail[];
  /** Lighter frame for nested enterprise canvas. */
  variant?: 'default' | 'flush';
};

export function TeamAnalysis({ reps, variant = 'default' }: TeamAnalysisProps) {
  const [sortKey, setSortKey] = useState<SortKey>('score');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const rows = useMemo(() => {
    const decorated = reps.map((r) => ({
      rep: r,
      score: avgScore(r.dimensions),
      ...topAndWeak(r.dimensions),
    }));
    decorated.sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'name') return mul * a.rep.name.localeCompare(b.rep.name);
      if (sortKey === 'sessions') return mul * (a.rep.sessionsCount - b.rep.sessionsCount);
      return mul * (a.score - b.score);
    });
    return decorated;
  }, [reps, sortDir, sortKey]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const flush = variant === 'flush';

  if (!reps.length) {
    return (
      <section
        className={cn(
          'rounded-[var(--r-xl)] p-10 text-center',
          flush ? cn(WORKSPACE_CARD_CLASS, 'rounded-[var(--r-xl)]') : 'border',
        )}
        style={flush ? undefined : { background: 'var(--bg-1)', borderColor: 'var(--border-1)' }}
        aria-label="Team analysis"
      >
        <p className="text-[15px] font-semibold" style={{ fontFamily: 'var(--font-display)', color: 'var(--text-0)' }}>
          No reps in the analysis yet
        </p>
        <p className="mx-auto mt-2 max-w-md text-[13px]" style={{ color: 'var(--text-2)', fontFamily: 'var(--font-body)' }}>
          Invite your team to enroll so session counts, scores, and coaching columns populate here.
        </p>
        <Link
          href="/hatch/admin/invite"
          className="mt-6 inline-flex items-center gap-2 rounded-[var(--r-md)] bg-primary px-4 py-2 text-[13px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
        >
          Invite reps
          <ArrowSquareOut className="h-4 w-4" aria-hidden />
        </Link>
      </section>
    );
  }

  return (
    <section
      className={cn(
        'overflow-hidden rounded-[var(--r-xl)]',
        flush ? cn(WORKSPACE_CARD_CLASS, 'rounded-[var(--r-xl)] shadow-sm') : 'border',
      )}
      style={flush ? undefined : { background: 'var(--bg-1)', borderColor: 'var(--border-1)', boxShadow: 'var(--shadow-card)' }}
      aria-label="Team analysis"
    >
      <header
        className={cn(
          'flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between',
          flush ? 'border-b border-[color:var(--line)]' : 'border-b',
        )}
        style={flush ? undefined : { borderColor: 'var(--border-0)' }}
      >
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[color:var(--blue)]">Team analysis</p>
          <h2 className="mt-1 text-[18px] font-semibold" style={{ fontFamily: 'var(--font-display)', color: 'var(--text-0)' }}>
            Rep performance
          </h2>
          <p className="mt-1 text-[12px]" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-body)' }}>
            {reps.length} rep{reps.length === 1 ? '' : 's'} · sortable
          </p>
        </div>
        <Link
          href="/hatch/admin/invite"
          className="inline-flex shrink-0 items-center justify-center rounded-[var(--r-md)] bg-primary px-3 py-2 text-[12px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
        >
          Invite reps
        </Link>
      </header>

      <div className="overflow-x-auto">
        <table className="min-w-[800px] w-full text-left text-[13px]" style={{ fontFamily: 'var(--font-body)' }}>
          <thead>
            <tr className="border-b" style={{ borderColor: 'var(--border-0)' }}>
              <th className="px-4 py-3 font-semibold" style={{ color: 'var(--text-2)' }}>
                <button type="button" className="hover:text-[var(--text-0)]" onClick={() => toggleSort('name')}>
                  Rep {sortKey === 'name' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </button>
              </th>
              <th className="px-4 py-3 font-semibold" style={{ color: 'var(--text-2)' }}>
                Status
              </th>
              <th className="px-4 py-3 font-semibold" style={{ color: 'var(--text-2)' }}>
                <button type="button" className="hover:text-[var(--text-0)]" onClick={() => toggleSort('sessions')}>
                  Sessions {sortKey === 'sessions' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </button>
              </th>
              <th className="px-4 py-3 font-semibold" style={{ color: 'var(--text-2)' }}>
                <button type="button" className="hover:text-[var(--text-0)]" onClick={() => toggleSort('score')}>
                  Avg score {sortKey === 'score' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </button>
              </th>
              <th className="px-4 py-3 font-semibold" style={{ color: 'var(--text-2)' }}>
                Progress
              </th>
              <th className="px-4 py-3 font-semibold" style={{ color: 'var(--text-2)' }}>
                Top skill
              </th>
              <th className="px-4 py-3 font-semibold" style={{ color: 'var(--text-2)' }}>
                Needs work
              </th>
              <th className="px-4 py-3 font-semibold" style={{ color: 'var(--text-2)' }}>
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ rep, score, top, weak }, rowIdx) => {
              const progress = Math.min(100, Math.max(0, score));
              const status =
                rep.sessionsCount >= 10 ? 'Active' : rep.sessionsCount > 0 ? 'Idle' : 'Not started';
              const statusStyle =
                status === 'Active'
                  ? 'border border-primary/25 bg-primary/10 text-primary'
                  : status === 'Idle'
                    ? 'bg-[var(--pivot-10)] text-[var(--pivot)] border border-[var(--pivot-border)]'
                    : 'bg-[var(--bg-2)] text-[var(--text-3)] border border-[var(--border-1)]';
              const lastRow = rowIdx === rows.length - 1;
              return (
                <tr
                  key={rep.name}
                  className={cn(
                    'transition-colors hover:bg-[var(--bg-2)]/50',
                    !lastRow && 'border-b',
                  )}
                  style={!lastRow ? { borderColor: 'var(--border-0)' } : undefined}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                        style={{
                          background: 'linear-gradient(135deg, hsl(var(--primary) / 0.2), hsl(var(--chart-3) / 0.25))',
                          color: 'var(--text-0)',
                        }}
                      >
                        {rep.initials}
                      </span>
                      <span className="font-medium" style={{ color: 'var(--text-0)' }}>
                        {rep.name}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', statusStyle)}>
                      {status === 'Active' ? (
                        <span className="relative flex h-2 w-2">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-40" />
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
                        </span>
                      ) : null}
                      {status}
                    </span>
                  </td>
                  <td className="px-4 py-3 tabular-nums" style={{ color: 'var(--text-1)' }}>
                    {rep.sessionsCount}
                  </td>
                  <td className={cn('px-4 py-3 text-[14px] font-bold tabular-nums', scoreClass(score))}>{score}</td>
                  <td className="px-4 py-3">
                    <div className="flex max-w-[120px] items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: 'var(--bg-3)' }}>
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${progress}%`,
                            background: `linear-gradient(90deg, hsl(var(--chart-3)), hsl(var(--primary)))`,
                          }}
                        />
                      </div>
                      <span className="w-8 text-right text-[11px] tabular-nums" style={{ color: 'var(--text-3)' }}>
                        {progress}%
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-block rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                      {top}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className="inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold"
                      style={{ background: 'var(--pivot-10)', color: 'var(--pivot)', border: '1px solid var(--pivot-border)' }}
                    >
                      {weak}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/lab`}
                      className="inline-flex items-center justify-center rounded-[var(--r-md)] border p-1.5 transition-colors hover:bg-[var(--bg-3)]"
                      style={{ borderColor: 'var(--border-2)', color: 'var(--text-2)' }}
                      aria-label={`Actions for ${rep.name}`}
                    >
                      <DotsThreeVertical className="h-5 w-5" aria-hidden />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
