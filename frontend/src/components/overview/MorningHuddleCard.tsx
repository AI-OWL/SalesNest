'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Car, Check, ChevronRight, Loader2, Pencil, Upload, type LucideIcon } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { OVERVIEW_PILL, plural } from '@/components/workspace/AdminOverviewKpis';
import { OverviewKpiInfoTip } from '@/components/workspace/OverviewWeekGlanceKpi';
import { REP_CARD_SURFACE } from '@/features/home/RepOverviewCardShell';
import { cn } from '@/lib/utils';
import { EDGE, FOCUS_RING, InlineError, LINK_BTN, Pager, PRIMARY_BTN, QUIET_BTN, useHuddleToast } from './huddleUi';
import { InventoryImportDialog } from './InventoryImportDialog';
import {
  actionKey,
  HUDDLE_KEY,
  huddleApi,
  useMorningHuddle,
  type HuddleAction,
  type HuddleDigest,
  type MorningHuddle,
} from './morningHuddleApi';

const TITLE = 'Morning Huddle & Quick Actions';
const ROW = 'flex min-h-[68px] w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors';
const ROW_HOVER = cn(
  'group hover:border-[color:color-mix(in_oklab,var(--blue)_45%,transparent)] hover:bg-[color:var(--s3)]',
  FOCUS_RING,
);
const AMBER_TEXT = 'text-[color:color-mix(in_oklab,var(--a)_55%,var(--t1))]';

function RowText({ title, sub, tone }: { title: string; sub: ReactNode; tone?: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span className={cn('line-clamp-2 text-sn-sm font-semibold', tone ?? 'text-[color:var(--t1)]')}>{title}</span>
      <span className={cn('mt-0.5 block text-sn-xs', tone ?? 'text-[color:var(--t2)]')}>{sub}</span>
    </span>
  );
}

function AssignRow({
  title,
  sub,
  icon: Icon,
  assigned,
  disabled,
  assign,
  onAssigned,
  onError,
}: {
  title: string;
  sub: ReactNode;
  icon: LucideIcon;
  assigned: boolean;
  disabled: boolean;
  assign: () => Promise<{ message: string }>;
  onAssigned: (message: string) => void;
  onError: (message: string | null) => void;
}) {
  const mutation = useMutation({
    mutationFn: assign,
    onMutate: () => onError(null),
    onSuccess: (res) => onAssigned(res.message),
    onError: (err: Error) => onError(err.message),
  });

  if (assigned) {
    return (
      <div className={cn(ROW, EDGE, 'bg-[color:var(--s3)]')}>
        <RowText title={title} sub={sub} />
        <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-sn-xs font-medium', OVERVIEW_PILL.blue)}>
          <Check className="size-3.5" aria-hidden />
          Assigned
        </span>
      </div>
    );
  }
  return (
    <button
      type="button"
      disabled={disabled || mutation.isPending}
      aria-busy={mutation.isPending}
      onClick={() => mutation.mutate()}
      className={cn(ROW, EDGE, mutation.isPending ? 'bg-[color:var(--s3)]' : disabled ? 'opacity-60' : ROW_HOVER)}
    >
      <RowText title={title} sub={sub} />
      {mutation.isPending ? (
        <Loader2 className="size-4 shrink-0 animate-spin text-[color:var(--blue)]" aria-label="Assigning" />
      ) : (
        <Icon className="size-4 shrink-0 text-[color:var(--t2)] transition-colors group-hover:text-[color:var(--blue)]" aria-hidden />
      )}
    </button>
  );
}

function CallsRow({ count, href }: { count: number; href: string }) {
  if (!count) {
    return (
      <div className={cn(ROW, EDGE)}>
        <RowText title="All calls reviewed" sub="0 flagged calls in the last 30 days" />
        <Check className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
      </div>
    );
  }
  return (
    <Link
      href={href}
      className={cn(
        ROW,
        FOCUS_RING,
        'border-[color:var(--ab)] bg-[color:var(--at)] hover:border-[color:var(--a)] hover:bg-[color:color-mix(in_oklab,var(--a)_18%,transparent)]',
      )}
    >
      <RowText
        tone={AMBER_TEXT}
        title={count === 1 ? '1 Flagged Call Needs Review' : `${count} Flagged Calls Need Review`}
        sub="Turn real call mistakes into auto-roleplays"
      />
      <ChevronRight className="size-4 shrink-0 text-[color:var(--a)]" aria-hidden />
    </Link>
  );
}

function DigestFooter({ digest }: { digest: HuddleDigest }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [time, setTime] = useState(digest.digest_time);
  const mutation = useMutation({
    mutationFn: (enabled: boolean) => huddleApi.updateDigest(enabled, time),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [HUDDLE_KEY] });
      setOpen(false);
    },
  });

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--line2)] px-4 py-2.5 text-sn-xs sm:px-5">
      <span className="text-[color:var(--t2)]">Next Flock huddle digest:</span>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setTime(digest.digest_time);
          mutation.reset();
        }}
      >
        <PopoverTrigger
          aria-label={`Next digest: ${digest.display_label}. Change schedule`}
          className={cn('-mr-1.5 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]', FOCUS_RING)}
        >
          {digest.display_label}
          <Pencil className="size-3 text-[color:var(--t3)]" aria-hidden />
        </PopoverTrigger>
        <PopoverContent align="end" className="z-[100] flex w-64 flex-col gap-3 p-4">
          <label className="flex flex-col gap-1.5 text-sn-sm font-medium text-[color:var(--t1)]">
            Daily digest time
            <input
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className={cn('h-9 rounded-lg border bg-transparent px-2.5 text-sn-sm font-normal', EDGE, FOCUS_RING)}
            />
          </label>
          <p className="text-sn-xs text-[color:var(--t2)]">
            Sent to managers&apos; notifications. Times are in {digest.timezone.replace(/_/g, ' ')}.
          </p>
          {mutation.error ? <InlineError message={mutation.error.message} /> : null}
          <div className="flex justify-end gap-2">
            {digest.enabled ? (
              <button type="button" className={QUIET_BTN} disabled={mutation.isPending || !time} onClick={() => mutation.mutate(false)}>
                Turn off
              </button>
            ) : null}
            <button type="button" className={PRIMARY_BTN} disabled={mutation.isPending || !time} onClick={() => mutation.mutate(true)}>
              {digest.enabled ? 'Save' : 'Turn on'}
            </button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

function markAssigned(data: MorningHuddle | undefined, key: string) {
  if (!data) return data;
  return {
    ...data,
    actions: data.actions.map((a): HuddleAction => {
      if (actionKey(a) !== key) return a;
      if (a.kind === 'drill') return { ...a, drill: { ...a.drill, already_assigned_today: true } };
      if (a.kind === 'unit') return { ...a, unit: { ...a.unit, already_assigned_today: true } };
      return a;
    }),
  };
}

export function MorningHuddleCard({ teamId = null }: { teamId?: string | null }) {
  const queryClient = useQueryClient();
  const reduceMotion = useReducedMotion();
  const toast = useHuddleToast();
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const query = useMorningHuddle(teamId, page);
  const data = query.data;

  function renderAction(a: HuddleAction, huddle: MorningHuddle) {
    const key = actionKey(a);
    const reps = huddle.recommended_drill.eligible_rep_count;
    const common = {
      disabled: reps === 0,
      onError: setError,
      onAssigned: (message: string) => {
        queryClient.setQueriesData<MorningHuddle>({ queryKey: [HUDDLE_KEY, ''] }, (d) => markAssigned(d, key));
        void queryClient.invalidateQueries({ queryKey: [HUDDLE_KEY] });
        void queryClient.invalidateQueries({ queryKey: ['work-board-items-admin'] });
        toast.show(message);
      },
    };

    switch (a.kind) {
      case 'drill': {
        const d = a.drill;
        return (
          <AssignRow
            {...common}
            icon={ArrowUpRight}
            title={`Assign "${d.title}"`}
            assigned={d.already_assigned_today}
            assign={() => huddleApi.assignDrill(d.scenario_id, teamId)}
            sub={
              <>
                {d.duration_minutes}-min voice warmup ·{' '}
                {reps === 0 ? 'Add reps to assign' : reps === 1 ? '1 rep' : `All ${reps} reps`}
                {d.lowest_skill_score != null ? (
                  <span className="block tabular-nums text-[color:var(--t3)]">
                    {d.lowest_skill_name}: {d.lowest_skill_score}/100
                  </span>
                ) : null}
              </>
            }
          />
        );
      }
      case 'unit': {
        const u = a.unit;
        return (
          <AssignRow
            {...common}
            icon={Car}
            title={`Spotlight Aging Unit: ${u.label}`}
            assigned={u.already_assigned_today}
            assign={() => huddleApi.spotlightUnit(u.unit_id, teamId)}
            sub={
              plural(u.days_on_lot, 'day') +
              ' on lot' +
              (u.spiff_bonus ? ` · $${u.spiff_bonus.toLocaleString()} bonus cash spiff` : '')
            }
          />
        );
      }
      case 'inventory':
        return (
          <button type="button" onClick={() => setImporting(true)} className={cn(ROW, EDGE, ROW_HOVER, 'border-dashed')}>
            <RowText title="Connect inventory feed" sub="Import a CSV to spotlight your oldest vehicles" />
            <Upload className="size-4 shrink-0 text-[color:var(--t2)] transition-colors group-hover:text-[color:var(--blue)]" aria-hidden />
          </button>
        );
      case 'calls':
        return <CallsRow count={huddle.flagged_calls.count} href={huddle.flagged_calls.review_url} />;
    }
  }

  return (
    <section aria-label={TITLE} className={cn(REP_CARD_SURFACE, 'flex h-full flex-col')}>
      <div className="p-4 pb-3 sm:p-5 sm:pb-4">
        <div>
          <div className="text-sn-lg">
            <h3 className="inline font-semibold text-[color:var(--t1)]">{TITLE}</h3>
            <span className="ml-1.5 inline-flex align-[-1px]">
              <OverviewKpiInfoTip
                title={TITLE}
                meaning="Automated daily drills, aging inventory spotlights, and flagged calls pulled before your 9:00 AM shift."
              />
            </span>
          </div>
          <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">Launch 1-click drills before the 9:00 AM floor shift</p>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2.5 px-4 pb-3 sm:px-5">
        {error ? <InlineError message={error} onDismiss={() => setError(null)} /> : null}
        {query.isError ? (
          <InlineError
            message={query.error.message.includes('set up') ? query.error.message : "Couldn't load today's huddle."}
            onRetry={() => void query.refetch()}
          />
        ) : null}

        {data ? (
          <>
            <motion.ul
              key={data.page}
              initial={reduceMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: query.isPlaceholderData ? 0.6 : 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-1 flex-col gap-2.5"
            >
              {data.actions.map((a) => (
                <li key={actionKey(a)}>{renderAction(a, data)}</li>
              ))}
            </motion.ul>
            <Pager label="Huddle actions pages" page={data.page} pageSize={data.page_size} total={data.total} onChange={setPage}
              extra={
                data.aging_unit_spotlight ? (
                  <button type="button" className={LINK_BTN} onClick={() => setImporting(true)}>
                    <Upload className="size-3.5" aria-hidden />
                    Update inventory
                  </button>
                ) : null
              }
            />
          </>
        ) : query.isError ? null : (
          <div aria-busy="true" aria-label={`Loading ${TITLE}`} className="flex flex-col gap-2.5">
            {[0, 1, 2].map((i) => (
              <div key={i} className={cn(ROW, EDGE)}>
                <div className="flex flex-1 flex-col gap-2">
                  <div className="sn-sk h-3.5 w-3/5 rounded" />
                  <div className="sn-sk h-3 w-2/5 rounded" />
                </div>
                <div className="sn-sk size-4 rounded" />
              </div>
            ))}
          </div>
        )}
      </div>

      {data ? <DigestFooter digest={data.next_digest} /> : null}
      <InventoryImportDialog open={importing} onOpenChange={setImporting} onImported={toast.show} />
      {toast.node}
    </section>
  );
}
