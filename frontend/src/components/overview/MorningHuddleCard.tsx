'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BellRinging, CarProfile, CheckCircle, Flag, Package, type Icon as PhosphorIcon } from '@phosphor-icons/react';
import { Check, Pencil, Upload } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { OVERVIEW_PILL, plural } from '@/components/workspace/AdminOverviewKpis';
import { REP_CARD_SURFACE } from '@/features/home/RepOverviewCardShell';
import { cn } from '@/lib/utils';
import type { AssignTarget } from './AssignHuddleDialog';
import {
  AMBER_TEXT,
  BLUE_TEXT,
  CARD_FOOT,
  CARD_HEAD,
  CardTitle,
  DIVIDER,
  EDGE,
  FOCUS_RING,
  InlineError,
  noHyphens,
  Pager,
  PRIMARY_BTN,
  QUIET_BTN,
  ROW_HOVER,
  scoreTone,
  skillLook,
  VIOLET,
  TEXT_LINK,
} from './huddleUi';
import { InventoryImportDialog } from './InventoryImportDialog';
import { actionKey, HUDDLE_KEY, HUDDLE_PAGE_SIZE, huddleApi, useMorningHuddle, type HuddleAction, type HuddleDigest } from './morningHuddleApi';
import { rangePhrase, rangeQuery, type OverviewRange } from './overviewRange';

const TITLE = 'Morning Huddle & Quick Actions';
const ROW = 'flex h-full min-h-[68px] w-full items-center gap-3.5 px-4 py-3 text-left sm:px-5';
const NEUTRAL = 'bg-[color:var(--s3)] text-[color:var(--t2)] dark:bg-[color:var(--s4)]';
type RowProps = {
  icon: PhosphorIcon;
  tone?: string;
  title: string;
  sub: ReactNode;
  cta?: string;
  primary?: boolean;
  done?: string;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
};

function Row({ icon: Icon, tone = NEUTRAL, title, sub, cta, primary, done, href, onClick, disabled }: RowProps) {
  const inner = (
    <>
      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', tone)}>
        <Icon size={22} weight="duotone" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[14px] font-medium leading-snug text-[color:var(--t1)]">{noHyphens(title)}</span>
        <span className="mt-0.5 block text-[12.5px] leading-snug tabular-nums text-[color:var(--t3)]">{sub}</span>
      </span>
      {done ? (
        <span className={cn('inline-flex shrink-0 items-center gap-1 text-[13px]', BLUE_TEXT)}>
          <Check className="size-4" aria-hidden />
          {done}
        </span>
      ) : cta ? (
        <span
          className={cn(
            'inline-flex h-8 min-w-[4.5rem] shrink-0 items-center justify-center rounded-lg px-3 text-[13px] font-medium transition-colors',
            primary
              ? 'bg-[color:var(--blue)] text-white group-hover:bg-[color:var(--blue-h)]'
              : cn('border text-[color:var(--t1)] group-hover:border-[color:var(--blue)] group-hover:text-[color:var(--blue)]', EDGE),
          )}
        >
          {cta}
        </span>
      ) : null}
    </>
  );
  if (href) return <Link href={href} className={cn(ROW, ROW_HOVER)}>{inner}</Link>;
  if (onClick && !disabled) return <button type="button" onClick={onClick} className={cn(ROW, ROW_HOVER)}>{inner}</button>;
  return <div className={cn(ROW, disabled && 'opacity-60')}>{inner}</div>;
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
    <div className={cn(CARD_FOOT, 'text-[13px]')}>
      <span className="inline-flex items-center gap-2 text-[color:var(--t2)]">
        <BellRinging size={17} weight="duotone" className="text-[color:var(--blue)]" aria-hidden />
        Next Flock huddle digest
      </span>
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

export function MorningHuddleCard({
  teamId,
  range,
  onAssign,
  notify,
}: {
  teamId: string | null;
  range: OverviewRange;
  onAssign: (target: AssignTarget) => void;
  notify: (message: string) => void;
}) {
  const rangeQs = rangeQuery(range);
  const phrase = noHyphens(rangePhrase(range));
  const filters = `${teamId}|${rangeQs}`;
  // Back to the first page whenever the team or dates change.
  const [paging, setPaging] = useState({ filters, page: 1 });
  const [importing, setImporting] = useState(false);
  const query = useMorningHuddle(teamId, rangeQs);
  const data = query.data;
  const actions = data?.actions ?? [];
  const last = Math.max(1, Math.ceil(actions.length / HUDDLE_PAGE_SIZE));
  const page = Math.min(paging.filters === filters ? paging.page : 1, last);
  const shown = actions.slice((page - 1) * HUDDLE_PAGE_SIZE, page * HUDDLE_PAGE_SIZE);
  const reps = data?.recommended_drill.eligible_rep_count ?? 0;

  function renderAction(a: HuddleAction) {
    if (!data) return null;
    const assign = (item: { already_assigned_today: boolean; assigned_rep_ids?: string[] }, primary = false) => ({
      cta: item.already_assigned_today ? undefined : 'Assign',
      done: item.already_assigned_today ? 'Assigned' : undefined,
      primary,
      disabled: reps === 0 || query.isPlaceholderData,
      onClick: () => onAssign({ actionId: actionKey(a), teamId }),
    });
    const progress = (ids?: string[]) => (ids?.length ? ` · ${ids.length} of ${reps} assigned` : '');

    switch (a.kind) {
      case 'drill': {
        const d = a.drill;
        const score = d.lowest_skill_score;
        const top = d.scenario_id === data.recommended_drill.scenario_id;
        return (
          <Row
            {...skillLook(d.scenario_id.replace('drill:', ''))}
            title={d.title}
            {...assign(d, top)}
            sub={
              <>
                {d.duration_minutes} min voice drill
                {score != null ? (
                  <>
                    {' · '}
                    <span className="whitespace-nowrap">
                      Team score <span className={cn('font-medium', scoreTone(score).text)}>{score}</span>
                    </span>
                  </>
                ) : null}
                {d.already_assigned_today ? '' : progress(d.assigned_rep_ids)}
              </>
            }
          />
        );
      }
      case 'unit': {
        const u = a.unit;
        return (
          <Row
            icon={CarProfile}
            tone={VIOLET}
            title={u.label}
            {...assign(u)}
            sub={
              `Walkaround · ${plural(u.days_on_lot, 'day')} on lot` +
              (u.spiff_bonus ? ` · $${u.spiff_bonus.toLocaleString()} spiff` : '') +
              (u.already_assigned_today ? '' : progress(u.assigned_rep_ids))
            }
          />
        );
      }
      case 'inventory':
        return (
          <Row
            icon={Package}
            tone={VIOLET}
            title="Add your inventory"
            sub="Import a CSV to spotlight aging vehicles"
            cta="Import"
            onClick={() => setImporting(true)}
          />
        );
      case 'calls': {
        const { count, review_url } = data.flagged_calls;
        return count ? (
          <Row
            icon={Flag}
            tone={OVERVIEW_PILL.amber}
            title={`${plural(count, 'flagged call')} to review`}
            sub={<span className={AMBER_TEXT}>Turn missed moments into practice</span>}
            cta="Review"
            href={review_url}
          />
        ) : (
          <Row icon={CheckCircle} tone={OVERVIEW_PILL.blue} title="No flagged calls to review" sub={`Nothing waiting ${phrase}`} />
        );
      }
    }
  }

  return (
    <section aria-label={TITLE} className={cn(REP_CARD_SURFACE, 'flex h-full flex-col')}>
      <div className={CARD_HEAD}>
        <CardTitle
          title={TITLE}
          info="Today's suggested practice. Pick an action to choose who gets it. Drills and flagged calls follow the dates you pick. Inventory always shows what is on the lot now."
        />
        {data?.aging_unit_spotlight ? (
          <button type="button" className={TEXT_LINK} onClick={() => setImporting(true)}>
            <Upload className="size-3.5" aria-hidden />
            Update inventory
          </button>
        ) : null}
      </div>

      <div className={cn('flex flex-1 flex-col border-t', EDGE)}>
        {query.isError ? (
          <div className="p-4 sm:px-5">
            <InlineError
              message={query.error.message.includes('set up') ? query.error.message : "Couldn't load your huddle."}
              onRetry={() => void query.refetch()}
            />
          </div>
        ) : null}
        {data && reps === 0 ? (
          <p className="border-b border-[color:color-mix(in_oklab,var(--t1)_7%,transparent)] px-4 py-2.5 text-[13px] text-[color:var(--t2)] sm:px-5">
            Add reps to this team to assign practice.
          </p>
        ) : null}

        {data ? (
          <>
            <ul
              aria-busy={query.isPlaceholderData}
              className={cn('flex flex-1 flex-col transition-opacity duration-200', DIVIDER, query.isPlaceholderData && 'opacity-60')}
            >
              {shown.map((a) => (
                <li key={actionKey(a)} className={shown.length === HUDDLE_PAGE_SIZE ? 'flex-1' : undefined}>
                  {renderAction(a)}
                </li>
              ))}
            </ul>
            {last > 1 ? (
              <div className={cn('border-t px-4 py-1.5 sm:px-5', EDGE)}>
                <Pager
                  label="Huddle actions pages"
                  page={page}
                  pageSize={HUDDLE_PAGE_SIZE}
                  total={actions.length}
                  onChange={(n) => setPaging({ filters, page: n })}
                />
              </div>
            ) : null}
          </>
        ) : query.isError ? null : (
          <div aria-busy="true" aria-label={`Loading ${TITLE}`} className={DIVIDER}>
            {Array.from({ length: HUDDLE_PAGE_SIZE }, (_, i) => (
              <div key={i} className={ROW}>
                <div className="sn-sk size-10 rounded-xl" />
                <div className="flex flex-1 flex-col gap-2">
                  <div className="sn-sk h-3.5 w-3/5 rounded" />
                  <div className="sn-sk h-3 w-2/5 rounded" />
                </div>
                <div className="sn-sk h-8 w-[4.5rem] rounded-lg" />
              </div>
            ))}
          </div>
        )}
      </div>

      {data ? <DigestFooter digest={data.next_digest} /> : null}
      <InventoryImportDialog open={importing} onOpenChange={setImporting} onImported={notify} />
    </section>
  );
}
