'use client';

import { ArrowDown, ArrowUp } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import { api } from '@/lib/api/authFetch';
import { repOverviewCopy } from '@/lib/branding/repOverviewCopy';
import {
  REP_CARD_SURFACE,
  RepCardFooter,
  RepCardHeader,
  RepCardLink,
} from '@/features/home/RepOverviewCardShell';
import { cn } from '@/lib/utils';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return ((parts[0][0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '')).toUpperCase();
}

const VISIBLE_ROWS = 5;

type BoardRow = {
  user_id: string;
  name: string;
  rank: number;
  xp: number;
  change: number;
  modules: number;
};

type HatchBoardRow = {
  user_id: string;
  name?: string;
  rank?: number;
  hatch_xp?: number;
  change?: number;
  modules_completed?: number;
};

const MEDAL: Record<number, string> = {
  1: 'bg-[color:var(--blue)] text-white',
  2: 'bg-[color:color-mix(in_oklab,var(--blue)_16%,transparent)] text-[color:var(--blue)]',
  3: 'bg-[color:color-mix(in_oklab,var(--blue)_16%,transparent)] text-[color:var(--blue)]',
};

const AVATAR_TONES = [
  'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  'bg-teal-500/15 text-teal-700 dark:text-teal-300',
];

function avatarTone(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_TONES[h % AVATAR_TONES.length];
}

function RankChange({ change }: { change: number }) {
  if (!change) {
    return (
      <span className="text-[10px] font-semibold tabular-nums text-[color:var(--t3)]" aria-label="No change">
        0
      </span>
    );
  }
  const up = change > 0;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 text-[10px] font-semibold tabular-nums',
        up ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400',
      )}
      aria-label={up ? `Up ${change}` : `Down ${Math.abs(change)}`}
    >
      {up ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />}
      {Math.abs(change)}
    </span>
  );
}

function BoardRowItem({ row, isMe, leaderXp }: { row: BoardRow; isMe: boolean; leaderXp: number }) {
  const pct = leaderXp > 0 ? Math.max(4, Math.round((row.xp / leaderXp) * 100)) : 0;
  return (
    <li
      className={cn(
        'relative flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors',
        isMe
          ? 'bg-[color:color-mix(in_oklab,var(--blue)_9%,transparent)] ring-1 ring-inset ring-[color:var(--bb)]'
          : 'hover:bg-[color:color-mix(in_oklab,var(--t3)_9%,transparent)]',
      )}
    >
      <span
        className={cn(
          'flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums',
          MEDAL[row.rank] ?? 'text-[color:var(--t2)]',
        )}
      >
        {row.rank}
      </span>
      <span
        className={cn('flex size-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold', avatarTone(row.user_id))}
        aria-hidden
      >
        {initials(row.name)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className={cn('truncate text-sn-sm font-semibold', isMe ? 'text-[color:var(--blue)]' : 'text-[color:var(--t1)]')}>
            {row.name}
          </span>
          {isMe ? (
            <span className="shrink-0 rounded bg-[color:var(--blue)] px-1 py-px text-[9px] font-bold uppercase tracking-wide text-white">
              You
            </span>
          ) : null}
        </span>
        <span className="mt-1 flex items-center gap-2">
          <span className="h-1 flex-1 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--t3)_18%,transparent)]">
            <span
              className={cn('block h-full rounded-full', isMe ? 'bg-[color:var(--blue)]' : 'bg-[color:color-mix(in_oklab,var(--blue)_45%,transparent)]')}
              style={{ width: `${pct}%` }}
            />
          </span>
          <span className="shrink-0 text-[10px] tabular-nums text-[color:var(--t3)]">
            {row.modules} {row.modules === 1 ? 'module' : 'modules'}
          </span>
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5">
        <span className="text-sn-sm font-bold tabular-nums text-[color:var(--t1)]">
          {row.xp.toLocaleString()}
          <span className="ml-0.5 text-[10px] font-medium text-[color:var(--t3)]">XP</span>
        </span>
        <RankChange change={row.change} />
      </span>
    </li>
  );
}

/** Team leaderboard preview with the signed-in rep pinned when outside the top rows. */
export function RepLeaderboardPreviewCard() {
  const { user, initialized } = useAuthStore();
  const { data: board = [], isPending } = useQuery({
    queryKey: ['hatch-leaderboard', user?.id],
    queryFn: async (): Promise<BoardRow[]> => {
      const res = await api.get<HatchBoardRow[]>('/api/hatch/leaderboard');
      if (res.error) throw new Error(res.error);
      return (Array.isArray(res.data) ? res.data : []).map((row, i) => ({
        user_id: String(row.user_id),
        name: row.name?.trim() || 'Unknown',
        rank: row.rank || i + 1,
        xp: Number(row.hatch_xp ?? 0),
        change: Number(row.change ?? 0),
        modules: Number(row.modules_completed ?? 0),
      }));
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const sorted = board.slice().sort((a, b) => a.rank - b.rank);
  const meIdx = sorted.findIndex((r) => r.user_id === user?.id);
  const me = meIdx >= 0 ? sorted[meIdx] : null;
  const ahead = meIdx > 0 ? sorted[meIdx - 1] : null;
  const behind = meIdx >= 0 && meIdx < sorted.length - 1 ? sorted[meIdx + 1] : null;
  const top = sorted.slice(0, VISIBLE_ROWS);
  const mePinned = Boolean(me && me.rank > VISIBLE_ROWS);
  const leaderXp = sorted[0]?.xp ?? 0;

  return (
    <section className={REP_CARD_SURFACE} aria-label="Leaderboard">
      <RepCardHeader
        variant="info"
        title="Leaderboard"
        info={repOverviewCopy.leaderboard}
        meta={sorted.length ? `${sorted.length} reps ranked by XP` : undefined}
        action={
          me ? (
            <span className="rounded-full bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] px-2.5 py-1 text-sn-xs font-bold tabular-nums text-[color:var(--blue)]">
              You rank {me.rank}
            </span>
          ) : null
        }
      />

      {isPending ? (
        <div className="space-y-2 px-5 pb-5 sm:px-6" aria-busy="true">
          {Array.from({ length: VISIBLE_ROWS }).map((_, i) => (
            <div key={i} className="h-12 sn-sk rounded-xl" />
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">No rankings yet</p>
          <p className="mt-1 max-w-xs text-sn-sm text-[color:var(--t2)]">Complete modules and roleplays to earn XP and get on the board.</p>
        </div>
      ) : (
        <ol className="flex-1 space-y-1 px-3 pb-3 sm:px-4">
          {top.map((row) => (
            <BoardRowItem key={row.user_id} row={row} isMe={row.user_id === user?.id} leaderXp={leaderXp} />
          ))}
          {mePinned && me ? (
            <>
              <li className="px-3 py-1 text-center" aria-hidden>
                <span className="text-[10px] text-[color:var(--t3)]">
                  {me.rank - VISIBLE_ROWS - 1 > 0 ? `${me.rank - VISIBLE_ROWS - 1} more` : ''}
                </span>
              </li>
              <BoardRowItem row={me} isMe leaderXp={leaderXp} />
            </>
          ) : null}
        </ol>
      )}

      <RepCardFooter>
        <span className="min-w-0 truncate text-sn-xs text-[color:var(--t2)]">
          {me && ahead ? (
            <>
              <span className="font-semibold tabular-nums text-[color:var(--t1)]">{(ahead.xp - me.xp + 1).toLocaleString()} XP</span> to pass{' '}
              {ahead.name.split(' ')[0]}
            </>
          ) : me && behind ? (
            <>
              Leading by <span className="font-semibold tabular-nums text-[color:var(--t1)]">{(me.xp - behind.xp).toLocaleString()} XP</span>
            </>
          ) : (
            'Earn XP from modules and roleplays'
          )}
        </span>
        <RepCardLink href="/hatch/learn/leaderboard">View leaderboard</RepCardLink>
      </RepCardFooter>
    </section>
  );
}
