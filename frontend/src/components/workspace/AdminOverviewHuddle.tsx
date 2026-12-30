'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { FOCUS_RING, QUIET_BTN } from '@/components/overview/huddleUi';
import { MorningHuddleCard } from '@/components/overview/MorningHuddleCard';
import {
  OVERVIEW_PILL,
  plural,
  type OverviewKpis,
  type useOverviewKpis,
} from '@/components/workspace/AdminOverviewKpis';
import { OverviewKpiInfoTip } from '@/components/workspace/OverviewWeekGlanceKpi';
import { REP_CARD_SURFACE } from '@/features/home/RepOverviewCardShell';
import { cn } from '@/lib/utils';

const LOW_SCORE = 65;

const TEXT_LINK = cn(
  'inline-flex items-center gap-1 rounded text-sn-sm font-medium text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)]',
  FOCUS_RING,
);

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
        <div className="text-sn-lg">
          <h3 className="inline font-semibold text-[color:var(--t1)]">{title}</h3>
          <span className="ml-1.5 inline-flex align-[-1px]">
            <OverviewKpiInfoTip title={title} meaning={tip} />
          </span>
        </div>
        <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">{subtitle}</p>
      </div>
      <div className="flex flex-1 flex-col px-4 pb-4 sm:px-5 sm:pb-5">
        {query.data ? (
          children(query.data)
        ) : query.isError ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
            <p className="text-sn-sm text-[color:var(--t2)]">Couldn&apos;t load this section.</p>
            <button type="button" className={QUIET_BTN} onClick={() => void query.refetch()}>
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

export function AdminOverviewHuddle({ query, teamId }: { query: Query; teamId: string | null }) {
  const target = query.data?.skill_focus.target ?? 80;

  return (
    <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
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
      <MorningHuddleCard key={teamId ?? 'all'} teamId={teamId} />
    </div>
  );
}
