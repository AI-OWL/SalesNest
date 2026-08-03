'use client';

import { useRouter } from 'next/navigation';

export type LeaderboardRep = {
  id: string;
  name: string;
  initials: string;
  role: string;
  score: number;
  xp: number;
  completion_pct: number;
  week_delta: number | null;
  rank: number;
};

function scoreColors(score: number): { bg: string; fg: string; fill: string } {
  if (score >= 80) return { bg: 'rgba(48,209,88,.12)', fg: 'var(--g)', fill: 'var(--g)' };
  if (score >= 60) return { bg: 'rgba(79,142,247,.12)', fg: 'var(--blue)', fill: 'var(--blue)' };
  if (score >= 40) return { bg: 'var(--s3)', fg: 'var(--t2)', fill: 'var(--t2)' };
  return { bg: 'rgba(255,69,58,.12)', fg: 'var(--r)', fill: 'var(--r)' };
}

function rankColor(rank: number, score: number): string {
  if (rank === 1) return 'var(--a)';
  if (rank <= 3) return 'var(--t3)';
  if (score < 60) return 'var(--r)';
  return 'var(--t3)';
}

export function WorkspaceLeaderboard({ reps }: { reps: LeaderboardRep[] }) {
  const router = useRouter();
  const list = reps.slice(0, 6);

  return (
    <section
      className="overflow-hidden rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]"
      aria-label="Team leaderboard"
    >
      <header className="flex items-center justify-between border-b border-[color:var(--line)] px-[18px] pb-2.5 pt-[13px]">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[color:var(--t3)]">Rankings</p>
          <h2 className="mt-0.5 text-[13px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Team leaderboard</h2>
        </div>
        <button
          type="button"
          onClick={() => router.push('/team?tab=rankings')}
          className="cursor-pointer border-0 bg-transparent p-0 text-[11px] font-medium text-[color:var(--blue)]"
        >
          Full board →
        </button>
      </header>
      <div className="flex items-center border-b border-[color:var(--line)] px-[18px] pb-1.5 pt-2 text-[11px] font-medium text-[color:var(--t3)]">
        <span className="w-6 shrink-0 text-left">#</span>
        <span className="w-[34px] shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">Name</span>
        <span className="w-11 shrink-0 text-right">Score</span>
        <span className="mx-4 w-[120px] shrink-0 text-center">Progress</span>
        <span className="w-[60px] shrink-0 text-right">XP</span>
        <span className="w-20 shrink-0 text-right">Completion</span>
        <span className="w-9 shrink-0 text-right">Δ week</span>
      </div>
      <div>
        {list.length === 0 ? (
          <p className="px-[18px] py-6 text-[11px] text-[color:var(--t3)]">No leaderboard data yet.</p>
        ) : (
          list.map((r, i) => {
            const c = scoreColors(r.score);
            const last = i === list.length - 1;
            const deltaNeutral = r.week_delta == null || r.week_delta === 0;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => router.push(`/team?rep=${encodeURIComponent(r.id)}`)}
                className={`flex w-full cursor-pointer items-center border-[color:var(--line)] px-[18px] py-2.5 text-left transition-colors duration-150 hover:bg-[color:var(--s3)] ${
                  last ? '' : 'border-b'
                }`}
              >
                <span
                  className="w-6 shrink-0 text-left text-[12px] font-semibold tabular-nums"
                  style={{ color: rankColor(r.rank, r.score) }}
                >
                  {r.rank}
                </span>
                <span className="mr-2.5 flex w-[34px] shrink-0 justify-center">
                  <span
                    className="flex size-6 items-center justify-center rounded-full text-[9px] font-bold"
                    style={{ background: c.bg, color: c.fg }}
                  >
                    {r.initials}
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-medium text-[color:var(--t1)]">{r.name}</span>
                  <span className="mt-px block truncate text-[11px] text-[color:var(--t3)]">{r.role}</span>
                </span>
                <span className="w-11 shrink-0 text-right text-[13px] font-semibold tabular-nums" style={{ color: c.fg }}>
                  {r.score}
                </span>
                <span className="mx-4 w-[120px] shrink-0">
                  <span className="block h-[3px] overflow-hidden rounded-sm bg-[color:var(--s4)]">
                    <span className="block h-full rounded-sm" style={{ width: `${r.score}%`, background: c.fill }} />
                  </span>
                </span>
                <span className="w-[60px] shrink-0 text-right text-[11px] text-[color:var(--t3)] tabular-nums">{r.xp} XP</span>
                <span className="w-20 shrink-0 text-right text-[11px] font-medium tabular-nums" style={{ color: c.fg }}>
                  {r.completion_pct}%
                </span>
                <span className="w-9 shrink-0 text-right text-[11px] font-semibold tabular-nums">
                  {deltaNeutral ? (
                    <span className="text-[color:var(--t3)]">·</span>
                  ) : r.week_delta! > 0 ? (
                    <span className="text-[color:var(--g)]">+{r.week_delta}</span>
                  ) : (
                    <span className="text-[color:var(--r)]">−{Math.abs(r.week_delta!)}</span>
                  )}
                </span>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}
