'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Loader2 } from 'lucide-react';
import { OVERVIEW_PILL, plural } from '@/components/workspace/AdminOverviewKpis';
import { REP_CARD_SURFACE } from '@/features/home/RepOverviewCardShell';
import { cn, noHyphens } from '@/lib/utils';
import { FOCUS_RING, InlineError, LINK_BTN, Pager, PRIMARY_BTN, QUIET_BTN, useHuddleToast } from './huddleUi';
import { rangePhrase } from './overviewRange';
import { HUDDLE_KEY, huddleApi, useFlaggedCalls, type FlaggedCall } from './morningHuddleApi';

function CallRow({
  call,
  range,
  onDone,
  onError,
}: {
  call: FlaggedCall;
  range: string;
  onDone: (message: string) => void;
  onError: (message: string | null) => void;
}) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (assign: boolean) => {
      if (assign) {
        await huddleApi.assignCall(call.session_id, range);
        return `Roleplay assigned to ${call.rep_name}`;
      }
      await huddleApi.reviewCall(call.session_id, range);
      return 'Marked as reviewed';
    },
    onMutate: () => onError(null),
    onSuccess: async (message) => {
      onDone(message);
      void queryClient.invalidateQueries({ queryKey: ['admin-overview-kpis'] });
      await queryClient.invalidateQueries({ queryKey: [HUDDLE_KEY] });
    },
    onError: (err: Error) => onError(err.message),
  });
  const spinner = (assign: boolean) =>
    mutation.isPending && mutation.variables === assign ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null;
  const date = new Date(call.occurred_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  return (
    <li className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/home/call-insights/${encodeURIComponent(call.session_id)}`}
            className={cn('rounded text-sn-sm font-medium text-[color:var(--t1)] transition-colors hover:text-[color:var(--blue)]', FOCUS_RING)}
          >
            {call.rep_name}
            {call.client_name ? ` · ${noHyphens(call.client_name)}` : ''}
          </Link>
          <span className={cn('rounded-full px-2 py-0.5 text-sn-xs font-medium', OVERVIEW_PILL.amber)}>{noHyphens(call.reason)}</span>
        </div>
        <p className="mt-0.5 text-sn-xs tabular-nums text-[color:var(--t2)]">
          {date}
          {call.overall_score != null ? ` · Score ${call.overall_score}/100` : ''}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href={`/home/call-insights/${encodeURIComponent(call.session_id)}`} className={QUIET_BTN}>
          Open call
        </Link>
        <button type="button" className={QUIET_BTN} disabled={mutation.isPending} onClick={() => mutation.mutate(false)}>
          {spinner(false)}
          Mark reviewed
        </button>
        {call.can_assign ? (
          <button type="button" className={PRIMARY_BTN} disabled={mutation.isPending} onClick={() => mutation.mutate(true)}>
            {spinner(true)}
            Assign roleplay
          </button>
        ) : null}
      </div>
    </li>
  );
}

export function FlaggedCallsList({ params }: { params: URLSearchParams }) {
  const teamId = params.get('team_id');
  const start = params.get('start_date');
  const end = params.get('end_date');
  const range =
    start && end
      ? new URLSearchParams({ start_date: start, end_date: end, tz: params.get('tz') || 'UTC' }).toString()
      : '';
  const when =
    start && end && !Number.isNaN(Date.parse(start) + Date.parse(end))
      ? rangePhrase({ preset: 'custom', start, end })
      : 'in the last 30 days';
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const toast = useHuddleToast();
  const query = useFlaggedCalls(teamId, page, range);
  const data = query.data;

  return (
    <div className="flex w-full min-w-0 flex-col gap-4 px-4 pb-10 sm:px-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/workspace" className={cn(LINK_BTN, 'mb-2')}>
            <ArrowLeft className="size-3.5" aria-hidden />
            Back to overview
          </Link>
          <h2 className="text-[15px] font-medium text-[color:var(--t1)]">
            {data ? `${plural(data.total, 'flagged call')} to review` : 'Flagged calls'}
          </h2>
          <p className="text-sn-sm text-[color:var(--t2)]">
            Calls {when}{teamId ? ' for the selected team' : ''}. Assigning a roleplay lets the rep
            practice the moment they missed.
          </p>
        </div>
        <Link href="/home/call-insights" className={QUIET_BTN}>
          Show all calls
        </Link>
      </div>

      {error ? <InlineError message={error} onDismiss={() => setError(null)} /> : null}
      {query.isError ? <InlineError message="Couldn't load flagged calls." onRetry={() => void query.refetch()} /> : null}

      {data || !query.isError ? (
        <div className={cn(REP_CARD_SURFACE, 'h-auto')}>
          {!data ? (
            <div aria-busy="true" aria-label="Loading flagged calls" className="flex flex-col gap-3 p-5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="sn-sk h-10 rounded-lg" />
              ))}
            </div>
          ) : data.items.length ? (
            <>
              <ul className={cn('divide-y divide-[color:var(--line2)] transition-opacity', query.isPlaceholderData && 'opacity-60')}>
                {data.items.map((c) => (
                  <CallRow key={c.session_id} call={c} range={range} onDone={toast.show} onError={setError} />
                ))}
              </ul>
              {data.total > data.page_size ? (
                <div className="border-t border-[color:var(--line2)] px-4 py-2.5 sm:px-5">
                  <Pager label="Flagged calls pages" page={data.page} pageSize={data.page_size} total={data.total} onChange={setPage} />
                </div>
              ) : null}
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
              <Check className="size-5 text-[color:var(--blue)]" aria-hidden />
              <p className="text-sn-sm font-medium text-[color:var(--t1)]">All calls reviewed</p>
              <p className="text-sn-xs text-[color:var(--t2)]">0 flagged calls need your attention.</p>
            </div>
          )}
        </div>
      ) : null}
      {toast.node}
    </div>
  );
}
