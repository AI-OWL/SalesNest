'use client';

import Link from 'next/link';
import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  Gauge,
  MessageSquareQuote,
  Mic,
  Star,
  Target,
} from 'lucide-react';
import { fetchTrainingSessionsList } from '@/features/training/fetchTrainingSessionsList';
import { REP_HOME_SESSIONS_QUERY_KEY, sessionDateMs, sessionScore } from '@/features/home/RepHomePracticeScoreCard';
import { REP_CARD_SURFACE, RepCardFooter, RepCardHeader, RepCardLink } from '@/features/home/RepOverviewCardShell';
import { cn } from '@/lib/utils';

const LIST_ITEMS = 3;
const WEEK_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

type Row = Record<string, unknown>;

function useSessions() {
  return useQuery({
    queryKey: REP_HOME_SESSIONS_QUERY_KEY,
    queryFn: ({ signal }) => fetchTrainingSessionsList(signal),
    staleTime: 60_000,
  });
}

function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim()) : [];
}

function sessionTitle(row: Row): string {
  for (const key of ['module_name', 'scenario_title', 'title', 'lead_display_name', 'persona_name']) {
    const v = row[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return 'Practice session';
}

function scoreTone(score: number): string {
  if (score >= 80) return 'bg-emerald-500/12 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300';
  if (score >= 60) return 'bg-amber-500/12 text-amber-700 ring-amber-500/25 dark:text-amber-300';
  return 'bg-rose-500/12 text-rose-700 ring-rose-500/25 dark:text-rose-300';
}

function feedbackHref(row: Row): string {
  const id = String(row.id ?? '');
  return id ? `/hatch/learn/history/${encodeURIComponent(id)}` : '/hatch/learn/history';
}

/** Strengths and fixes from the most recent scored roleplay. */
export function RepLastCallCoachingCard() {
  const { data: sessions = [], isLoading } = useSessions();

  const last = useMemo(
    () =>
      sessions
        .filter((r) => sessionScore(r) != null)
        .sort((a, b) => (sessionDateMs(b) ?? 0) - (sessionDateMs(a) ?? 0))[0] ?? null,
    [sessions],
  );

  const score = last ? sessionScore(last) : null;
  const strengths = last ? strList(last.strengths).slice(0, LIST_ITEMS) : [];
  const improvements = last ? strList(last.improvements).slice(0, LIST_ITEMS) : [];
  const headline = last
    ? [last.ai_headline, last.feedback].find((v): v is string => typeof v === 'string' && v.trim().length > 0)?.trim() ?? ''
    : '';
  const dateMs = last ? sessionDateMs(last) : null;

  return (
    <section className={REP_CARD_SURFACE} aria-label="Last call coaching">
      <RepCardHeader
        title="Last call coaching"
        description={
          last
            ? `${sessionTitle(last)}${dateMs ? ` · ${new Date(dateMs).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}`
            : 'Feedback from your latest roleplay'
        }
        icon={MessageSquareQuote}
        tone="blue"
        action={
          score != null ? (
            <span className={cn('flex size-11 items-center justify-center rounded-xl text-[15px] font-bold tabular-nums ring-1 ring-inset', scoreTone(score))}>
              {score}
            </span>
          ) : null
        }
      />

      {isLoading ? (
        <div className="space-y-3 px-5 pb-5 sm:px-6" aria-busy="true">
          <div className="h-12 sn-sk rounded-xl" />
          <div className="grid grid-cols-2 gap-3">
            <div className="h-28 sn-sk rounded-xl" />
            <div className="h-28 sn-sk rounded-xl" />
          </div>
        </div>
      ) : !last ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">No scored roleplay yet</p>
          <p className="mt-1 max-w-xs text-sn-sm text-[color:var(--t2)]">Finish a roleplay and your coaching notes show up here.</p>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-4 px-5 pb-5 sm:px-6">
          {headline ? (
            <p className="border-l-2 border-[color:var(--blue)] pl-3 text-sn-sm leading-relaxed text-[color:var(--t1)]">{headline}</p>
          ) : null}

          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-emerald-500/[0.06] p-3.5 ring-1 ring-inset ring-emerald-500/20">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="size-3.5" aria-hidden />
                What went well
              </p>
              {strengths.length ? (
                <ul className="mt-2 space-y-1.5">
                  {strengths.map((s) => (
                    <li key={s} className="flex gap-2 text-sn-xs leading-relaxed text-[color:var(--t1)]">
                      <span className="mt-[7px] size-1 shrink-0 rounded-full bg-emerald-500" aria-hidden />
                      <span className="line-clamp-2">{s}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sn-xs text-[color:var(--t2)]">No strengths noted for this call.</p>
              )}
            </div>
            <div className="rounded-xl bg-amber-500/[0.07] p-3.5 ring-1 ring-inset ring-amber-500/25">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-amber-700 dark:text-amber-300">
                <Target className="size-3.5" aria-hidden />
                Work on next
              </p>
              {improvements.length ? (
                <ul className="mt-2 space-y-1.5">
                  {improvements.map((s) => (
                    <li key={s} className="flex gap-2 text-sn-xs leading-relaxed text-[color:var(--t1)]">
                      <span className="mt-[7px] size-1 shrink-0 rounded-full bg-amber-500" aria-hidden />
                      <span className="line-clamp-2">{s}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sn-xs text-[color:var(--t2)]">Nothing flagged. Keep it up.</p>
              )}
            </div>
          </div>
        </div>
      )}

      <RepCardFooter>
        {last ? <RepCardLink href={feedbackHref(last)}>Full feedback</RepCardLink> : <span />}
        <Link
          href="/training"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3 py-1.5 text-sn-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
        >
          <Mic className="size-3.5" aria-hidden />
          Practice again
        </Link>
      </RepCardFooter>
    </section>
  );
}

const DAY_MS = 86_400_000;

function startOfWeekMs(now: Date): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

function DeltaPill({ value, unit = '' }: { value: number | null; unit?: string }) {
  if (value == null) return null;
  if (value === 0) {
    return (
      <span className="inline-flex items-center rounded-full bg-[color:color-mix(in_oklab,var(--t3)_12%,transparent)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--t2)]">
        Same
      </span>
    );
  }
  const up = value > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums',
        up ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
      )}
    >
      <Icon className="size-3" aria-hidden />
      {up ? '+' : ''}
      {value}
      {unit}
    </span>
  );
}

function StatTile({ icon: Icon, label, value, suffix, delta }: { icon: typeof Clock; label: string; value: string; suffix?: string; delta: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-sn-xs font-medium text-[color:var(--t2)]">
          <Icon className="size-3.5 text-[color:var(--blue)]" aria-hidden />
          {label}
        </span>
        {delta}
      </div>
      <p className="text-2xl font-bold leading-none tracking-tight tabular-nums text-[color:var(--t1)]">
        {value}
        {suffix ? <span className="ml-0.5 text-sn-sm font-semibold text-[color:var(--t3)]">{suffix}</span> : null}
      </p>
    </div>
  );
}

/** This week against last week: volume per day, minutes, score, and the best call. */
export function RepThisWeekCard() {
  const { data: sessions = [], isLoading } = useSessions();

  const stats = useMemo(() => {
    const thisStart = startOfWeekMs(new Date());
    const lastStart = thisStart - 7 * DAY_MS;
    const thisWeek: Row[] = [];
    const lastWeek: Row[] = [];
    const perDay = WEEK_LABELS.map(() => 0);
    for (const row of sessions) {
      const ms = sessionDateMs(row);
      if (ms == null) continue;
      if (ms >= thisStart) {
        thisWeek.push(row);
        const idx = Math.floor((ms - thisStart) / DAY_MS);
        if (idx >= 0 && idx < 7) perDay[idx] += 1;
      } else if (ms >= lastStart) {
        lastWeek.push(row);
      }
    }
    const minutes = (rows: Row[]) =>
      Math.round(rows.reduce((s, r) => s + (typeof r.duration_seconds === 'number' ? r.duration_seconds : 0), 0) / 60);
    const avg = (rows: Row[]) => {
      const xs = rows.map(sessionScore).filter((n): n is number => n != null);
      return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
    };
    const best =
      thisWeek
        .filter((r) => sessionScore(r) != null)
        .sort((a, b) => (sessionScore(b) ?? 0) - (sessionScore(a) ?? 0))[0] ?? null;
    const thisAvg = avg(thisWeek);
    const lastAvg = avg(lastWeek);

    const dayKey = (ms: number) => {
      const d = new Date(ms);
      return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    };
    const practicedDays = new Set<string>();
    for (const row of sessions) {
      const ms = sessionDateMs(row);
      if (ms != null) practicedDays.add(dayKey(ms));
    }
    const cursor = new Date();
    cursor.setHours(12, 0, 0, 0);
    if (!practicedDays.has(dayKey(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1);
    let streak = 0;
    while (practicedDays.has(dayKey(cursor.getTime()))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    return {
      streak,
      count: thisWeek.length,
      countDelta: thisWeek.length - lastWeek.length,
      mins: minutes(thisWeek),
      minsDelta: minutes(thisWeek) - minutes(lastWeek),
      avg: thisAvg,
      avgDelta: thisAvg != null && lastAvg != null ? thisAvg - lastAvg : null,
      perDay,
      best,
      todayIdx: (new Date().getDay() + 6) % 7,
    };
  }, [sessions]);

  const bestScore = stats.best ? sessionScore(stats.best) : null;

  return (
    <section className={REP_CARD_SURFACE} aria-label="This week">
      <RepCardHeader title="This week" description="Your practice compared with last week" icon={CalendarRange} tone="blue" />

      {isLoading ? (
        <div className="space-y-3 px-5 pb-5 sm:px-6" aria-busy="true">
          <div className="h-32 sn-sk rounded-xl" />
          <div className="grid grid-cols-2 gap-3">
            <div className="h-16 sn-sk rounded-xl" />
            <div className="h-16 sn-sk rounded-xl" />
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-3 px-5 pb-5 sm:px-6">
          <div className="rounded-xl border border-[color:var(--line2)] p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-full bg-orange-500/12 text-orange-500">
                  <Flame className="size-5" aria-hidden />
                </span>
                <div>
                  <p className="text-xl font-bold leading-none tabular-nums text-[color:var(--t1)]">
                    {stats.streak} <span className="text-sn-sm font-medium text-[color:var(--t2)]">day streak</span>
                  </p>
                  <p className="mt-1 text-sn-xs text-[color:var(--t2)]">
                    {stats.count} {stats.count === 1 ? 'session' : 'sessions'} this week
                  </p>
                </div>
              </div>
              <DeltaPill value={stats.countDelta} />
            </div>

            <ol className="mt-4 grid grid-cols-7 gap-1" aria-label="Days practiced this week">
              {stats.perDay.map((n, i) => {
                const done = n > 0;
                const isToday = i === stats.todayIdx;
                const future = i > stats.todayIdx;
                return (
                  <li key={i} className="flex flex-col items-center gap-1.5" title={`${n} ${n === 1 ? 'session' : 'sessions'}`}>
                    <span
                      className={cn(
                        'flex size-8 items-center justify-center rounded-full transition-colors',
                        done && 'bg-orange-500 text-white shadow-sm',
                        !done && isToday && 'border-2 border-dashed border-orange-500',
                        !done && !isToday && !future && 'bg-[color:color-mix(in_oklab,var(--t3)_14%,transparent)]',
                        !done && future && 'border border-[color:var(--line2)]',
                      )}
                    >
                      {done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : null}
                    </span>
                    <span
                      className={cn(
                        'text-[10px] font-semibold',
                        isToday ? 'text-orange-600 dark:text-orange-400' : 'text-[color:var(--t3)]',
                      )}
                    >
                      {WEEK_LABELS[i]}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <StatTile icon={Clock} label="Minutes" value={String(stats.mins)} suffix="m" delta={<DeltaPill value={stats.minsDelta} />} />
            <StatTile
              icon={Gauge}
              label="Avg score"
              value={stats.avg != null ? String(stats.avg) : '—'}
              delta={<DeltaPill value={stats.avgDelta} />}
            />
          </div>

          {stats.best && bestScore != null ? (
            <Link
              href={feedbackHref(stats.best)}
              className="group mt-auto flex items-center gap-3 rounded-xl border border-[color:var(--line2)] px-3 py-2.5 transition-colors hover:border-[color:color-mix(in_oklab,var(--blue)_35%,transparent)] hover:bg-[color:color-mix(in_oklab,var(--blue)_5%,transparent)]"
            >
              <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg text-sn-sm font-bold tabular-nums ring-1 ring-inset', scoreTone(bestScore))}>
                {bestScore}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                  <Star className="size-3 text-[color:var(--blue)]" aria-hidden />
                  Best call this week
                </span>
                <span className="block truncate text-sn-sm font-medium text-[color:var(--t1)]">{sessionTitle(stats.best)}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-[color:var(--t3)] transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          ) : (
            <Link
              href="/training"
              className="mt-auto flex items-center gap-3 rounded-xl border border-dashed border-[color:var(--line2)] px-3 py-2.5 transition-colors hover:border-[color:color-mix(in_oklab,var(--blue)_35%,transparent)]"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)] text-[color:var(--blue)]">
                <Mic className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sn-sm font-medium text-[color:var(--t1)]">No scored calls yet this week</span>
                <span className="block text-sn-xs text-[color:var(--t2)]">One roleplay gets you on the board</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
            </Link>
          )}
        </div>
      )}

      <RepCardFooter>
        <span className="text-sn-xs text-[color:var(--t2)]">Compared with last week</span>
        <RepCardLink href="/hatch/learn/analytics">Analytics</RepCardLink>
      </RepCardFooter>
    </section>
  );
}
