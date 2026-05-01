'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Award, ChevronDown, Flame, Search, Sparkles, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export type LeaderboardRange = 'week' | 'month' | 'all';

export interface LeaderboardPerson {
  id: string;
  rank: number;
  name: string;
  initials: string;
  role: string;
  score: number;
  xp: number;
  completionPct: number;
  streak: number;
  delta: number;
  focus: string;
  win: string;
}

const SAMPLE_LEADERBOARD: LeaderboardPerson[] = [
  {
    id: 'maya',
    rank: 1,
    name: 'Maya Chen',
    initials: 'MC',
    role: 'AE, Enterprise',
    score: 96,
    xp: 8420,
    completionPct: 94,
    streak: 12,
    delta: 3,
    focus: 'Objection handling',
    win: 'Closed the pricing drill with a concise ROI anchor.',
  },
  {
    id: 'jordan',
    rank: 2,
    name: 'Jordan Lee',
    initials: 'JL',
    role: 'SDR, Mid-market',
    score: 91,
    xp: 7810,
    completionPct: 88,
    streak: 9,
    delta: 1,
    focus: 'Discovery depth',
    win: 'Improved discovery coverage by asking two more business-impact questions.',
  },
  {
    id: 'nina',
    rank: 3,
    name: 'Nina Patel',
    initials: 'NP',
    role: 'AE, Growth',
    score: 87,
    xp: 7340,
    completionPct: 83,
    streak: 7,
    delta: -1,
    focus: 'Demo control',
    win: 'Kept the buyer aligned through the value recap and next-step close.',
  },
  {
    id: 'sam',
    rank: 4,
    name: 'Sam Rivera',
    initials: 'SR',
    role: 'SDR, Commercial',
    score: 84,
    xp: 6895,
    completionPct: 79,
    streak: 5,
    delta: 2,
    focus: 'Call openings',
    win: 'Reached a cleaner opener with less filler and faster context setting.',
  },
];

const RANGE_LABELS: Record<LeaderboardRange, string> = {
  week: 'This week',
  month: '30 days',
  all: 'All time',
};

function rankTone(rank: number): { ring: string; fill: string; text: string; label: string } {
  if (rank === 1) {
    return {
      ring: 'ring-amber-300/45',
      fill: 'from-amber-300/28 via-amber-300/12 to-transparent',
      text: 'text-amber-300',
      label: 'Top performer',
    };
  }
  if (rank === 2) {
    return {
      ring: 'ring-sky-300/35',
      fill: 'from-sky-300/20 via-sky-300/10 to-transparent',
      text: 'text-sky-300',
      label: 'Strong momentum',
    };
  }
  return {
    ring: 'ring-emerald-300/35',
    fill: 'from-emerald-300/20 via-emerald-300/10 to-transparent',
    text: 'text-emerald-300',
    label: 'Consistent finisher',
  };
}

function formatXp(value: number) {
  return new Intl.NumberFormat('en-US').format(value);
}

function PodiumCard({ person, index, onOpen }: { person: LeaderboardPerson; index: number; onOpen: () => void }) {
  const tone = rankTone(person.rank);
  const heightClass = index === 0 ? 'min-h-[224px] sm:min-h-[252px]' : 'min-h-[196px] sm:min-h-[220px]';

  return (
    <motion.button
      type="button"
      onClick={onOpen}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.04 }}
      className={cn(
        'group flex w-full flex-col justify-between overflow-hidden rounded-lg border border-[color:var(--line)] bg-[color:var(--s2)] p-4 text-left shadow-sm outline-none transition duration-200 hover:-translate-y-0.5 hover:border-[color:var(--bb)] hover:bg-[color:var(--s3)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
        heightClass,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div
          className={cn(
            'flex size-11 items-center justify-center rounded-full bg-gradient-to-br text-sm font-bold text-[color:var(--t1)] ring-1',
            tone.fill,
            tone.ring,
          )}
        >
          {person.initials}
        </div>
        <div className={cn('flex items-center gap-1.5 text-xs font-semibold', tone.text)}>
          {person.rank === 1 ? <Trophy className="size-3.5" aria-hidden /> : <Award className="size-3.5" aria-hidden />}
          #{person.rank}
        </div>
      </div>

      <div className="mt-5 min-w-0">
        <p className="truncate text-lg font-semibold tracking-[-0.02em] text-[color:var(--t1)]">{person.name}</p>
        <p className="mt-1 truncate text-xs text-[color:var(--t3)]">{person.role}</p>
        <Badge className="mt-3 border-[color:var(--line2)] bg-[color:var(--s3)] text-[10px] font-semibold text-[color:var(--t2)]">
          {tone.label}
        </Badge>
      </div>

      <div className="mt-5 space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Score</p>
            <p className="mt-0.5 text-3xl font-semibold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]">
              {person.score}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">XP</p>
            <p className="mt-1 text-sm font-semibold tabular-nums text-[color:var(--t1)]">{formatXp(person.xp)}</p>
          </div>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s4)]">
          <motion.div
            className="h-full rounded-full bg-[color:var(--blue)]"
            initial={{ width: 0 }}
            animate={{ width: `${person.score}%` }}
            transition={{ duration: 0.45, delay: 0.1 + index * 0.04 }}
          />
        </div>
      </div>
    </motion.button>
  );
}

function LeaderboardRow({
  person,
  expanded,
  onToggle,
}: {
  person: LeaderboardPerson;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="border-t border-[color:var(--line)]">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-[color:var(--s3)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--blue)] sm:px-5"
      >
        <span className="w-8 shrink-0 text-sm font-semibold tabular-nums text-[color:var(--t2)]">#{person.rank}</span>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--s4)] text-xs font-bold text-[color:var(--t1)]">
          {person.initials}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-[color:var(--t1)]">{person.name}</span>
          <span className="mt-0.5 block truncate text-xs text-[color:var(--t3)]">{person.focus}</span>
        </span>
        <span className="hidden w-24 shrink-0 text-right text-xs font-medium tabular-nums text-[color:var(--t2)] sm:block">
          {person.completionPct}% done
        </span>
        <span className="w-16 shrink-0 text-right text-sm font-semibold tabular-nums text-[color:var(--t1)]">
          {person.score}
        </span>
        <ChevronDown
          className={cn('size-4 shrink-0 text-[color:var(--t3)] transition-transform', expanded && 'rotate-180')}
          aria-hidden
        />
      </button>

      <AnimatePresence initial={false}>
        {expanded ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden bg-[color:var(--s3)]"
          >
            <div className="grid gap-3 px-4 pb-4 pt-1 text-xs text-[color:var(--t2)] sm:grid-cols-[1fr_auto] sm:px-5">
              <p className="leading-relaxed">{person.win}</p>
              <div className="flex flex-wrap gap-2 sm:justify-end">
                <Badge variant="outline" className="border-[color:var(--line2)] text-[color:var(--t2)]">
                  {person.streak} day streak
                </Badge>
                <Badge variant="outline" className="border-[color:var(--line2)] text-[color:var(--t2)]">
                  {person.delta >= 0 ? '+' : ''}
                  {person.delta} rank
                </Badge>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export type InteractiveLogsTableProps = {
  /**
   * `embedded` sits inside workspace / command center.
   * `page` is the standalone lab preview.
   */
  variant?: 'page' | 'embedded';
  className?: string;
  entries?: LeaderboardPerson[];
};

export function InteractiveLogsTable({
  variant = 'page',
  className,
  entries = SAMPLE_LEADERBOARD,
}: InteractiveLogsTableProps) {
  const embedded = variant === 'embedded';
  const [range, setRange] = useState<LeaderboardRange>('week');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(entries[0]?.id ?? null);

  const sortedEntries = useMemo(() => [...entries].sort((a, b) => a.rank - b.rank), [entries]);
  const filteredEntries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return sortedEntries;
    return sortedEntries.filter((entry) =>
      [entry.name, entry.role, entry.focus].some((value) => value.toLowerCase().includes(query)),
    );
  }, [searchQuery, sortedEntries]);

  const topThree = filteredEntries.slice(0, 3);
  const nextUp = filteredEntries.slice(3, 4);
  const leader = sortedEntries[0];
  const selectedPerson = filteredEntries.find((entry) => entry.id === expandedId) ?? filteredEntries[0];
  const averageScore = sortedEntries.length
    ? Math.round(sortedEntries.reduce((total, entry) => total + entry.score, 0) / sortedEntries.length)
    : 0;

  const headerShell = embedded
    ? 'border-b border-[color:var(--line)] bg-[color:var(--s2)] px-5 py-4 sm:px-6 sm:py-5'
    : 'border-b border-border bg-card p-6';

  const body = (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className={headerShell}>
        <div className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              {embedded ? (
                <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[color:var(--t3)]">
                  Cohort rankings
                </p>
              ) : null}
              <h1
                className={cn(
                  'font-semibold tracking-tight text-foreground',
                  embedded ? 'mt-1 text-[18px] text-[color:var(--t1)]' : 'text-2xl',
                )}
              >
                Leaderboard
              </h1>
              <p
                className={cn(
                  'text-sm',
                  embedded ? 'mt-1 text-[11px] text-[color:var(--t3)]' : 'text-muted-foreground',
                )}
              >
                Top {Math.min(4, sortedEntries.length)} reps by score, XP, completion, and current streak.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:w-[280px]">
              <div className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s3)] px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Leader</p>
                <p className="mt-1 truncate text-xs font-semibold text-[color:var(--t1)]">{leader?.name ?? 'None'}</p>
              </div>
              <div className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s3)] px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Avg</p>
                <p className="mt-1 text-xs font-semibold tabular-nums text-[color:var(--t1)]">{averageScore || 0}</p>
              </div>
              <div className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s3)] px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Live</p>
                <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-[color:var(--g)]">
                  <Sparkles className="size-3" aria-hidden />
                  Synced
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className={cn(
                  'pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2',
                  embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground',
                )}
                aria-hidden
              />
              <Input
                placeholder="Search by rep, role, or focus..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className={cn(
                  'h-10 pl-9 text-sm',
                  embedded &&
                    'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)] placeholder:text-[color:var(--t3)]',
                )}
              />
            </div>
            <div className="grid grid-cols-3 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] p-1 sm:w-[270px]">
              {(Object.keys(RANGE_LABELS) as LeaderboardRange[]).map((option) => (
                <Button
                  key={option}
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setRange(option)}
                  className={cn(
                    'h-8 rounded-md px-2 text-xs text-[color:var(--t3)] hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]',
                    range === option && 'bg-[color:var(--s4)] text-[color:var(--t1)] shadow-sm',
                  )}
                >
                  {RANGE_LABELS[option]}
                </Button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto bg-[color:var(--s1)]">
        {filteredEntries.length > 0 ? (
          <div className="space-y-5 p-4 sm:p-5">
            <div className="grid gap-3 lg:grid-cols-3">
              {topThree.map((person, index) => (
                <PodiumCard
                  key={person.id}
                  person={person}
                  index={index}
                  onOpen={() => setExpandedId((current) => (current === person.id ? null : person.id))}
                />
              ))}
            </div>

            {selectedPerson ? (
              <motion.section
                key={selectedPerson.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="grid gap-3 rounded-lg border border-[color:var(--line)] bg-[color:var(--s2)] p-4 sm:grid-cols-[1fr_auto] sm:items-center sm:p-5"
                aria-live="polite"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[color:var(--t3)]">
                    Selected rep
                  </p>
                  <h2 className="mt-1 truncate text-base font-semibold text-[color:var(--t1)]">
                    {selectedPerson.name} is working on {selectedPerson.focus.toLowerCase()}
                  </h2>
                  <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[color:var(--t2)]">{selectedPerson.win}</p>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:w-[260px]">
                  <div className="rounded-md bg-[color:var(--s3)] px-3 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">Streak</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-[color:var(--t1)]">
                      {selectedPerson.streak}d
                    </p>
                  </div>
                  <div className="rounded-md bg-[color:var(--s3)] px-3 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">Move</p>
                    <p
                      className={cn(
                        'mt-1 text-sm font-semibold tabular-nums',
                        selectedPerson.delta >= 0 ? 'text-[color:var(--g)]' : 'text-[color:var(--r)]',
                      )}
                    >
                      {selectedPerson.delta >= 0 ? '+' : ''}
                      {selectedPerson.delta}
                    </p>
                  </div>
                  <div className="rounded-md bg-[color:var(--s3)] px-3 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">Done</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-[color:var(--t1)]">
                      {selectedPerson.completionPct}%
                    </p>
                  </div>
                </div>
              </motion.section>
            ) : null}

            <section className="overflow-hidden rounded-lg border border-[color:var(--line)] bg-[color:var(--s2)]">
              <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[color:var(--t3)]">Next up</p>
                  <h2 className="mt-0.5 text-sm font-semibold text-[color:var(--t1)]">Close race below the podium</h2>
                </div>
                <Badge className="border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)]">
                  <Flame className="mr-1 size-3" aria-hidden />
                  {range === 'week' ? 'Weekly' : RANGE_LABELS[range]}
                </Badge>
              </div>
              {nextUp.map((person) => (
                <LeaderboardRow
                  key={person.id}
                  person={person}
                  expanded={expandedId === person.id}
                  onToggle={() => setExpandedId((current) => (current === person.id ? null : person.id))}
                />
              ))}
            </section>
          </div>
        ) : (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-12 text-center">
            <p className={embedded ? 'text-[color:var(--t3)]' : 'text-muted-foreground'}>
              No leaderboard matches that search.
            </p>
          </motion.div>
        )}
      </div>
    </div>
  );

  if (embedded) {
    return (
      <div
        role="region"
        aria-label="Cohort leaderboard"
        className={cn('flex min-h-0 w-full min-w-0 flex-col overflow-hidden antialiased', className)}
      >
        {body}
      </div>
    );
  }

  return (
    <main className={cn('flex h-full min-h-0 w-full flex-col bg-background', className)}>
      {body}
    </main>
  );
}
