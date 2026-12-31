'use client';

import { useId, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Pencil } from 'lucide-react';
import { FOCUS_RING, InlineError, PRIMARY_BTN, QUIET_BTN, scoreTone, skillLook } from '@/components/overview/huddleUi';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { plural } from '@/components/workspace/AdminOverviewKpis';
import { OVERVIEW_KPI_TILE_SURFACE } from '@/components/workspace/OverviewWeekGlanceKpi';
import { repAnalyticsHref } from '@/features/analytics/rep/repAnalyticsNav';
import { REP_HOME_PROGRAMS_PATH } from '@/features/home/repHomeProgramsConstants';
import { useOverviewKpis, useSetWeeklyGoal, type RepOverviewKpis } from '@/features/home/useOverviewKpis';
import { skillPracticeHref } from '@/features/training/skillFilter';
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay';
import { cn, noHyphens } from '@/lib/utils';

const PRACTICE = '/training#training-hub-practice';
const SHELL = cn(OVERVIEW_KPI_TILE_SURFACE, 'relative flex h-full min-h-[172px] min-w-0 flex-col gap-3 p-4');
const GRID = 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4';
const CAPTION = 'text-[12px] leading-snug text-[color:var(--t2)] tabular-nums';
const GREEN_TEXT = 'text-[color:color-mix(in_oklab,var(--g)_80%,var(--t1))]';
const ABOVE = 'relative z-10';

type Card = {
  title: string;
  href: string;
  go: string;
  value: number | null;
  suffix?: string;
  aside?: ReactNode;
  body?: ReactNode;
  footer?: ReactNode;
};

function Cta({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={cn(QUIET_BTN, ABOVE, 'h-7 self-start px-2.5 text-[12px]')}>
      {children}
    </Link>
  );
}

function Sparkline({ points }: { points: RepOverviewKpis['sparkline_points'] }) {
  return (
    <div
      role="img"
      aria-label={`Last ${plural(points.length, 'score')}: ${points.map((p) => p.score).join(', ')}`}
      className="flex h-8 items-end gap-1"
    >
      {points.map((p, i) => (
        <span
          key={`${p.at}-${i}`}
          title={`${p.score} on ${new Date(p.at).toLocaleDateString()}`}
          className={cn(
            'w-2 rounded-[2px]',
            i === points.length - 1 ? 'bg-[color:var(--blue)]' : 'bg-[color:color-mix(in_oklab,var(--blue)_30%,var(--s1))]',
          )}
          style={{ height: `${Math.max(8, p.score)}%` }}
        />
      ))}
    </div>
  );
}

function Segments({ done, goal }: { done: number; goal: number }) {
  // Any progress lights a segment; the fifth waits for the full goal.
  const filled = done >= goal ? 5 : done ? Math.min(4, Math.max(1, Math.round((done / goal) * 5))) : 0;
  return (
    <div
      role="progressbar"
      aria-label="Weekly practice goal"
      aria-valuemin={0}
      aria-valuemax={goal}
      aria-valuenow={Math.min(done, goal)}
      className="flex gap-1"
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className={cn(
            'h-1.5 flex-1 rounded-full transition-colors',
            i >= filled ? 'bg-[color:var(--s4)]' : done >= goal ? 'bg-[color:var(--g)]' : 'bg-[color:var(--blue)]',
          )}
        />
      ))}
    </div>
  );
}

function GoalEditor({ goal }: { goal: number | null }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const save = useSetWeeklyGoal(() => setOpen(false));
  const n = Number(draft);
  const valid = Number.isInteger(n) && n >= 1 && n <= 100;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid && !save.isPending) save.mutate(n);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setDraft(goal ? String(goal) : '');
        save.reset();
      }}
    >
      <PopoverTrigger asChild>
        {goal ? (
          <button
            type="button"
            aria-label="Edit weekly goal"
            title="Edit weekly goal"
            className={cn(ABOVE, FOCUS_RING, 'inline-flex size-6 items-center justify-center rounded-md text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]')}
          >
            <Pencil className="size-3.5" aria-hidden />
          </button>
        ) : (
          <button type="button" className={cn(QUIET_BTN, ABOVE, 'h-7 self-start px-2.5 text-[12px]')}>
            Set weekly goal
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="rep-kpi-theme w-64 p-3">
        <form onSubmit={submit} className="flex flex-col gap-2.5">
          <label htmlFor={id} className="text-[13px] font-medium text-[color:var(--t1)]">
            Scored sessions per week
          </label>
          <div className="flex gap-2">
            <input
              id={id}
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              required
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className={cn(FOCUS_RING, 'h-8 min-w-0 flex-1 rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-2.5 text-[13px] tabular-nums text-[color:var(--t1)]')}
            />
            <button type="submit" className={PRIMARY_BTN} disabled={!valid || save.isPending}>
              {save.isPending ? 'Saving…' : 'Save'}
            </button>
          </div>
          {save.error ? <InlineError message={save.error.message} /> : null}
        </form>
      </PopoverContent>
    </Popover>
  );
}

function buildCards(k: RepOverviewKpis): Card[] {
  const days = `prior ${k.window_days} days`;
  const delta = k.delta_vs_prior;
  const DeltaIcon = delta != null && delta < 0 ? ArrowDownRight : ArrowUpRight;
  const hasScore = k.practice_score != null;

  const goal = k.weekly_goal;
  const done = k.weekly_completed;
  const left = goal ? Math.max(0, goal - done) : 0;

  const skill = k.weakest_skill_key;
  const skillScore = k.weakest_skill_score;
  const hasSkill = skill != null && skillScore != null;

  const total = k.training_total;
  const pct = total ? Math.round((k.training_completed / total) * 100) : 0;

  return [
    {
      title: 'Practice Score',
      href: repAnalyticsHref('training-calls'),
      go: 'Open analytics',
      value: k.practice_score,
      suffix: hasScore ? '/ 100' : undefined,
      aside: hasScore && k.sparkline_points.length ? <Sparkline points={k.sparkline_points} /> : null,
      body: !hasScore ? (
        <p className={CAPTION}>
          {k.sparkline_points.length ? `No scored sessions in the last ${k.window_days} days` : 'No scored sessions yet'}
        </p>
      ) : delta == null ? (
        <p className={CAPTION}>No scores in the {days} to compare</p>
      ) : (
        <p className={CAPTION}>
          <span
            className={cn(
              'inline-flex items-center gap-0.5 font-medium',
              delta > 0 && GREEN_TEXT,
              delta < 0 && 'text-[color:var(--r)]',
            )}
          >
            {delta ? <DeltaIcon className="size-3.5" aria-hidden /> : null}
            {delta > 0 ? '+' : ''}
            {delta}
          </span>{' '}
          vs {days}
        </p>
      ),
      footer: hasScore ? (
        <p className={cn(CAPTION, 'text-[color:var(--t3)]')}>{plural(k.practice_sessions, 'scored session')}</p>
      ) : (
        <Cta href={PRACTICE}>Start practice</Cta>
      ),
    },
    {
      title: 'Weekly Practice Goal',
      href: '/hatch/learn/history',
      go: 'Open practice history',
      value: done,
      suffix: goal ? `of ${goal}` : done === 1 ? 'session' : 'sessions',
      aside: goal ? <GoalEditor goal={goal} /> : null,
      body: goal ? (
        <>
          <Segments done={done} goal={goal} />
          <p className={cn(CAPTION, !left && GREEN_TEXT)}>
            {left ? `${plural(left, 'session')} remaining` : 'Weekly goal met'}
          </p>
        </>
      ) : (
        <p className={CAPTION}>No weekly goal set</p>
      ),
      footer: !goal ? <GoalEditor goal={null} /> : !done ? <Cta href={PRACTICE}>Start practice</Cta> : null,
    },
    {
      title: 'Current Focus',
      href: hasSkill ? skillPracticeHref(skill) : PRACTICE,
      go: hasSkill ? `Practice ${k.weakest_skill}` : 'Open role play',
      value: hasSkill ? skillScore : null,
      suffix: hasSkill ? '/ 100' : undefined,
      aside: hasSkill ? (
        <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', scoreTone(skillScore).pill)}>
          {scoreTone(skillScore).label}
        </span>
      ) : null,
      body: hasSkill ? (
        <>
          <p title={k.weakest_skill ?? undefined} className="text-[13px] font-medium leading-snug text-[color:var(--t1)]">
            {skillLook(skill).label}
          </p>
          {k.focus_tip ? (
            <p className={CAPTION}>{noHyphens(k.focus_tip)}</p>
          ) : k.focus_tip_pending ? (
            <p className={cn(CAPTION, 'text-[color:var(--t3)]')} role="status">
              Preparing your coaching tip…
            </p>
          ) : (
            <p className={cn(CAPTION, 'text-[color:var(--t3)]')}>Coaching tip unavailable right now</p>
          )}
        </>
      ) : (
        <p className={CAPTION}>No recent skill scores from practice or calls</p>
      ),
      footer: hasSkill ? null : <Cta href="/training/analyze">{k.sparkline_points.length ? 'Analyze a call' : 'Log first call'}</Cta>,
    },
    {
      title: 'Training Progress',
      href: REP_HOME_PROGRAMS_PATH,
      go: 'Open courses',
      value: total ? k.training_completed : null,
      suffix: total ? `/ ${total}` : undefined,
      aside: total ? <span className={cn(CAPTION, 'font-medium')}>{pct}%</span> : null,
      body: total ? (
        <div
          role="progressbar"
          aria-label="Training progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s4)]"
        >
          <div
            className={cn('h-full rounded-full transition-[width] duration-500', pct >= 100 ? 'bg-[color:var(--g)]' : 'bg-[color:var(--blue)]')}
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : (
        <p className={CAPTION}>No active course assigned</p>
      ),
      footer: total ? (
        <p title={formatLibraryCourseTitle(k.active_course_name)} className={cn(CAPTION, 'truncate')}>
          {formatLibraryCourseTitle(k.active_course_name)}
        </p>
      ) : (
        <Cta href={REP_HOME_PROGRAMS_PATH}>Browse courses</Cta>
      ),
    },
  ];
}

function KpiCard({ card, index }: { card: Card; index: number }) {
  const reduce = useReducedMotion();
  const bodyId = useId();
  return (
    <motion.article
      initial={reduce ? false : { opacity: 0, y: 14, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28, mass: 0.85, delay: index * 0.05 }}
      className={cn(
        SHELL,
        'group transition-[box-shadow,border-color] hover:border-[color:var(--bb)] hover:shadow-[0_4px_14px_rgba(16,24,40,0.08)] has-[>a:focus-visible]:ring-2 has-[>a:focus-visible]:ring-[color:var(--blue)]',
      )}
    >
      {/* Covers the card so inner controls can sit above it without nesting links. */}
      <Link
        href={card.href}
        aria-label={`${card.title}: ${card.value ?? 'no data'} ${card.suffix ?? ''}. ${card.go}`}
        aria-describedby={bodyId}
        className="absolute inset-0 rounded-[12px] focus-visible:outline-none"
      />
      <div className="flex items-center justify-between gap-2">
        <h3 className="truncate text-[13px] font-normal leading-snug text-[color:var(--t2)]">{card.title}</h3>
        <ArrowRight
          className="size-3.5 shrink-0 text-[color:var(--t3)] transition-transform group-hover:translate-x-0.5 group-hover:text-[color:var(--blue)]"
          aria-hidden
        />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <p className="flex items-baseline gap-1.5 tabular-nums">
          <span className="text-[26px] font-medium leading-none tracking-[-0.02em] text-[color:var(--t1)]">
            {card.value ?? '—'}
          </span>
          {card.suffix ? <span className="text-[13px] leading-none text-[color:var(--t3)]">{card.suffix}</span> : null}
        </p>
        {card.aside}
      </div>
      <div id={bodyId} className="flex flex-col gap-2">
        {card.body}
      </div>
      {card.footer ? <div className="mt-auto flex min-w-0 flex-col">{card.footer}</div> : null}
    </motion.article>
  );
}

export function RepOverviewKpiRow({ className }: { className?: string }) {
  const { data, error, isError, isFetching, refetch } = useOverviewKpis('7d');
  const updated = data?.last_updated_at ? new Date(data.last_updated_at) : null;

  return (
    <section aria-label="This week at a glance" className={cn('rep-kpi-theme flex min-w-0 flex-col gap-2.5', className)}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <p className="text-[13px] font-medium text-[color:var(--t2)]">This week at a glance</p>
        {updated ? (
          <p className="text-[12px] tabular-nums text-[color:var(--t3)]">
            Latest activity{' '}
            <time dateTime={updated.toISOString()}>
              {updated.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
            </time>
          </p>
        ) : null}
      </div>

      {isError ? (
        <InlineError
          message={`Couldn't ${data ? 'refresh' : 'load'} your stats: ${error.message}`}
          onRetry={isFetching ? undefined : () => void refetch()}
        />
      ) : null}

      {data ? (
        <div className={GRID}>
          {buildCards(data).map((card, i) => (
            <KpiCard key={card.title} card={card} index={i} />
          ))}
        </div>
      ) : isError ? null : (
        <div className={GRID} aria-busy="true" aria-label="Loading your stats">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={cn(SHELL, 'justify-between')}>
              <span className="sn-skeleton-shimmer h-3.5 w-28 rounded" />
              <span className="sn-skeleton-shimmer h-7 w-20 rounded" />
              <span className="sn-skeleton-shimmer h-1.5 w-full rounded-full" />
              <span className="sn-skeleton-shimmer h-3 w-32 rounded" />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
