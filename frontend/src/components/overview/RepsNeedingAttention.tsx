'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, UserPlus } from 'lucide-react';
import {
  OVERVIEW_PILL,
  plural,
  READY_LABEL,
  repHref,
  type CoachingRep,
  type useOverviewKpis,
} from '@/components/workspace/AdminOverviewKpis';
import { REP_CARD_SURFACE } from '@/features/home/RepOverviewCardShell';
import { cn } from '@/lib/utils';
import { AMBER_TEXT as AMBER, CARD_HEAD, CardTitle, DIVIDER, EDGE, Pager, PRIMARY_BTN, QUIET_BTN, TEXT_LINK } from './huddleUi';

const TITLE = 'Reps Needing Attention';
const LOW_SCORE = 65; // matches LOW_SCORE in the API
const PAGE_SIZE = 5;
const COLS = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5 px-4 sm:px-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)_minmax(12.5rem,1fr)_minmax(10rem,0.9fr)_5.5rem]';
const CELL = 'col-span-2 xl:order-none xl:col-span-1';

export type RepSales = { userId: string; sales: number; target: number; exists: boolean };

const money = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

const isLow = (score: number | null | undefined) => score != null && score < LOW_SCORE;

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts.length === 1 ? parts[0]!.slice(0, 2) : `${parts[0]![0]}${parts[1]![0]}`).toUpperCase();
}

/** Most actionable reasons first. */
export function reasons(r: CoachingRep, goal: number): string[] {
  const out: string[] = [];
  if (r.flagged_calls) out.push(plural(r.flagged_calls, 'flagged call'));
  if (r.missed_objections) {
    const kind = r.missed_objection_type ? `${r.missed_objection_type.toLowerCase()} ` : '';
    out.push(`Missed ${r.missed_objections} ${kind}objections`);
  } else if (isLow(r.call_score)) out.push('Low real call score');
  else if (isLow(r.practice_score)) out.push('Low practice score');
  if (r.overdue) out.push(`${plural(r.overdue, 'assignment')} overdue`);
  if (r.uncertified_walkarounds) out.push(`${plural(r.uncertified_walkarounds, 'walkaround')} open`);
  if (r.missed_goal) {
    out.push(r.practice_sessions ? `${r.practice_sessions} of ${goal} practice sessions` : 'No practice sessions');
  }
  return out;
}

function subtitle(r: CoachingRep) {
  const status = r.status ? READY_LABEL[r.status] : '';
  if (!r.group) return status;
  return r.group === 'New hire' || !status ? r.group : `${r.group} · ${status}`;
}

function Score({ value, count, label, noun }: { value?: number | null; count?: number; label: string; noun: string }) {
  if (value == null) return <span className="text-sn-xs text-[color:var(--t3)]">No {label} score</span>;
  return (
    <span className="inline-flex items-baseline gap-1.5" title={`Average of ${plural(count ?? 0, `scored ${noun}`)}`}>
      <span className={cn('text-[14px] font-medium tabular-nums', isLow(value) ? AMBER : 'text-[color:var(--t1)]')}>
        {value}
      </span>
      <span className="text-sn-xs text-[color:var(--t3)]">{label}</span>
    </span>
  );
}

function Sales({ row, state, month }: { row?: RepSales; state: 'loading' | 'error' | 'ready'; month: string }) {
  if (state === 'loading') return <div className="sn-sk h-3.5 w-28 rounded" aria-label="Loading sales" />;
  const note = (text: string) => (
    <span className="text-[13px] text-[color:var(--t3)]">
      <span className="xl:hidden">Sales: </span>
      {text}
    </span>
  );
  if (state === 'error') return note('Unavailable');
  if (!row || (!row.exists && row.target <= 0 && row.sales <= 0)) return note('No target set');
  const pct = row.target > 0 ? Math.round((row.sales / row.target) * 100) : null;
  return (
    <div
      className="max-w-[13rem]"
      title={`${month} sales${row.exists ? '' : '. Nothing reported yet, so the default target is shown.'}`}
    >
      <p className="text-[13px] tabular-nums text-[color:var(--t3)]">
        <span className="xl:hidden">Sales </span>
        <span className="text-[14px] font-medium text-[color:var(--t1)]">{money(row.sales)}</span> / {money(row.target)}
      </p>
      {pct != null ? (
        <div className="mt-1 flex items-center gap-2">
          <div aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-[color:var(--s4)]">
            <div className="h-full rounded-full bg-[color:var(--blue)]" style={{ width: `${Math.min(100, pct)}%` }} />
          </div>
          <span className="w-10 shrink-0 text-right text-[12px] tabular-nums text-[color:var(--t2)]">{pct}%</span>
        </div>
      ) : null}
    </div>
  );
}

export function RepsNeedingAttention({
  query,
  phrase,
  sales,
  salesState,
  month,
}: {
  query: ReturnType<typeof useOverviewKpis>;
  phrase: string;
  sales?: RepSales[];
  salesState: 'loading' | 'error' | 'ready';
  month: string;
}) {
  const salesByRep = new Map((sales ?? []).map((r) => [r.userId.toLowerCase(), r]));
  const data = query.data;
  const reps: CoachingRep[] = data?.coaching ?? data?.attention ?? [];
  const [paging, setPaging] = useState({ reps, page: 1 });
  const page = paging.reps === reps ? paging.page : 1;
  const shown = reps.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const hasReps = (data?.floor_ready.total ?? 0) > 0;
  const EmptyIcon = hasReps ? Check : UserPlus;

  return (
    <section aria-label={TITLE} className={REP_CARD_SURFACE}>
      <div className={CARD_HEAD}>
        <CardTitle
          title={TITLE}
          info={`Reps who need coaching ${phrase}: unreviewed flagged calls, an average score below ${LOW_SCORE}, overdue work, open walkarounds, or missed practice. A red avatar marks the most urgent. Sales vs target shows rep reported revenue for ${month}.`}
        />
        <Link href="/team" className={TEXT_LINK}>
          Open Your Team
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>

      <div
        aria-busy={query.isPlaceholderData}
        className={cn('border-t transition-opacity', EDGE, query.isPlaceholderData && 'opacity-60')}
      >
        {!data ? (
          query.isError ? (
            <div className="flex flex-col items-center gap-3 py-8">
              <p className="text-sn-sm text-[color:var(--t2)]">Couldn&apos;t load reps.</p>
              <button type="button" className={QUIET_BTN} onClick={() => void query.refetch()}>
                Retry
              </button>
            </div>
          ) : (
            <div aria-busy="true" aria-label="Loading reps">
              {[0, 1].map((i) => (
                <div key={i} className={cn(COLS, 'py-4')}>
                  <div className="flex items-center gap-3">
                    <div className="sn-sk size-10 rounded-full" />
                    <div className="sn-sk h-3.5 w-28 rounded" />
                  </div>
                  <div className="sn-sk hidden h-5 w-48 rounded-full xl:block" />
                  <div className="sn-sk hidden h-3.5 w-32 rounded xl:block" />
                  <div className="sn-sk hidden h-3.5 w-28 rounded xl:block" />
                  <div className="sn-sk h-8 w-20 justify-self-end rounded-lg" />
                </div>
              ))}
            </div>
          )
        ) : !reps.length ? (
          <div className="flex flex-col items-center gap-1 px-5 py-8 text-center">
            <span className="mb-2 flex size-10 items-center justify-center rounded-full bg-[color:var(--bt)] text-[color:var(--blue)]">
              <EmptyIcon className="size-5" aria-hidden />
            </span>
            <p className="text-sn-base font-medium text-[color:var(--t1)]">
              {hasReps ? `No reps need attention ${phrase}` : 'No reps here yet'}
            </p>
            <p className="text-sn-sm text-[color:var(--t2)]">
              {hasReps
                ? 'Anyone who falls behind or has a flagged call will show up here.'
                : 'Once reps join and start practicing, coaching needs show up here.'}
            </p>
          </div>
        ) : (
          <>
            <div
              aria-hidden
              className={cn(COLS, 'hidden border-b bg-[color:var(--s3)] py-2.5 text-[12px] font-medium text-[color:var(--t3)] dark:bg-[color:var(--s4)] xl:grid', EDGE)}
            >
              <span>Rep</span>
              <span>Why</span>
              <span>Practice vs real call</span>
              <span>Sales vs target</span>
              <span className="text-right">Action</span>
            </div>
            <ul className={DIVIDER}>
              {shown.map((r) => {
                const why = reasons(r, data.weekly_practice_goal);
                const sub = subtitle(r);
                return (
                  <li key={r.user_id} className={cn(COLS, 'py-3.5')}>
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden
                        className={cn(
                          'flex size-9 shrink-0 items-center justify-center rounded-full text-[12px] font-medium ring-1 ring-inset',
                          r.urgent ? cn(OVERVIEW_PILL.red, 'ring-[color:color-mix(in_oklab,var(--r)_35%,transparent)]') : cn(OVERVIEW_PILL.amber, 'ring-[color:var(--ab)]'),
                        )}
                      >
                        {initials(r.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium text-[color:var(--t1)]">
                          {r.name}
                          {r.urgent ? <span className="sr-only">, high priority</span> : null}
                        </p>
                        {sub ? <p className="truncate text-sn-xs text-[color:var(--t3)]">{sub}</p> : null}
                      </div>
                    </div>
                    <div className={cn(CELL, 'order-3 flex min-w-0 items-center gap-1.5')} title={why.join(' & ')}>
                      <span className={cn('rounded-xl px-2.5 py-1 text-[12px] font-medium', OVERVIEW_PILL.amber)}>
                        {why.slice(0, 2).join(' & ')}
                      </span>
                      {why.length > 2 ? (
                        <span className="shrink-0 text-sn-xs font-medium text-[color:var(--t3)]">
                          <span aria-hidden>+{why.length - 2}</span>
                          <span className="sr-only">Also: {why.slice(2).join(', ')}</span>
                        </span>
                      ) : null}
                    </div>
                    <div className={cn(CELL, 'order-4 flex flex-wrap items-baseline gap-x-2')}>
                      {r.practice_score == null && r.call_score == null ? (
                        <span className="text-sn-sm text-[color:var(--t3)]">No scores yet</span>
                      ) : (
                        <>
                          <Score value={r.practice_score} count={r.practice_scored} label="practice" noun="session" />
                          <span aria-hidden className="text-[color:var(--t3)]">·</span>
                          <Score value={r.call_score} count={r.calls_scored} label="real call" noun="call" />
                        </>
                      )}
                    </div>
                    <div className={cn(CELL, 'order-5 min-w-0')}>
                      <Sales row={salesByRep.get(r.user_id.toLowerCase())} state={salesState} month={month} />
                    </div>
                    <Link
                      href={repHref(r.user_id)}
                      aria-label={`Coach ${r.name}`}
                      className={cn(PRIMARY_BTN, 'group justify-self-end')}
                    >
                      Coach
                      <ArrowRight className="size-3.5 transition-transform duration-200 motion-safe:group-hover:translate-x-0.5" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
            {reps.length > PAGE_SIZE ? (
              <div className={cn('border-t px-4 py-2.5 sm:px-5', EDGE)}>
                <Pager
                  label="Reps needing attention pages"
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={reps.length}
                  onChange={(n) => setPaging({ reps, page: n })}
                />
              </div>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
