'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, Search } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { plural } from '@/components/workspace/AdminOverviewKpis';
import { cn } from '@/lib/utils';
import {
  BLUE_TEXT,
  DIALOG_BTN,
  DIALOG_SHELL,
  DIALOG_TITLE,
  EDGE,
  FOCUS_RING,
  InlineError,
  LINK_BTN,
  noHyphens,
  PRIMARY_BTN,
  QUIET_BTN,
  scoreTone,
} from './huddleUi';
import { actionKey, HUDDLE_KEY, huddleApi, useMorningHuddle, type HuddleAction, type MorningHuddle } from './morningHuddleApi';

const CHECK = 'size-4 shrink-0 cursor-pointer accent-[color:var(--blue)]';

function AssignForm({
  action,
  huddle,
  teamId,
  rep,
  onClose,
  onDone,
}: {
  action: Extract<HuddleAction, { kind: 'drill' | 'unit' }>;
  huddle: MorningHuddle;
  teamId: string | null;
  rep?: AssignTarget['rep'];
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const item = action.kind === 'drill' ? action.drill : action.unit;
  const reps = huddle.reps ?? [];
  const done = new Set(item.assigned_rep_ids ?? []);
  const open = item.already_assigned_today ? [] : reps.filter((r) => !done.has(r.user_id)).map((r) => r.user_id);
  const [picked, setPicked] = useState(() => new Set(rep ? open.filter((id) => id === rep.id) : open));
  const [search, setSearch] = useState('');
  const chosen = open.filter((id) => picked.has(id));
  // An older API without a roster can only assign everyone.
  const everyone = !huddle.reps && !item.already_assigned_today;
  const n = everyone ? huddle.recommended_drill.eligible_rep_count : chosen.length;

  const mutation = useMutation({
    mutationFn: () => {
      const ids = everyone || chosen.length > 500 ? undefined : chosen;
      return action.kind === 'drill'
        ? huddleApi.assignDrill(action.drill.scenario_id, teamId, ids)
        : huddleApi.spotlightUnit(action.unit.unit_id, teamId, ids);
    },
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: [HUDDLE_KEY] });
      onDone(res.message);
    },
  });

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const shown = reps
    .filter((r) => r.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => Number(b.user_id === rep?.id) - Number(a.user_id === rep?.id));
  const score = rep ? rep.score : action.kind === 'drill' ? action.drill.lowest_skill_score : null;
  const facts: { label: string; value: string; tone?: string }[] =
    action.kind === 'drill'
      ? [
          ...(score != null
            ? [{ label: rep ? 'Rep score' : 'Team score', value: `${score}/100`, tone: scoreTone(score).text }]
            : []),
          { label: 'Length', value: `${action.drill.duration_minutes} min` },
          { label: 'Due', value: 'In 24 hours' },
        ]
      : [
          { label: 'On lot', value: plural(action.unit.days_on_lot, 'day') },
          ...(action.unit.spiff_bonus ? [{ label: 'Spiff', value: `$${action.unit.spiff_bonus.toLocaleString()}` }] : []),
          { label: 'Due', value: 'In 24 hours' },
        ];

  return (
    <>
      <div className="px-6 pb-4 pt-6">
        <DialogTitle className={cn(DIALOG_TITLE, 'pr-6')}>
          {noHyphens(action.kind === 'drill' ? action.drill.title : `${action.unit.label} walkaround`)}
        </DialogTitle>
        <DialogDescription className="mt-1.5 text-[14px] leading-relaxed text-[color:var(--t2)]">
          {noHyphens(
            action.kind === 'drill'
              ? action.drill.goal || 'A short voice practice drill for your team.'
              : 'Reps walk a shopper around this vehicle and turn its features into reasons to buy.',
          )}
        </DialogDescription>
        <dl className="mt-4 grid auto-cols-fr grid-flow-col divide-x divide-[color:color-mix(in_oklab,var(--t1)_8%,transparent)] rounded-xl bg-[color:var(--s3)] py-3 dark:bg-[color:var(--s4)]">
          {facts.map((f) => (
            <div key={f.label} className="min-w-0 px-4">
              <dt className="text-[12px] text-[color:var(--t3)]">{f.label}</dt>
              <dd className={cn('mt-0.5 text-[14px] font-medium tabular-nums', f.tone)}>{f.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2 px-6 pb-5">
        {reps.length ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-medium">
                Assign to <span className="font-normal tabular-nums text-[color:var(--t3)]">({chosen.length} selected)</span>
              </p>
              {open.length > 1 ? (
                <button
                  type="button"
                  className={LINK_BTN}
                  onClick={() => setPicked(new Set(chosen.length === open.length ? [] : open))}
                >
                  {chosen.length === open.length ? 'Clear all' : 'Select all'}
                </button>
              ) : null}
            </div>
            {reps.length > 7 ? (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]" aria-hidden />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Find a rep"
                  aria-label="Find a rep"
                  className={cn('h-9 w-full rounded-lg border bg-transparent pl-8 pr-3 text-[13px] placeholder:text-[color:var(--t3)]', EDGE, FOCUS_RING)}
                />
              </div>
            ) : null}
            <ul className={cn('max-h-64 min-h-0 overflow-y-auto rounded-xl border p-1', EDGE)}>
              {shown.map((r) => {
                const has = done.has(r.user_id) || item.already_assigned_today;
                return (
                  <li key={r.user_id}>
                    <label className={cn('flex items-center gap-3 rounded-lg px-3 py-2 text-[14px]', !has && 'cursor-pointer transition-colors hover:bg-[color:var(--s3)] dark:hover:bg-[color:var(--s4)]')}>
                      {has ? (
                        <Check className={cn('size-4 shrink-0', BLUE_TEXT)} aria-hidden />
                      ) : (
                        <input type="checkbox" className={CHECK} checked={picked.has(r.user_id)} onChange={() => toggle(r.user_id)} />
                      )}
                      <span className={cn('min-w-0 flex-1 truncate', has && 'text-[color:var(--t3)]')}>{r.name}</span>
                      {has ? <span className="text-[12px] text-[color:var(--t3)]">Assigned today</span> : null}
                    </label>
                  </li>
                );
              })}
              {!shown.length ? <li className="px-3 py-4 text-center text-[13px] text-[color:var(--t3)]">No reps match your search.</li> : null}
            </ul>
          </>
        ) : null}
        <p className="text-[12px] text-[color:var(--t3)]">
          {item.already_assigned_today
            ? 'Everyone on this team already has this today.'
            : 'Reps get a notification and find this in their practice roleplays.'}
        </p>
        {mutation.error ? <InlineError message={mutation.error.message} /> : null}
      </div>

      <div className={cn('flex justify-end gap-2 border-t px-6 py-4', EDGE)}>
        <button type="button" className={cn(QUIET_BTN, DIALOG_BTN)} onClick={onClose}>
          {item.already_assigned_today ? 'Close' : 'Cancel'}
        </button>
        {item.already_assigned_today ? null : (
          <button type="button" className={cn(PRIMARY_BTN, DIALOG_BTN)} disabled={!n || mutation.isPending} onClick={() => mutation.mutate()}>
            {mutation.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {n ? `Assign to ${plural(n, 'rep')}` : 'Select reps'}
          </button>
        )}
      </div>
    </>
  );
}

function AssignLoader(props: AssignTarget & { range: string; onClose: () => void; onDone: (m: string) => void }) {
  const query = useMorningHuddle(props.teamId, props.range);
  const huddle = query.isPlaceholderData ? undefined : query.data;
  const action =
    huddle?.actions.find((a) => actionKey(a) === props.actionId) ??
    (huddle && props.fallback ? { kind: 'drill' as const, drill: huddle.recommended_drill } : undefined);
  if (huddle && action && (action.kind === 'drill' || action.kind === 'unit')) {
    return <AssignForm {...props} action={action} huddle={huddle} />;
  }
  return (
    <div className="flex flex-col gap-4 p-6">
      <DialogTitle className={DIALOG_TITLE}>Assign practice</DialogTitle>
      <DialogDescription className="sr-only">Choose who gets this practice.</DialogDescription>
      {query.isError ? (
        <InlineError message="Couldn't load this practice." onRetry={() => void query.refetch()} />
      ) : huddle ? (
        <p className="text-[14px] text-[color:var(--t2)]">This practice is no longer available.</p>
      ) : (
        <div aria-busy="true" className="flex flex-col gap-3">
          <div className="sn-sk h-14 rounded-xl" />
          <div className="sn-sk h-32 rounded-xl" />
        </div>
      )}
    </div>
  );
}

export type AssignTarget = {
  actionId: string;
  teamId: string | null;
  /** Preselects just this rep. */
  rep?: { id: string; score: number | null };
  /** Use the recommended drill when `actionId` isn't on today's list. */
  fallback?: boolean;
};

export function AssignHuddleDialog({
  target,
  range,
  onClose,
  onDone,
}: {
  target: AssignTarget | null;
  range: string;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={cn(DIALOG_SHELL, 'sm:max-w-lg [&>[data-slot=dialog-close]]:right-4 [&>[data-slot=dialog-close]]:top-4')}>
        {target ? (
          <AssignLoader
            key={target.actionId}
            {...target}
            range={range}
            onClose={onClose}
            onDone={(m) => {
              onDone(m);
              onClose();
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
