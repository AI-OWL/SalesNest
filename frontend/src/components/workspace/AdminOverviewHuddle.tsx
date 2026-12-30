'use client';

import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Car, Check, Loader2, Mic, type LucideIcon } from 'lucide-react';
import { Toast, useToast } from '@/app/(shell)/settings/settings-sections';
import { ScrollPop } from '@/components/ui/scroll-pop';
import {
  OVERVIEW_PILL,
  plural,
  type OverviewKpis,
  type useOverviewKpis,
} from '@/components/workspace/AdminOverviewKpis';
import { OverviewKpiInfoTip } from '@/components/workspace/OverviewWeekGlanceKpi';
import { postAdminTrainingScenario, postHatchCourseEnroll } from '@/features/hatch-admin/api';
import { REP_CARD_SURFACE } from '@/features/home/RepOverviewCardShell';
import { dispatchHatchEnrollmentsChanged } from '@/features/home/repHomeEnrollmentInvalidation';
import { libraryCreateGenericHref } from '@/lib/library/courseCreateEntry';
import { cn } from '@/lib/utils';

const LOW_SCORE = 65;
const MAX_ASSIGNEES = 200; // limit on the existing assign endpoints

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2';
const BTN = cn(
  'inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3.5 text-sn-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60',
  FOCUS_RING,
);
const PRIMARY_BTN = cn(BTN, 'bg-[color:var(--blue)] text-white enabled:hover:bg-[color:var(--blue-h)]');
const OUTLINE_BTN = cn(
  BTN,
  'border border-[color:var(--blue)] text-[color:var(--blue)] hover:bg-[color:var(--bt)]',
);
const TEXT_LINK = cn(
  'inline-flex items-center gap-1 rounded text-sn-sm font-medium text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)]',
  FOCUS_RING,
);
const EDGE = 'border-[color:color-mix(in_oklab,var(--t1)_10%,transparent)]';

type Query = ReturnType<typeof useOverviewKpis>;

function Card({
  title,
  tip,
  subtitle,
  query,
  skeleton,
  footer,
  children,
}: {
  title: string;
  tip: string;
  subtitle: string;
  query: Query;
  skeleton: ReactNode;
  footer?: ReactNode;
  children: (data: OverviewKpis) => ReactNode;
}) {
  return (
    <section aria-label={title} className={cn(REP_CARD_SURFACE, 'flex h-full flex-col')}>
      <div className="p-4 pb-3 sm:p-5 sm:pb-4">
        <div className="flex items-center gap-1.5">
          <h3 className="text-sn-lg font-semibold text-[color:var(--t1)]">{title}</h3>
          <OverviewKpiInfoTip title={title} meaning={tip} />
        </div>
        <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">{subtitle}</p>
      </div>
      <div className="flex flex-1 flex-col px-4 pb-4 sm:px-5 sm:pb-5">
        {query.data ? (
          children(query.data)
        ) : query.isError ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
            <p className="text-sn-sm text-[color:var(--t2)]">Couldn&apos;t load this section.</p>
            <button type="button" className={OUTLINE_BTN} onClick={() => void query.refetch()}>
              Retry
            </button>
          </div>
        ) : (
          <div aria-busy="true" aria-label={`Loading ${title}`}>
            {skeleton}
          </div>
        )}
      </div>
      {footer ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--line2)] px-4 py-3 sm:px-5">
          {footer}
        </div>
      ) : null}
    </section>
  );
}

function SkillBars({ focus }: { focus: OverviewKpis['skill_focus'] }) {
  const reduceMotion = useReducedMotion();
  // Skills arrive weakest first, unscored last.
  const weakest = focus.skills[0];
  const hasScores = weakest?.score != null;

  return (
    <>
      <ul className="flex flex-1 flex-col justify-between gap-4">
        {focus.skills.map((skill, i) => {
          const score = skill.score ?? 0;
          const coachFirst = i === 0 && hasScores && score < focus.target;
          return (
            <li
              key={skill.key}
              title={`From ${plural(skill.samples, 'scored session')} in the last ${focus.window_days} days`}
            >
              <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sn-sm">
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-medium text-[color:var(--t1)]">
                  {skill.label}
                  {coachFirst ? (
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                        score < LOW_SCORE ? OVERVIEW_PILL.amber : OVERVIEW_PILL.blue,
                      )}
                    >
                      Coach first
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 tabular-nums text-[color:var(--t3)]">
                  <span className="font-semibold text-[color:var(--t1)]">{score}</span> / 100
                </span>
              </div>
              <div
                role="meter"
                aria-label={skill.label}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={score}
                className="relative h-2 rounded-full bg-[color:var(--s4)]"
              >
                <motion.div
                  className={cn(
                    'h-full rounded-full',
                    score < LOW_SCORE
                      ? 'bg-[color:var(--a)]'
                      : score < focus.target
                        ? 'bg-[color:var(--t3)]'
                        : 'bg-[color:var(--blue)]',
                  )}
                  initial={reduceMotion ? false : { width: 0 }}
                  animate={{ width: `${score}%` }}
                  transition={{ duration: 0.42, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}
                />
                <span
                  aria-hidden
                  className="absolute -inset-y-1 border-l border-dashed border-[color:var(--t2)] opacity-60"
                  style={{ left: `${focus.target}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      {hasScores ? null : (
        <p className="mt-4 text-sn-xs leading-snug text-[color:var(--t2)]">
          0 scored sessions in the last {focus.window_days} days. Assign today&apos;s drill to start
          filling these in.
        </p>
      )}
    </>
  );
}

function ActionCard({
  icon: Icon,
  title,
  children,
  action,
  note,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  action: ReactNode;
  note?: string;
}) {
  return (
    <div className={cn('flex flex-1 flex-col gap-3 rounded-[10px] border p-4', EDGE)}>
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[color:var(--bt)] text-[color:var(--blue)]">
          <Icon className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <h4 className="text-sn-base font-semibold text-[color:var(--t1)]">{title}</h4>
          <p className="mt-1 text-sn-sm leading-snug text-[color:var(--t2)]">{children}</p>
        </div>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 sm:pl-12">
        {action}
        {note ? <span className="text-sn-xs text-[color:var(--t3)]">{note}</span> : null}
      </div>
    </div>
  );
}

function Done({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-9 items-center gap-1.5 text-sn-sm font-medium text-[color:var(--t2)]">
      <Check className="size-4 text-[color:var(--blue)]" aria-hidden />
      {children}
    </span>
  );
}

function AssignButton({
  label,
  className,
  disabled,
  assign,
  onDone,
  onError,
}: {
  label: string;
  className: string;
  disabled?: boolean;
  assign: () => Promise<number>;
  onDone: (count: number) => void;
  onError: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: assign,
    onSuccess: async (count) => {
      if (count > 0) onDone(count);
      else onError("Couldn't assign this to any reps. Check your team and try again.");
      void queryClient.invalidateQueries({ queryKey: ['work-board-items-admin'] });
      // Stay pending until fresh data lands, so a second click can't assign twice.
      await queryClient.invalidateQueries({ queryKey: ['admin-overview-kpis'] });
    },
    onError: (err: Error) => onError(err.message || "Couldn't assign. Try again."),
  });
  return (
    <button
      type="button"
      className={className}
      disabled={disabled || mutation.isPending}
      onClick={() => mutation.mutate()}
    >
      {mutation.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {mutation.isPending ? 'Assigning…' : label}
    </button>
  );
}

function HuddleActions({
  data,
  notify,
}: {
  data: OverviewKpis;
  notify: (message: string, type?: 'success' | 'error') => void;
}) {
  const { drill, spotlight } = data;
  const total = data.floor_ready.total;
  const drillIds = drill.assignee_ids.slice(0, MAX_ASSIGNEES);
  const spotIds = spotlight?.assignee_ids.slice(0, MAX_ASSIGNEES) ?? [];
  const handlers = {
    onDone: (n: number) => notify(`Assigned to ${plural(n, 'rep')}`),
    onError: (message: string) => notify(message, 'error'),
  };
  const targeted = data.skill_focus.skills.some(
    (s) => (s.key === 'payment' || s.key === 'trade_in') && s.score != null,
  );

  return (
    <div className="flex flex-1 flex-col gap-3">
      <ActionCard
        icon={Mic}
        title="Today's 5-Min Objection Drill"
        note={
          total === 0
            ? 'Add reps to this team first'
            : drillIds.length
              ? `Sends a roleplay to ${plural(drillIds.length, 'rep')}`
              : undefined
        }
        action={
          total > 0 && !drillIds.length ? (
            <Done>Assigned to all reps today</Done>
          ) : (
            <AssignButton
              {...handlers}
              label="Assign to all reps"
              className={PRIMARY_BTN}
              disabled={!drillIds.length}
              assign={async () => {
                const res = await postAdminTrainingScenario({
                  confirmed_scenario: {
                    title: drill.scenario_title,
                    description: `5-minute objection drill: ${drill.title}.`,
                    persona_name: 'Customer', // placeholder; the API picks a fresh name
                    practice_prompt: drill.prompt,
                    objection_patterns: drill.objections,
                  },
                  assignee_ids: drillIds,
                });
                if (res.error || !res.data) throw new Error(res.error || "Couldn't assign the drill.");
                return res.data.scenario.assignees.length;
              }}
            />
          )
        }
      >
        <span className="font-medium text-[color:var(--t1)]">{drill.title}</span>{' '}
        <span className="tabular-nums">
          ({targeted ? 'lowest objection score' : 'team objection score'}: {drill.score ?? 0}/100)
        </span>
      </ActionCard>

      <ActionCard
        icon={Car}
        title="New Inventory Spotlight"
        note={spotIds.length ? `Enrolls ${plural(spotIds.length, 'rep')} in this course` : undefined}
        action={
          !spotlight ? (
            <Link href={libraryCreateGenericHref()} className={OUTLINE_BTN}>
              Create a walkaround course
            </Link>
          ) : (
            <>
              {spotIds.length ? (
                <AssignButton
                  {...handlers}
                  label="Assign walkaround"
                  className={OUTLINE_BTN}
                  assign={async () => {
                    const res = await postHatchCourseEnroll(spotlight.course_id, spotIds);
                    if (res.error || !res.data) {
                      throw new Error(res.error || "Couldn't assign the walkaround.");
                    }
                    const n = res.data.results.filter(
                      (r) => r.outcome === 'enrolled' || r.outcome === 'reactivated',
                    ).length;
                    if (n) dispatchHatchEnrollmentsChanged();
                    return n;
                  }}
                />
              ) : spotlight.total > 0 ? (
                <Done>
                  {spotlight.completed === spotlight.total ? 'All reps completed' : 'Assigned to all reps'}
                </Done>
              ) : null}
              <Link href={`/library/courses/${encodeURIComponent(spotlight.course_id)}`} className={TEXT_LINK}>
                View course
              </Link>
            </>
          )
        }
      >
        {spotlight ? (
          <>
            <span className="font-medium text-[color:var(--t1)]">{spotlight.title}</span> —{' '}
            <span className="tabular-nums">
              {spotlight.completed}/{spotlight.total} reps completed walkaround check.
            </span>
          </>
        ) : (
          'Your newest course with a walkaround module will show up here.'
        )}
      </ActionCard>
    </div>
  );
}

export function AdminOverviewHuddle({ query }: { query: Query }) {
  const { toast, show } = useToast();
  const target = query.data?.skill_focus.target ?? 80;

  return (
    <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <ScrollPop delayMs={0} className="flex min-h-0 min-w-0 flex-col">
        <Card
          title="Where to focus training"
          tip="Team average skill scores from the last 14 days of scored voice practice and real calls. Target is 80/100."
          subtitle={`Team skill scores over the last 14 days vs. the ${target}/100 target`}
          query={query}
          skeleton={
            <div className="flex flex-col gap-5">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="flex flex-col gap-2">
                  <div className="sn-sk h-3.5 w-1/2 rounded" />
                  <div className="sn-sk h-2 rounded-full" />
                </div>
              ))}
            </div>
          }
          footer={
            <>
              <Link href="/analytics?section=team&teamTab=skills" className={TEXT_LINK}>
                Open skill analytics
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
              <span className="inline-flex items-center gap-1.5 text-sn-xs text-[color:var(--t3)]">
                <span aria-hidden className="h-3 border-l border-dashed border-[color:var(--t2)] opacity-60" />
                Target {target}
              </span>
            </>
          }
        >
          {(data) => <SkillBars focus={data.skill_focus} />}
        </Card>
      </ScrollPop>
      <ScrollPop delayMs={60} className="flex min-h-0 min-w-0 flex-col">
        <Card
          title="Morning huddle & quick actions"
          tip="One-click drills and inventory spotlights ready to launch in your daily floor huddle."
          subtitle="Ready for your 10-minute morning meeting"
          query={query}
          skeleton={
            <div className="flex flex-col gap-3">
              <div className="sn-sk h-32 rounded-[10px]" />
              <div className="sn-sk h-32 rounded-[10px]" />
            </div>
          }
        >
          {(data) => <HuddleActions data={data} notify={show} />}
        </Card>
      </ScrollPop>
      {query.data
        ? createPortal(
            <div role="status" aria-live="polite">
              <Toast toast={toast} />
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
