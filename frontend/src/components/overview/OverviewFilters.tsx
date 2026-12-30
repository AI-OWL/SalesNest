'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CalendarDays, Check, ChevronDown, Plus, Users } from 'lucide-react';
import {
  APP_FILTER_SELECT_CONTENT,
  APP_FILTER_SELECT_ITEM,
  APP_FILTER_SELECT_TRIGGER,
} from '@/components/hatch/hatchUiTokens';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAdminTeams } from '@/hooks/useAdminTeams';
import { isoDateOnly } from '@/lib/analytics/analyticsDateRange';
import { cn } from '@/lib/utils';
import { EDGE, FOCUS_RING, PRIMARY_BTN } from './huddleUi';
import { customRangeError, presetRange, RANGE_PRESETS, rangeLabel, type OverviewRange } from './overviewRange';

// Controls sit on white surfaces, so they need a firmer edge than on the page canvas.
export const FILTER_EDGE = 'border-[color:color-mix(in_oklab,var(--t1)_14%,transparent)]';
const POPOVER = cn(APP_FILTER_SELECT_CONTENT, 'gap-0.5 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.28)]');
const OPTION = cn(
  'flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sn-sm text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]',
  FOCUS_RING,
  'focus-visible:ring-offset-0',
);

export function TeamFilter({
  value,
  onChange,
  label,
  className,
}: {
  value: string;
  onChange: (id: string) => void;
  label: string;
  className?: string;
}) {
  const { teams, orgTeamId, loading } = useAdminTeams();
  return (
    <Select value={value} onValueChange={onChange} disabled={loading}>
      <SelectTrigger className={cn(APP_FILTER_SELECT_TRIGGER, FILTER_EDGE, 'min-w-0', className)} aria-label={label}>
        <Users className="size-3.5 shrink-0 text-[color:var(--t2)]" aria-hidden />
        <span className="min-w-0 flex-1 truncate">
          <SelectValue placeholder="Everyone">{teams.find((t) => t.id === value)?.name}</SelectValue>
        </span>
      </SelectTrigger>
      <SelectContent align="end" className={APP_FILTER_SELECT_CONTENT}>
        {teams.map((team) => (
          <SelectItem key={team.id} value={team.id} className={APP_FILTER_SELECT_ITEM}>
            <span className="flex min-w-0 items-center gap-2">
              <span className="min-w-0 truncate">{team.name}</span>
              {team.id === orgTeamId ? (
                <span className="shrink-0 text-sn-xs text-[color:var(--t3)]">All reps</span>
              ) : team.repCount > 0 ? (
                <span className="shrink-0 text-sn-xs tabular-nums text-[color:var(--t3)]">{team.repCount}</span>
              ) : null}
            </span>
          </SelectItem>
        ))}
        {teams.length === 1 ? (
          <Link href="/team?tab=teams&create=1" className={cn(OPTION, 'justify-start gap-2 text-[color:var(--blue)]')}>
            <Plus className="size-3.5" aria-hidden />
            Create a team
          </Link>
        ) : null}
      </SelectContent>
    </Select>
  );
}

export function DateRangeFilter({
  value,
  onChange,
}: {
  value: OverviewRange;
  onChange: (range: OverviewRange) => void;
}) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [start, setStart] = useState(value.start);
  const [end, setEnd] = useState(value.end);
  const error = customRangeError(start, end);
  const today = isoDateOnly(new Date());

  const pick = (range: OverviewRange) => {
    onChange(range);
    setOpen(false);
  };
  const option = (label: string, active: boolean, onClick: () => void) => (
    <button
      key={label}
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(OPTION, active && 'bg-[color:var(--bt)] font-semibold text-[color:var(--blue)] hover:bg-[color:var(--bt)]')}
    >
      {label}
      {active ? <Check className="size-4" aria-hidden /> : null}
    </button>
  );
  const field = (label: string, v: string, set: (v: string) => void) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-sn-xs text-[color:var(--t2)]">
      {label}
      <input
        type="date"
        value={v}
        max={today}
        onChange={(e) => set(e.target.value)}
        className={cn('h-9 w-full rounded-lg border bg-transparent px-2 text-sn-sm text-[color:var(--t1)]', FILTER_EDGE, FOCUS_RING)}
      />
    </label>
  );

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setCustom(value.preset === 'custom');
          setStart(value.start);
          setEnd(value.end);
        }
      }}
    >
      <PopoverTrigger
        aria-label={`Date range: ${rangeLabel(value)}`}
        className={cn('inline-flex items-center whitespace-nowrap', APP_FILTER_SELECT_TRIGGER, FILTER_EDGE, FOCUS_RING, 'min-w-0 sm:min-w-[10.5rem]')}
      >
        <CalendarDays className="size-3.5 shrink-0 text-[color:var(--t2)]" aria-hidden />
        <span className="flex-1">{rangeLabel(value)}</span>
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="end" className={cn(POPOVER, custom ? 'w-[min(20rem,calc(100vw-2rem))]' : 'w-52')}>
        {RANGE_PRESETS.map((p) => option(p.label, value.preset === p.id && !custom, () => pick(presetRange(p.id))))}
        {option('Custom range', custom, () => setCustom(true))}
        {custom ? (
          <form
            className={cn('mt-1 flex flex-col gap-3 border-t p-2.5 pt-3', EDGE)}
            onSubmit={(e) => {
              e.preventDefault();
              if (!error) pick({ preset: 'custom', start, end });
            }}
          >
            <div className="flex gap-2">
              {field('From', start, setStart)}
              {field('To', end, setEnd)}
            </div>
            {error ? (
              <p role="alert" className="text-sn-xs text-[color:var(--r)]">
                {error}
              </p>
            ) : null}
            <button type="submit" className={PRIMARY_BTN} disabled={Boolean(error)}>
              Apply
            </button>
          </form>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
