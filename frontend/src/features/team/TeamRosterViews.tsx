'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { Bell, Check, Loader2, Mic } from 'lucide-react';
import {
  BLUE_TEXT,
  DIVIDER,
  EDGE,
  QUIET_BTN,
  RED_TEXT,
  ROW_HOVER,
  scoreTone,
  skillLook,
  VIOLET,
} from '@/components/overview/huddleUi';
import { reasons, type RepSales } from '@/components/overview/RepsNeedingAttention';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { OVERVIEW_PILL, plural, READY_LABEL, repHref, type RosterRep } from '@/components/workspace/AdminOverviewKpis';
import { OverviewKpiInfoTip } from '@/components/workspace/OverviewWeekGlanceKpi';
import { REP_CARD_SURFACE } from '@/features/home/RepOverviewCardShell';
import type { TeamMember } from '@/features/settings/api';
import { cn } from '@/lib/utils';
import { formatRoleLabel } from './teamMemberUtils';
import { inHatch, memberInitials, timeAgo, type RosterRow } from './teamRoster';

export const SURFACE = cn(REP_CARD_SURFACE, 'h-auto');
export const MUTED = 'text-[color:var(--t3)]';
const FILL = 'bg-[color:var(--s3)] dark:bg-[color:var(--s4)]';
const NEUTRAL = cn(FILL, 'text-[color:var(--t2)]');
const BTN = cn(QUIET_BTN, 'relative z-10 bg-[color:var(--s2)] hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)] hover:text-[color:var(--blue)] dark:bg-transparent');
const NUDGE_BTN = cn(
  BTN,
  OVERVIEW_PILL.amber,
  'border-[color:var(--ab)] bg-[color:var(--at)] hover:border-[color:var(--a)] hover:bg-[color:color-mix(in_oklab,var(--a)_22%,transparent)] hover:text-[color:color-mix(in_oklab,var(--a)_62%,var(--t1))] dark:bg-[color:var(--at)]',
);

const COLS =
  'grid grid-cols-2 items-center gap-x-4 gap-y-3 px-4 sm:grid-cols-4 sm:px-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(8rem,1fr)_minmax(6.5rem,0.9fr)_minmax(0,0.9fr)_minmax(0,1.1fr)_11.25rem]';
const LEADER_COLS = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 px-4 sm:grid-cols-[minmax(0,2fr)_1fr_1fr_11rem] sm:px-5';
const HEAD = cn('hidden border-b py-2.5 text-[12px] font-medium', EDGE, FILL, MUTED);
const GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';
const CARD = cn(
  SURFACE,
  'group relative h-full gap-4 p-4 transition-[border-color,box-shadow,transform] duration-200 hover:border-[color:var(--bb)] hover:shadow-[0_8px_24px_-8px_rgba(16,24,40,0.16)] motion-safe:hover:-translate-y-0.5 dark:hover:border-[color:var(--bb)] has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-[color:var(--blue)]',
);
// The name link covers the whole row or card; buttons sit above it.
const STRETCH = 'after:absolute after:inset-0 focus-visible:outline-none';
const ROW = cn(ROW_HOVER, 'relative py-3.5 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-inset has-[a:focus-visible]:ring-[color:var(--blue)]');

const money = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type RosterActions = {
  menu: (row: RosterRow) => ReactNode;
  onNudge: (row: RosterRow) => void;
  onAssign: (row: RosterRow) => void;
  nudging: string | null;
};

type RepViewProps = {
  rows: RosterRow[];
  actions: RosterActions;
  target: number;
  goal: number;
  phrase: string;
  month: string;
  sales: Map<string, RepSales>;
  salesState: 'loading' | 'error' | 'ready';
};

function status(rep?: RosterRep) {
  if (!rep) return { label: 'Sales rep', tone: NEUTRAL };
  if (rep.needs_attention) return { label: 'Needs attention', tone: rep.urgent ? OVERVIEW_PILL.red : OVERVIEW_PILL.amber };
  if (rep.status === 'ready') return { label: 'Floor ready', tone: OVERVIEW_PILL.blue };
  return { label: inHatch(rep) ? 'In Hatch' : READY_LABEL[rep.status], tone: NEUTRAL };
}

function subtitle(row: RosterRow) {
  const { rep, member } = row;
  if (!rep) return member.email;
  const group = rep.group ? cap(rep.group) : 'Sales rep';
  return `${group} · ${timeAgo(rep.last_active_at) ?? 'No activity yet'}`;
}

function gap({ rep, skill }: RosterRow, target: number, goal: number): { text: string; hint: string; real: boolean } {
  if (skill && skill.score < target) {
    return { text: skillLook(skill.key).label, hint: `${skill.label}: ${skill.score}/100`, real: true };
  }
  const why = rep?.needs_attention ? reasons(rep, goal) : [];
  if (why[0]) return { text: cap(why[0]), hint: why.join(', '), real: true };
  if (skill) return { text: 'All on target', hint: `Every scored skill is at ${target} or above`, real: false };
  return { text: 'No data yet', hint: 'Gaps appear after scored practice or calls', real: false };
}

export function MemberAvatar({ member, tone = OVERVIEW_PILL.blue, large }: { member: TeamMember; tone?: string; large?: boolean }) {
  return (
    <Avatar aria-hidden className={cn('transition-transform duration-200 motion-safe:group-hover:scale-105', large ? 'size-11' : 'size-10')}>
      {member.avatar_url ? <AvatarImage src={member.avatar_url} alt="" referrerPolicy="no-referrer" /> : null}
      <AvatarFallback className={cn('font-medium', large ? 'text-[14px]' : 'text-[13px]', tone)}>
        {memberInitials(member.full_name)}
      </AvatarFallback>
    </Avatar>
  );
}

function Name({ member }: { member: TeamMember }) {
  return (
    <Link href={repHref(member.id)} className={cn(STRETCH, 'block truncate text-[14px] font-medium text-[color:var(--t1)] transition-colors group-hover:text-[color:var(--blue)]')}>
      {member.full_name}
      {member.is_current_user ? <span className={cn('ml-1.5 text-[12px] font-normal', MUTED)}>(You)</span> : null}
    </Link>
  );
}

function Pill({ tone, children, title }: { tone: string; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={cn('relative z-10 shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-medium', tone)}>
      {children}
    </span>
  );
}

function Score({ value, count, noun, target, className }: { value?: number | null; count?: number; noun: string; target: number; className?: string }) {
  if (value == null) {
    return (
      <span className={cn(MUTED, className)} title={`No scored ${noun}s`}>
        <span aria-hidden>–</span>
        <span className="sr-only">No {noun} score</span>
      </span>
    );
  }
  const tone = scoreTone(value, target);
  return (
    <span className={cn('font-medium tabular-nums', tone.text, className)} title={`Average of ${plural(count ?? 0, `scored ${noun}`)}`}>
      {value}
      <span className="sr-only"> {noun} score, {tone.label}</span>
    </span>
  );
}

function Ramp({ rep, wide }: { rep?: RosterRep; wide?: boolean }) {
  if (!rep) return <span className={MUTED}>–</span>;
  if (!rep.modules_total) return <span className={cn('text-[13px]', MUTED)}>{READY_LABEL[rep.status]}</span>;
  const pct = Math.round((rep.modules_done / rep.modules_total) * 100);
  return (
    <div className={wide ? undefined : 'max-w-[11rem] xl:max-w-[9rem]'}>
      <div className="mb-1.5 flex justify-between gap-2 text-[12.5px] tabular-nums">
        <span className="whitespace-nowrap text-[color:var(--t1)]">
          {rep.modules_done}/{rep.modules_total} modules
        </span>
        <span className={MUTED}>{pct}%</span>
      </div>
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s4)] dark:bg-[color:var(--s1)]">
        <div className={cn('h-full rounded-full', rep.needs_attention ? 'bg-[color:var(--a)]' : 'bg-[color:var(--blue)]')} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Sales({ id, sales, salesState, month }: { id: string } & Pick<RepViewProps, 'sales' | 'salesState' | 'month'>) {
  if (salesState === 'loading') return <div className="sn-sk h-3.5 w-20 rounded" aria-label="Loading sales" />;
  if (salesState === 'error') return <span className={cn('text-[13px]', MUTED)}>Unavailable</span>;
  const row = sales.get(id.toLowerCase());
  // Rows that don't exist carry a placeholder default target.
  if (!row?.exists) return <span className={cn('text-[13px]', MUTED)}>No target</span>;
  return (
    <span className={cn('whitespace-nowrap text-[13px] tabular-nums', MUTED)} title={`${month}: $${row.sales.toLocaleString()} of $${row.target.toLocaleString()}`}>
      <span className="text-[14px] font-medium text-[color:var(--t1)]">{money(row.sales)}</span> / {money(row.target)}
    </span>
  );
}

function PrimaryAction({ row, actions, className }: { row: RosterRow; actions: RosterActions; className?: string }) {
  const { rep, member } = row;
  if (!rep) {
    return (
      <Link href={repHref(member.id)} className={cn(BTN, className)}>
        View profile
      </Link>
    );
  }
  if (!rep.needs_attention) {
    return (
      <button type="button" aria-label={`Assign roleplay to ${member.full_name}`} onClick={() => actions.onAssign(row)} className={cn(BTN, className)}>
        <Mic className="size-3.5 opacity-70" aria-hidden />
        Assign roleplay
      </button>
    );
  }
  if (rep.nudged_at) {
    return (
      <span title="You can nudge a rep once a day" className={cn('relative z-10 inline-flex h-8 items-center justify-center gap-1.5 px-3 text-[13px]', BLUE_TEXT, className)}>
        <Check className="size-3.5" aria-hidden />
        Nudged
      </span>
    );
  }
  const busy = actions.nudging === member.id;
  return (
    <button
      type="button"
      aria-label={`Send nudge to ${member.full_name}`}
      title="Send a practice reminder to their inbox"
      disabled={actions.nudging != null}
      onClick={() => actions.onNudge(row)}
      className={cn(NUDGE_BTN, className)}
    >
      {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Bell className="size-3.5" aria-hidden />}
      Send nudge
    </button>
  );
}

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 max-xl:self-start">
      <p className={cn('mb-0.5 text-[12px] xl:hidden', MUTED)}>{label}</p>
      {children}
    </div>
  );
}

function Head({ label, info }: { label: string; info: string }) {
  return (
    <span className="flex items-center gap-1">
      {label}
      <OverviewKpiInfoTip title={label} meaning={info} />
    </span>
  );
}

const why = (row: RosterRow, goal: number) => (row.rep?.needs_attention ? reasons(row.rep, goal).join(', ') : undefined);

export function RepList(props: RepViewProps) {
  const { rows, actions, target, goal, phrase, month } = props;
  return (
    <div className={SURFACE}>
      <div className={cn(COLS, HEAD, 'xl:grid')}>
        <span>Rep</span>
        <Head label="Hatch progress" info="Modules passed on the rep's new hire course, or their furthest course if they have none." />
        <Head label="Practice / Real" info={`Average practice score and average real call score ${phrase}. Red is under 50, amber is below ${target}, blue is on target.`} />
        <Head label="Sales MTD" info={`Revenue the rep reported for ${month} against their target.`} />
        <Head label="Top gap" info={`The rep's weakest skill below ${target} ${phrase}, or the main reason they need attention.`} />
        <span className="pr-2 text-right">Action</span>
      </div>
      <ul className={DIVIDER}>
        {rows.map((row) => {
          const { rep, member } = row;
          const s = status(rep);
          const g = gap(row, target, goal);
          return (
            <li key={member.id} className={cn(COLS, ROW)}>
              <div className="col-span-2 flex min-w-0 items-center gap-3 sm:col-span-4 xl:col-span-1">
                <MemberAvatar member={member} tone={s.tone} />
                <div className="min-w-0 flex-1">
                  <Name member={member} />
                  <p className={cn('truncate text-[12.5px]', MUTED)}>
                    {rep?.needs_attention ? <span className="sr-only">{s.label}: {why(row, goal)}. </span> : null}
                    {subtitle(row)}
                  </p>
                </div>
              </div>
              <Cell label="Hatch progress">
                <Ramp rep={rep} />
              </Cell>
              <Cell label="Practice / Real">
                {rep?.practice_score == null && rep?.call_score == null ? (
                  <span className={cn('text-[13px]', MUTED)}>No scores yet</span>
                ) : (
                  <span className="inline-flex items-baseline gap-1.5 text-[14px]">
                    <Score value={rep.practice_score} count={rep.practice_scored} noun="practice session" target={target} />
                    <span aria-hidden className={cn(MUTED, 'opacity-60')}>/</span>
                    <Score value={rep.call_score} count={rep.calls_scored} noun="call" target={target} />
                  </span>
                )}
              </Cell>
              <Cell label="Sales MTD">
                <Sales id={member.id} {...props} />
              </Cell>
              <Cell label="Top gap">
                <p title={g.hint} className={cn('truncate text-[13px]', g.real ? 'text-[color:var(--t1)]' : MUTED)}>
                  {g.text}
                </p>
              </Cell>
              <div className="col-span-2 flex items-center justify-end gap-1 sm:col-span-4 xl:col-span-1">
                <PrimaryAction row={row} actions={actions} className="flex-1 xl:w-[9rem] xl:flex-none" />
                {actions.menu(row)}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Pop({ index, children }: { index: number; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, y: 14, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28, mass: 0.85, delay: Math.min(index, 8) * 0.04 }}
      className="min-w-0"
    >
      {children}
    </motion.li>
  );
}

export function RepGrid({ rows, actions, target, goal }: RepViewProps) {
  return (
    <ul className={GRID}>
      {rows.map((row, i) => {
        const { rep, member } = row;
        const s = status(rep);
        const g = gap(row, target, goal);
        return (
          <Pop key={member.id} index={i}>
            <div className={CARD}>
              <div className="flex items-start justify-between gap-2">
                <MemberAvatar member={member} tone={s.tone} large />
                <Pill tone={s.tone} title={why(row, goal)}>{s.label}</Pill>
              </div>
              <div className="min-w-0">
                <Name member={member} />
                <p className={cn('truncate text-[12.5px]', MUTED)}>{subtitle(row)}</p>
              </div>
              <div className={cn('grid grid-cols-2 divide-x divide-[color:color-mix(in_oklab,var(--t1)_8%,transparent)] rounded-xl py-2.5 text-center', FILL)}>
                <div className="flex flex-col">
                  <span className={cn('text-[12px]', MUTED)}>Practice</span>
                  <Score value={rep?.practice_score} count={rep?.practice_scored} noun="practice session" target={target} className="text-[18px] leading-7" />
                </div>
                <div className="flex flex-col">
                  <span className={cn('text-[12px]', MUTED)}>Real call</span>
                  <Score value={rep?.call_score} count={rep?.calls_scored} noun="call" target={target} className="text-[18px] leading-7" />
                </div>
              </div>
              <div className="flex flex-col gap-3">
                <Ramp rep={rep} wide />
                <p title={g.hint} className={cn('truncate text-[13px]', MUTED)}>
                  Gap: <span className={g.real ? 'font-medium text-[color:var(--t1)]' : undefined}>{g.text}</span>
                </p>
              </div>
              <div className="mt-auto flex items-center gap-1">
                {rep?.needs_attention ? (
                  <PrimaryAction row={row} actions={actions} className="min-w-0 flex-1" />
                ) : (
                  <Link href={repHref(member.id)} className={cn(BTN, 'min-w-0 flex-1')}>
                    View profile
                  </Link>
                )}
                {actions.menu(row)}
              </div>
            </div>
          </Pop>
        );
      })}
    </ul>
  );
}

const joined = (m: TeamMember) =>
  m.joined_at ? new Date(m.joined_at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '–';

export function LeaderView({ members, grid, menu }: { members: TeamMember[]; grid: boolean; menu: (m: TeamMember) => ReactNode }) {
  const buttons = (m: TeamMember, className?: string) => (
    <div className="flex items-center justify-end gap-1">
      <Link href={repHref(m.id)} className={cn(BTN, 'hidden sm:inline-flex', className)}>
        View profile
      </Link>
      {menu(m)}
    </div>
  );
  const who = (m: TeamMember) => (
    <div className="min-w-0">
      <Name member={m} />
      <p className={cn('truncate text-[12.5px]', MUTED)}>{m.email}</p>
    </div>
  );
  if (grid) {
    return (
      <ul className={GRID}>
        {members.map((m, i) => (
          <Pop key={m.id} index={i}>
            <div className={CARD}>
              <div className="flex items-start justify-between gap-2">
                <MemberAvatar member={m} tone={VIOLET} large />
                <Pill tone={VIOLET}>{formatRoleLabel(m.role)}</Pill>
              </div>
              {who(m)}
              <p className={cn('text-[13px]', MUTED)}>Joined {joined(m)}</p>
              <div className="mt-auto">{buttons(m, 'inline-flex flex-1')}</div>
            </div>
          </Pop>
        ))}
      </ul>
    );
  }
  return (
    <div className={SURFACE}>
      <div className={cn(LEADER_COLS, HEAD, 'sm:grid')}>
        <span>Member</span>
        <span>Role</span>
        <span>Joined</span>
        <span className="pr-2 text-right">Action</span>
      </div>
      <ul className={DIVIDER}>
        {members.map((m) => (
          <li key={m.id} className={cn(LEADER_COLS, ROW)}>
            <div className="flex min-w-0 items-center gap-3">
              <MemberAvatar member={m} tone={VIOLET} />
              {who(m)}
            </div>
            <span className="hidden sm:block">
              <Pill tone={VIOLET}>{formatRoleLabel(m.role)}</Pill>
            </span>
            <span className="hidden text-[13px] text-[color:var(--t2)] sm:block">{joined(m)}</span>
            {buttons(m)}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RosterSkeleton({ grid }: { grid: boolean }) {
  const items = [0, 1, 2, 3];
  return (
    <div aria-busy="true" aria-label="Loading members">
      {grid ? (
        <div className={GRID}>
          {items.map((i) => (
            <div key={i} className={cn(SURFACE, 'gap-4 p-4')}>
              <div className="sn-sk size-11 rounded-full" />
              <div className="sn-sk h-4 w-2/3 rounded" />
              <div className="sn-sk h-16 rounded-xl" />
              <div className="sn-sk h-8 rounded-lg" />
            </div>
          ))}
        </div>
      ) : (
        <div className={cn(SURFACE, DIVIDER)}>
          <div className={cn('h-9', FILL)} />
          {items.map((i) => (
            <div key={i} className="flex items-center gap-3 px-5 py-3.5">
              <div className="sn-sk size-10 rounded-full" />
              <div className="sn-sk h-4 w-40 rounded" />
              <div className="sn-sk ml-auto h-8 w-28 rounded-lg" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export const REVOKE_BTN = cn(QUIET_BTN, RED_TEXT, 'hover:bg-[color:var(--rt)]');
