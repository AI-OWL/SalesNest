'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import { Info } from 'lucide-react';
import { REP_CARD_SURFACE } from '@/features/home/RepOverviewCardShell';
import { getWeakestSkill } from '@/features/home/homeDashboardInsights';
import { authFetch } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
import type { SkillRadarData, SkillSnapshot } from '@/components/analytics/SkillRadar';
import { repAnalyticsQueryKey, repAnalyticsUrl } from '@/features/analytics/rep/repAnalyticsFetch';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { cn } from '@/lib/utils';

const CARD_PAD = 'p-4 sm:p-5';

const OUTLINE_BTN =
  'inline-flex items-center justify-center rounded-xl border border-[color:var(--blue)] px-3.5 py-2 text-sn-sm font-bold text-[color:var(--blue)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_8%,transparent)]';

const SKILL_KEYS = [
  'empathy',
  'confidence',
  'objection_handling',
  'clarity',
  'pacing',
  'active_listening',
  'closing',
  'rapport',
] as const;

const LABELS: Record<(typeof SKILL_KEYS)[number], string> = {
  empathy: 'Empathy',
  confidence: 'Confidence',
  objection_handling: 'Objection handling',
  clarity: 'Clarity',
  pacing: 'Pacing',
  active_listening: 'Active listening',
  closing: 'Closing',
  rapport: 'Rapport',
};

function skillRows(snap: SkillSnapshot | null | undefined) {
  if (!snap) return [];
  return SKILL_KEYS.map((key) => {
    const raw = snap[key];
    if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
    return { name: LABELS[key], score: Math.round(raw) };
  })
    .filter((row): row is { name: string; score: number } => Boolean(row))
    .sort((a, b) => b.score - a.score);
}

/** Personal skill bars — mirrors admin “Where to focus training” with rep radar data. */
export function RepSkillFocusCard({
  dateRange,
  className,
}: {
  dateRange: AnalyticsDateRange;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  const userId = useAuthStore((s) => s.user?.id);

  const skillQuery = useQuery({
    queryKey: repAnalyticsQueryKey('skill-radar', userId, dateRange),
    queryFn: async () => {
      const r = await authFetch<SkillRadarData>(repAnalyticsUrl('/api/analytics/skill-radar', dateRange));
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(userId),
    staleTime: 60_000,
  });

  const skills = useMemo(() => skillRows(skillQuery.data?.current ?? null), [skillQuery.data]);
  const weakest = useMemo(() => getWeakestSkill(skillQuery.data?.current ?? null), [skillQuery.data]);
  const lowest = skills.length ? skills[skills.length - 1]! : null;

  return (
    <section className={cn(REP_CARD_SURFACE, 'flex h-full flex-col', className)} aria-label="Where to focus">
      <div className={cn(CARD_PAD, 'pb-3')}>
        <h3 className="text-sn-lg font-semibold text-[color:var(--t1)]">Where to focus</h3>
        <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">
          Your averages from recent scored practice
        </p>
      </div>

      <div className={cn('flex flex-1 flex-col gap-3.5', CARD_PAD, 'pt-0')}>
        {skillQuery.isPending ? (
          <div className="space-y-3" aria-busy>
            <div className="h-16 sn-sk rounded-lg" />
            <div className="h-8 sn-sk rounded-md" />
            <div className="h-8 sn-sk rounded-md" />
          </div>
        ) : skills.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-center">
            <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Not enough scored practice yet</p>
            <p className="max-w-[32ch] text-sn-xs leading-snug text-[color:var(--t2)]">
              After a few scored sessions, you’ll see which skills to practice first.
            </p>
            <Link href="/training#training-hub-practice" className={cn(OUTLINE_BTN, 'mt-2')}>
              Start practice
            </Link>
          </div>
        ) : (
          <>
            <div className="flex h-16 items-end gap-1.5" aria-hidden>
              {skills.map((skill, i) => {
                const isLowest = lowest?.name === skill.name;
                const h = Math.max(10, Math.min(100, skill.score));
                return (
                  <motion.div
                    key={skill.name}
                    className={cn(
                      'min-w-0 flex-1 rounded-t-md',
                      isLowest
                        ? 'bg-[color:color-mix(in_oklab,var(--a)_70%,var(--s3))]'
                        : 'bg-[color:color-mix(in_oklab,var(--blue)_55%,var(--s3))]',
                    )}
                    initial={reduceMotion ? { height: `${h}%` } : { height: 0 }}
                    animate={{ height: `${h}%` }}
                    transition={{
                      duration: 0.85,
                      delay: reduceMotion ? 0 : 0.2 + i * 0.05,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    title={`${skill.name}: ${skill.score}`}
                  />
                );
              })}
            </div>
            <ul className="flex flex-col gap-1.5">
              {skills.slice(0, 5).map((skill) => {
                const isLowest = lowest?.name === skill.name;
                return (
                  <li key={skill.name} className="flex items-center justify-between gap-3 text-sn-sm">
                    <span
                      className={cn(
                        'min-w-0 truncate font-medium',
                        isLowest ? 'text-[color:var(--a)]' : 'text-[color:var(--t1)]',
                      )}
                    >
                      {skill.name}
                      {isLowest ? (
                        <span className="ml-1.5 text-sn-xs font-normal text-[color:var(--a)]">
                          · practice first
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 tabular-nums font-semibold text-[color:var(--t1)]">
                      {skill.score}
                    </span>
                  </li>
                );
              })}
            </ul>
            {weakest ? (
              <p className="flex items-start gap-1.5 text-sn-xs leading-snug text-[color:var(--t2)]">
                <Info className="mt-0.5 size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
                Lowest skill right now: {weakest.label}. A short role play here closes the gap fastest.
              </p>
            ) : null}
            <Link
              href="/analytics"
              className={cn(OUTLINE_BTN, 'mt-1 w-fit self-start')}
            >
              Open your analytics
            </Link>
          </>
        )}
      </div>
    </section>
  );
}
