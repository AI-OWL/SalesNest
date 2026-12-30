'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, CheckCircle2, Headphones, Loader2, Sparkles } from 'lucide-react';
import { WorkspaceTopBarActions } from '@/components/layout/WorkspaceTopBar';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  AMBER_TEXT,
  BLUE_TEXT,
  DIALOG_BTN,
  DIALOG_TITLE,
  DIVIDER,
  EDGE,
  InlineError,
  noHyphens,
  Pager,
  PRIMARY_BTN,
  QUIET_BTN,
  RED_TEXT,
  ROW_HOVER,
  scoreTone,
  TEXT_LINK,
  useHuddleToast,
} from '@/components/overview/huddleUi';
import { DateRangeFilter, TeamFilter } from '@/components/overview/OverviewFilters';
import { customRangeError, last30Days, rangeQuery, type OverviewRange } from '@/components/overview/overviewRange';
import { OVERVIEW_PILL } from '@/components/workspace/AdminOverviewKpis';
import { useAdminTeams } from '@/hooks/useAdminTeams';
import { isoDateOnly } from '@/lib/analytics/analyticsDateRange';
import { cn } from '@/lib/utils';
import { useCall, useCallAction, useCalls, type CallDetail, type CallRow } from './api';
import { callLength, callWhen, EmptyState, FilterChip, GREEN, INK, joined, MUTED, Pill, ScorePill, SECTION_LABEL, SURFACE, WELL } from './ui';

function rangeFrom(params: URLSearchParams): OverviewRange {
  const start = params.get('start_date') ?? '';
  const end = params.get('end_date') ?? '';
  return customRangeError(start, end) ? last30Days() : { preset: 'custom', start, end };
}

function Average({ label, value }: { label: string; value: number | null | undefined }) {
  return (
    <div className="px-4 py-2 text-center">
      <dt className={cn('text-[11px] font-medium uppercase tracking-[0.06em]', MUTED)}>{label}</dt>
      <dd className={cn('text-[18px] font-semibold tabular-nums', value == null ? MUTED : scoreTone(value).text)}>{value ?? <span className="text-[13px] font-medium">No data</span>}</dd>
    </div>
  );
}

function Status({ call }: { call: CallRow }) {
  if (call.assigned_scenario_id) {
    return (
      <Pill tone={GREEN}>
        <Check className="size-3" aria-hidden />
        Roleplay assigned
      </Pill>
    );
  }
  if (call.flag_reason && !call.reviewed) return <Pill tone={OVERVIEW_PILL.red} className="max-w-full whitespace-normal">{call.flag_reason}</Pill>;
  return null;
}

function CallDrawer({ id, onClose, onDone }: { id: string | null; onClose: () => void; onDone: (m: string) => void }) {
  const query = useCall(id);
  const call = query.data;
  return (
    <Dialog open={Boolean(id)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent placement="right">
        <div className={cn('shrink-0 border-b px-6 pb-4 pr-14 pt-6', EDGE)}>
          {call ? <p className={cn('mb-1.5 text-[11px] font-semibold uppercase tracking-[0.07em]', BLUE_TEXT)}>{joined(call.source, callLength(call.duration_seconds))}</p> : null}
          <DialogTitle className={DIALOG_TITLE}>{call ? call.client_name || 'Unnamed customer' : 'Call details'}</DialogTitle>
          <DialogDescription className={cn('mt-1 text-[13px]', MUTED)}>
            {call ? joined(`Rep: ${call.rep_name}`, call.score != null && `Score ${call.score}/100`, callWhen(call.occurred_at)) : query.isError ? 'This call is unavailable' : 'Loading call'}
          </DialogDescription>
        </div>
        {query.isError ? (
          <div className="p-6">
            <InlineError message="Couldn't load this call." onRetry={() => void query.refetch()} />
          </div>
        ) : call ? (
          <CallBody key={call.session_id} call={call} onDone={onDone} />
        ) : (
          <div className="space-y-4 p-6" aria-busy="true">
            <div className="sn-sk h-36 rounded-xl" />
            <div className="sn-sk h-56 rounded-xl" />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CallBody({ call, onDone }: { call: CallDetail; onDone: (m: string) => void }) {
  const action = useCallAction(onDone);
  const run = (assign: boolean) => action.mutate({ id: call.session_id, repName: call.rep_name, assign });
  const spin = (assign: boolean) =>
    action.isPending && action.variables?.assign === assign ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null;

  return (
    <>
      <div className="min-h-0 flex-1 space-y-7 overflow-y-auto p-6">
        <section className="rounded-xl border border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_7%,transparent)] p-4">
          <h3 className={cn('flex items-center gap-2 text-[14px] font-semibold', BLUE_TEXT)}>
            <Sparkles className="size-4" aria-hidden />
            Practice from this call
          </h3>
          <p className={cn('mt-2 text-[13px] leading-relaxed', INK)}>
            {!call.can_assign ? (
              'This call does not belong to an active rep, so there is no one to assign practice to.'
            ) : call.assigned_scenario_id ? (
              `${call.rep_name} has a roleplay built from this call.`
            ) : call.focus ? (
              <>
                Turn <span className="font-semibold">“{call.focus}”</span> into a roleplay for {call.rep_name}.
              </>
            ) : (
              `Build a roleplay from the weakest part of this call for ${call.rep_name}.`
            )}
          </p>
          {call.assigned_scenario_id ? (
            <Link href={`/training?scenario=${call.assigned_scenario_id}`} className={cn(QUIET_BTN, DIALOG_BTN, 'mt-3 w-full')}>
              <CheckCircle2 className="size-4 text-[color:var(--g)]" aria-hidden />
              Assigned. Open roleplay
            </Link>
          ) : call.can_assign ? (
            <button type="button" className={cn(PRIMARY_BTN, DIALOG_BTN, 'mt-3 w-full')} disabled={action.isPending} onClick={() => run(true)}>
              {spin(true)}
              Generate and assign roleplay
            </button>
          ) : null}
          {action.error ? (
            <div className="mt-3">
              <InlineError message={action.error.message} />
            </div>
          ) : null}
        </section>

        {call.summary ? (
          <section>
            <h3 className={SECTION_LABEL}>Summary</h3>
            <p className={cn('mt-2 text-[14px] leading-relaxed', INK)}>{call.summary}</p>
          </section>
        ) : null}

        {call.rubric.length ? (
          <section>
            <h3 className={SECTION_LABEL}>Rubric breakdown</h3>
            <ul className="mt-3 space-y-4">
              {call.rubric.map((r) => (
                <li key={r.key}>
                  <div className={cn('flex justify-between gap-3 text-[13px]', INK)}>
                    <span>{noHyphens(r.label)}</span>
                    <span className="font-semibold tabular-nums">{r.score}/100</span>
                  </div>
                  <div className={cn('mt-1.5 h-1.5 overflow-hidden rounded-full', WELL)} aria-hidden>
                    <div className={cn('h-full rounded-full', scoreTone(r.score).bar)} style={{ width: `${r.score}%` }} />
                  </div>
                  {r.insight ? <p className={cn('mt-1.5 text-[12px] leading-relaxed', MUTED)}>{r.insight}</p> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section>
          <h3 className={SECTION_LABEL}>Annotated transcript</h3>
          {call.excerpts.length ? (
            <ul className="mt-3 space-y-2.5">
              {call.excerpts.map((e, i) => (
                <li key={i} className={cn('rounded-xl p-3.5', e.note ? 'bg-[color:var(--at)]' : WELL)}>
                  <p className={cn('text-[11px] font-semibold uppercase tracking-[0.06em]', MUTED)}>{e.speaker === 'rep' ? 'Rep' : 'Customer'}</p>
                  <p className={cn('mt-1 text-[13px] leading-relaxed', INK)}>{e.text}</p>
                  {e.note ? <p className={cn('mt-2 text-[12px] font-medium leading-relaxed', AMBER_TEXT)}>AI note: {e.note}</p> : null}
                  {e.better ? <p className={cn('mt-1 text-[12px] leading-relaxed', MUTED)}>Try instead: {e.better}</p> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className={cn('mt-2 text-[13px]', MUTED)}>No moments were flagged on this call.</p>
          )}
        </section>
      </div>
      <div className={cn('flex flex-wrap justify-end gap-2 border-t px-6 py-4', EDGE)}>
        {call.flag_reason && !call.reviewed ? (
          <button type="button" className={cn(QUIET_BTN, DIALOG_BTN)} disabled={action.isPending} onClick={() => run(false)}>
            {spin(false)}
            Mark reviewed
          </button>
        ) : null}
        <Link href={`/home/call-insights/${call.session_id}`} className={cn(QUIET_BTN, DIALOG_BTN)}>
          Open full review
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </>
  );
}

const TH = cn('px-4 py-3 text-left first:pl-5 last:pr-5', SECTION_LABEL);
const TD = 'px-4 py-3.5 align-middle first:pl-5 last:pr-5';

export function RealCallCapture({ params }: { params: URLSearchParams }) {
  const [flagged, setFlagged] = useState(params.get('filter') === 'flagged');
  const [range, setRange] = useState(() => rangeFrom(params));
  const [teamId, setTeamId] = useState(params.get('team_id'));
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const { teams, orgTeamId } = useAdminTeams();
  const toast = useHuddleToast();
  const query = useCalls({ range: rangeQuery(range), flagged, page, teamId });
  const data = query.data;

  const filter = (next: boolean) => {
    setFlagged(next);
    setPage(1);
  };
  const now = new Date();
  const wider: OverviewRange = { preset: 'custom', start: isoDateOnly(new Date(now.getFullYear() - 1, now.getMonth(), now.getDate() + 1)), end: isoDateOnly(now) };

  return (
    <div className="flex w-full min-w-0 flex-col gap-4 px-4 pb-10 sm:px-7">
      <WorkspaceTopBarActions>
        <div className="flex flex-wrap items-center gap-2">
          {teams.length > 1 || teamId ? (
            <TeamFilter
              label="Team"
              value={teamId ?? orgTeamId}
              onChange={(id) => {
                setTeamId(id === orgTeamId ? null : id);
                setPage(1);
              }}
              className="w-40"
            />
          ) : null}
          <DateRangeFilter
            value={range}
            onChange={(r) => {
              setRange(r);
              setPage(1);
            }}
          />
        </div>
      </WorkspaceTopBarActions>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter calls">
          <FilterChip on={!flagged} onClick={() => filter(false)}>All calls</FilterChip>
          <FilterChip on={flagged} count={data?.flagged_count} dot={data?.flagged_count ? 'red' : undefined} onClick={() => filter(true)}>
            Needs review
          </FilterChip>
        </div>
        {data ? (
          <dl className={cn(SURFACE, 'w-auto flex-row divide-x divide-[color:var(--line2)]')}>
            <Average label="Avg practice" value={data.avg_practice} />
            <Average label="Avg real call" value={data.avg_call} />
          </dl>
        ) : null}
      </div>

      {query.isError ? <InlineError message="Couldn't load calls." onRetry={() => void query.refetch()} /> : null}

      {!data ? (
        query.isError ? null : <div className="sn-sk h-64 rounded-[14px]" aria-busy="true" aria-label="Loading calls" />
      ) : !data.items.length ? (
        flagged ? (
          <EmptyState icon={Check} title="All calls reviewed" text="No flagged calls need your attention in this period.">
            <button type="button" className={QUIET_BTN} onClick={() => filter(false)}>Show all calls</button>
          </EmptyState>
        ) : (
          <EmptyState icon={Headphones} title="No scored calls in this period" text="Calls show up here once a connected phone or meeting provider records one and it has been analyzed.">
            {range.start > wider.start ? (
              <button type="button" className={QUIET_BTN} onClick={() => setRange(wider)}>Show last 12 months</button>
            ) : null}
            <Link href="/settings/integrations?tab=call-capture" className={PRIMARY_BTN}>Connect call providers</Link>
          </EmptyState>
        )
      ) : (
        <div className={cn(SURFACE, 'transition-opacity', query.isPlaceholderData && 'opacity-60')}>
          <table className="hidden w-full table-fixed lg:table">
            <thead className={cn('border-b', EDGE, WELL)}>
              <tr>
                <th scope="col" className={cn(TH, 'w-[24%]')}>Customer</th>
                <th scope="col" className={cn(TH, 'w-[22%]')}>Rep and source</th>
                <th scope="col" className={cn(TH, 'w-[14%]')}>Delivery</th>
                <th scope="col" className={cn(TH, 'w-[10%]')}>Score</th>
                <th scope="col" className={TH}>Detected objection</th>
                <th scope="col" className={cn(TH, 'w-[110px] text-right')}>Action</th>
              </tr>
            </thead>
            <tbody className={DIVIDER}>
              {data.items.map((c) => (
                <tr key={c.session_id} className={cn(ROW_HOVER, 'cursor-pointer')} onClick={() => setOpenId(c.session_id)}>
                  <td className={TD}>
                    <p className={cn('truncate text-[14px] font-semibold', INK)}>{c.client_name || 'Unnamed customer'}</p>
                    <p className={cn('text-[12px] tabular-nums', MUTED)}>{callLength(c.duration_seconds) ?? c.source}</p>
                    <div className="mt-1 empty:hidden"><Status call={c} /></div>
                  </td>
                  <td className={TD}>
                    <p className={cn('truncate text-[13px] font-medium', INK)}>{c.rep_name}</p>
                    <p className={cn('truncate text-[12px]', MUTED)}>{joined(c.source, callWhen(c.occurred_at))}</p>
                  </td>
                  <td className={cn(TD, 'text-[13px]', MUTED)}>{c.delivery ?? 'Not scored'}</td>
                  <td className={TD}><ScorePill score={c.score} /></td>
                  <td className={cn(TD, 'text-[13px]')}>
                    {c.objection ? (
                      <>
                        <p className={cn('line-clamp-2', INK)} title={c.objection}>{c.objection}</p>
                        {c.objection_overcome === false ? <p className={cn('text-[12px]', RED_TEXT)}>Unresolved</p> : null}
                      </>
                    ) : (
                      <span className={MUTED}>None detected</span>
                    )}
                  </td>
                  <td className={cn(TD, 'text-right')}>
                    <button type="button" className={TEXT_LINK} aria-label={`Inspect call with ${c.client_name || 'customer'} by ${c.rep_name}`}>
                      Inspect <ArrowRight className="size-3.5" aria-hidden />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className={cn(DIVIDER, 'lg:hidden')}>
            {data.items.map((c) => (
              <li key={c.session_id}>
                <button type="button" className={cn(ROW_HOVER, 'flex w-full flex-col gap-1.5 p-4 text-left')} onClick={() => setOpenId(c.session_id)}>
                  <span className="flex w-full items-center justify-between gap-3">
                    <span className={cn('truncate text-[14px] font-semibold', INK)}>{c.client_name || 'Unnamed customer'}</span>
                    <ScorePill score={c.score} />
                  </span>
                  <span className={cn('text-[12px]', MUTED)}>{joined(c.rep_name, c.source, callWhen(c.occurred_at), c.delivery)}</span>
                  {c.objection ? <span className={cn('line-clamp-2 text-[13px]', INK)}>{c.objection}</span> : null}
                  <Status call={c} />
                </button>
              </li>
            ))}
          </ul>
          {data.total > data.page_size ? (
            <div className={cn('border-t px-5 py-2.5', EDGE)}>
              <Pager label="Call pages" page={data.page} pageSize={data.page_size} total={data.total} onChange={setPage} />
            </div>
          ) : null}
        </div>
      )}

      <CallDrawer id={openId} onClose={() => setOpenId(null)} onDone={toast.show} />
      {toast.node}
    </div>
  );
}
