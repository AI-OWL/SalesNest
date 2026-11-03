'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { ArrowRight, ChevronRight, Mic2 } from 'lucide-react';
import {
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
} from 'recharts';
import { EmptyPanel, IconWell } from '@/components/analytics/analyticsUi';
import { useChartMotion } from '@/components/analytics/ui/chartMotion';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import { scoreTextTone } from './RepAnalyticsCards';
import {
  REP_ANALYTICS_CARD_SURFACE,
  REP_ANALYTICS_INSET_CARD_CLASS,
  REP_ANALYTICS_OUTLINE_BTN_CLASS,
  REP_ANALYTICS_PRIMARY_BTN_CLASS,
  repAnalyticsUi,
} from './repAnalyticsUi';
import { RepVoiceExamplePlayer } from './RepVoiceExamplePlayer';
import {
  buildCategoryFocusPlan,
  buildVoicePriorities,
  categoryCoaching,
  categorySkillAverage,
  countByRepStatus,
  gapToBenchmark,
  paramOnCallMeaning,
  repStatus,
  repStatusLabel,
  SKILL_BENCHMARK,
  type DeliveryParamLike,
  type RepStatus,
  type VoicePriorityCard,
  wpmInsight,
} from './repVoiceDeliveryCoaching';
import type { CallProfileData } from './RepVoiceAnalytics';

export type DeliveryParam = DeliveryParamLike & {
  category: string;
  categoryTitle: string;
  track: 'skill' | 'style';
  captures: string;
};

const EMPTY_SCORE = 'n/a';

function statusFill(status: DeliveryParam['status']): string {
  if (status === 'flag') return 'var(--r)';
  if (status === 'watch') return 'var(--a)';
  if (status === 'good') return 'var(--g)';
  return 'var(--blue)';
}

function statusDotClass(status: RepStatus): string {
  if (status === 'priority') return 'bg-[color:var(--a)]';
  if (status === 'tune') return 'bg-[color:var(--a)]/70';
  if (status === 'strength') return 'bg-[color:var(--g)]';
  return 'bg-[color:var(--t2)]/50';
}

function formatValue(param: DeliveryParam): string {
  if (param.value == null) return EMPTY_SCORE;
  if (param.valueKind === 'wpm') return `${Math.round(param.value)} wpm`;
  if (param.valueKind === 'count') return `${Math.round(param.value * 10) / 10}`;
  return `${Math.round(param.value)}`;
}

function MetricDataRow({ param, isLast }: { param: DeliveryParam; isLast?: boolean }) {
  const status = repStatus(param);
  const pct =
    param.valueKind === 'score' && param.value != null
      ? Math.max(0, Math.min(100, param.value))
      : null;
  const gap = param.valueKind === 'score' ? gapToBenchmark(param.value) : null;
  const wpm = param.valueKind === 'wpm' ? wpmInsight(param.value) : null;

  return (
    <div
      className={cn(
        'grid grid-cols-[auto_1fr_auto] gap-x-4 gap-y-3 py-4 sm:grid-cols-[auto_1fr_minmax(7rem,auto)_minmax(5.5rem,auto)] sm:items-center',
        !isLast && 'border-b border-[color:var(--line2)]',
      )}
    >
      <span
        className={cn('mt-1.5 size-2 shrink-0 rounded-full sm:mt-0', statusDotClass(status))}
        title={repStatusLabel(status)}
        aria-hidden
      />
      <div className="min-w-0 col-span-2 sm:col-span-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{param.label}</p>
          <span className="text-sn-xs text-[color:var(--t3)]">
            {param.track === 'style' ? 'Style signal' : repStatusLabel(status)}
          </span>
        </div>
        <p className="mt-1 text-sn-xs leading-relaxed text-[color:var(--t2)]">{paramOnCallMeaning(param)}</p>
        {wpm ? (
          <p className="mt-1.5 text-sn-xs text-[color:var(--t2)]">
            <span className="font-medium text-[color:var(--t1)]">{wpm.label}. </span>
            {wpm.detail}
          </p>
        ) : null}
        {pct != null ? (
          <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-[color:var(--s3)] sm:max-w-md">
            <div
              className="absolute left-0 top-0 h-full rounded-full transition-[width] duration-500"
              style={{ width: `${pct}%`, background: statusFill(param.status) }}
            />
            <div
              className="absolute top-0 h-full w-px bg-[color:var(--t1)]/25"
              style={{ left: `${SKILL_BENCHMARK}%` }}
            />
          </div>
        ) : null}
      </div>
      <div className="text-right sm:col-start-3">
        <p
          className={cn(
            'text-lg font-semibold tabular-nums',
            param.valueKind === 'score' ? scoreTextTone(param.value ?? 0) : 'text-[color:var(--t1)]',
          )}
        >
          {formatValue(param)}
        </p>
        {param.valueKind === 'score' ? (
          <p className="text-sn-xs text-[color:var(--t3)]">Goal {SKILL_BENCHMARK}</p>
        ) : null}
      </div>
      <div className="hidden text-right sm:block sm:col-start-4">
        {gap != null && gap > 0 ? (
          <p className="text-sn-xs font-medium text-[color:var(--a)]">{gap} pts</p>
        ) : param.valueKind === 'score' && gap === 0 ? (
          <p className="text-sn-xs font-medium text-[color:var(--g)]">At goal</p>
        ) : (
          <p className="text-sn-xs text-[color:var(--t3)]"> </p>
        )}
      </div>
    </div>
  );
}

function ImprovementPlanPanel({
  categoryId,
  params,
}: {
  categoryId: string;
  params: DeliveryParam[];
}) {
  const plan = useMemo(() => buildCategoryFocusPlan(categoryId, params), [categoryId, params]);
  const coaching = categoryCoaching(categoryId);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-5 p-5 sm:p-6">
      <div>
        <p className={repAnalyticsUi.sectionLabel}>Improve</p>
        <h3 className="mt-1 text-sn-lg font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
          {coaching.headline}
        </h3>
        <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">{coaching.intro}</p>
      </div>

      <div className="rounded-lg bg-[color:var(--s1)]/90 px-4 py-3.5 ring-1 ring-inset ring-[color:var(--line2)] dark:bg-[color:var(--s2)]/60">
        <p className="text-sn-xs font-semibold uppercase tracking-[0.07em] text-[color:var(--t3)]">
          On live calls
        </p>
        <p className="mt-1.5 text-sn-sm leading-snug text-[color:var(--t1)]">{plan.whyOnCalls}</p>
      </div>

      {plan.focusMetric && plan.focusMetric.valueKind === 'score' ? (
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sn-xs text-[color:var(--t2)]">Focus first</p>
            <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{plan.focusMetric.label}</p>
          </div>
          <p className={cn('text-2xl font-bold tabular-nums', scoreTextTone(plan.focusMetric.value ?? 0))}>
            {plan.focusMetric.value == null ? EMPTY_SCORE : Math.round(plan.focusMetric.value)}
          </p>
        </div>
      ) : null}

      {plan.maintainMessage ? (
        <p className="text-sn-sm leading-relaxed text-[color:var(--g)]">{plan.maintainMessage}</p>
      ) : null}

      <ul className="space-y-0 divide-y divide-[color:var(--line2)] rounded-lg ring-1 ring-inset ring-[color:var(--line2)]">
        {plan.steps.map((step) => (
          <li key={step.title} className="px-4 py-3.5">
            <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
              {step.title}
            </p>
            <p className="mt-1 text-sn-sm leading-snug text-[color:var(--t1)]">{step.detail}</p>
          </li>
        ))}
      </ul>

      <Link href="/training" className={cn(REP_ANALYTICS_PRIMARY_BTN_CLASS, 'w-full justify-center')}>
        Practice in Training Hub
        <ArrowRight className="size-3.5" aria-hidden />
      </Link>

      <RepVoiceExamplePlayer example={plan.example} />
    </div>
  );
}

function PriorityRow({ card }: { card: VoicePriorityCard }) {
  const pct =
    card.score != null ? Math.max(0, Math.min(100, (card.score / SKILL_BENCHMARK) * 100)) : 0;

  return (
    <a
      href={`#voice-cat-${card.categoryId}`}
      className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-[color:var(--s2)]/50"
    >
      <span className={cn('size-2 shrink-0 rounded-full', statusDotClass(card.status))} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">{card.title}</p>
        <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">{card.metricLabel}</p>
        <div className="mt-2 h-1 max-w-[12rem] overflow-hidden rounded-full bg-[color:var(--s3)]">
          <div
            className="h-full rounded-full bg-[color:var(--blue)]/70 transition-[width]"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      <div className="shrink-0 text-right">
        {card.score != null ? (
          <p className={cn('text-lg font-bold tabular-nums', scoreTextTone(card.score))}>{Math.round(card.score)}</p>
        ) : (
          <p className="text-lg font-bold text-[color:var(--t3)]">{EMPTY_SCORE}</p>
        )}
        {card.gap != null && card.gap > 0 ? (
          <p className="text-sn-xs text-[color:var(--t2)]">{card.gap} to {SKILL_BENCHMARK}</p>
        ) : null}
      </div>
      <ChevronRight
        className="size-4 shrink-0 text-[color:var(--t3)] transition-transform group-hover:translate-x-0.5 group-hover:text-[color:var(--blue)]"
        aria-hidden
      />
    </a>
  );
}

export function VoicePriorityStrip({
  categories,
}: {
  categories: { id: string; title: string; params: DeliveryParam[] }[];
}) {
  const priorities = useMemo(() => buildVoicePriorities(categories), [categories]);
  if (priorities.length === 0) return null;

  return (
    <section className={cn(REP_ANALYTICS_CARD_SURFACE, 'overflow-hidden p-0')}>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
        <div>
          <p className={repAnalyticsUi.sectionLabel}>Focus queue</p>
          <h2 className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            Fix these before your next call
          </h2>
        </div>
        <Link href="/training" className={REP_ANALYTICS_OUTLINE_BTN_CLASS}>
          Training Hub
        </Link>
      </div>
      <div className="divide-y divide-[color:var(--line2)]">
        {priorities.map((card) => (
          <PriorityRow key={card.categoryId} card={card} />
        ))}
      </div>
    </section>
  );
}

function StatCell({ label, value, hint }: { label: string; value: string | number; hint: string }) {
  return (
    <div className="px-4 py-3.5 sm:px-5">
      <p className="text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]">{value}</p>
      <p className="mt-1 text-sn-xs leading-snug text-[color:var(--t2)]">{hint}</p>
    </div>
  );
}

export function VoicePracticeOverview({
  profile,
  skillAvg,
  skillStatus,
  params,
}: {
  profile: CallProfileData;
  skillAvg: number | null;
  skillStatus: DeliveryParam['status'];
  params: DeliveryParam[];
}) {
  const chartMotion = useChartMotion();
  const counts = useMemo(() => countByRepStatus(params), [params]);

  return (
    <section className={cn(REP_ANALYTICS_CARD_SURFACE, 'overflow-hidden p-0')}>
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] lg:gap-8 lg:p-6 lg:pb-5">
        <div className="border-b border-[color:var(--line2)] p-5 sm:p-6 lg:border-b-0 lg:p-0">
          <p className="text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
            Training Hub
          </p>
          <h2 className="mt-1 text-[clamp(1.35rem,2.2vw,1.65rem)] font-semibold tracking-[-0.035em] text-[color:var(--t1)]">
            Voice delivery
          </h2>
          <p className="mt-2 max-w-[48ch] text-sn-sm leading-relaxed text-[color:var(--t2)]">
            Scored practice calls in this range. Skill scores use an {SKILL_BENCHMARK} point goal. Style signals
            describe how you sound without a grade.
          </p>
          <p className="mt-3 text-sn-xs text-[color:var(--t3)]">
            {profile.voice?.sessions_with_audio ?? 0} with audio · {profile.calls_analyzed} scored
          </p>
          {(profile.voice?.top_improvements?.length ?? 0) > 0 ? (
            <p className="mt-3 text-sn-sm text-[color:var(--t1)]">
              <span className="font-medium text-[color:var(--t2)]">From your coach: </span>
              {profile.voice!.top_improvements.slice(0, 2).join('. ')}
            </p>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/training" className={REP_ANALYTICS_PRIMARY_BTN_CLASS}>
              Practice now
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center gap-2 px-5 py-6 lg:px-0 lg:py-0">
          <div className="relative h-[132px] w-[132px]">
            <ResponsiveContainer width="100%" height="100%">
              <RadialBarChart
                cx="50%"
                cy="50%"
                innerRadius="72%"
                outerRadius="100%"
                data={[{ name: 'Skill', value: skillAvg ?? 0, fill: statusFill(skillStatus) }]}
                startAngle={90}
                endAngle={-270}
              >
                <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                <RadialBar
                  dataKey="value"
                  background={{ fill: 'color-mix(in oklab, var(--line2) 55%, transparent)' }}
                  cornerRadius={10}
                  isAnimationActive={chartMotion.isAnimationActive}
                />
              </RadialBarChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className={cn('text-[2rem] font-semibold tabular-nums leading-none', scoreTextTone(skillAvg ?? 0))}>
                {skillAvg ?? EMPTY_SCORE}
              </span>
              <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.1em] text-[color:var(--t3)]">
                Skill avg
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className={cn(REP_ANALYTICS_INSET_CARD_CLASS, 'mx-5 mb-5 grid grid-cols-1 divide-y divide-[color:var(--line2)] sm:mx-6 sm:mb-6 sm:grid-cols-3 sm:divide-x sm:divide-y-0')}>
        <StatCell
          label="Priority"
          value={counts.priority}
          hint="Below 60. Address before pitching."
        />
        <StatCell label="Tune" value={counts.tune} hint="60 to 79. Small changes, big payoff." />
        <StatCell label="Strong" value={counts.strength} hint={`${SKILL_BENCHMARK} plus. Keep the habit.`} />
      </div>
    </section>
  );
}

export function VoiceCategorySection({
  categoryId,
  title,
  params,
  icon: Icon,
}: {
  categoryId: string;
  title: string;
  params: DeliveryParam[];
  icon: typeof Mic2;
}) {
  const catScore = categorySkillAverage(params);
  const sortedParams = useMemo(() => {
    return [...params].sort((a, b) => {
      const rank = (p: DeliveryParam) => {
        const s = repStatus(p);
        if (s === 'priority') return 0;
        if (s === 'tune') return 1;
        if (s === 'neutral') return 2;
        return 3;
      };
      const dr = rank(a) - rank(b);
      if (dr !== 0) return dr;
      if (a.valueKind === 'score' && b.valueKind === 'score') {
        return (a.value ?? 100) - (b.value ?? 100);
      }
      return 0;
    });
  }, [params]);

  return (
    <section
      id={`voice-cat-${categoryId}`}
      className={cn(REP_ANALYTICS_CARD_SURFACE, 'scroll-mt-24 overflow-hidden p-0')}
    >
      <header className="flex flex-col gap-4 border-b border-[color:var(--line2)] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex min-w-0 items-start gap-3">
          <IconWell icon={Icon} shell={WORKSPACE_KPI_ICON_SHELL.sky} />
          <div className="min-w-0">
            <h3 className="text-sn-lg font-semibold tracking-[-0.03em] text-[color:var(--t1)]">{title}</h3>
            <p className="mt-1 max-w-[52ch] text-sn-sm leading-snug text-[color:var(--t2)]">
              {categoryCoaching(categoryId).dealImpact}
            </p>
          </div>
        </div>
        {catScore != null ? (
          <div className="flex shrink-0 items-baseline gap-2 sm:text-right">
            <span className="text-sn-xs text-[color:var(--t3)]">Section avg</span>
            <span className={cn('text-2xl font-bold tabular-nums', scoreTextTone(catScore))}>{catScore}</span>
          </div>
        ) : null}
      </header>

      <div className="grid min-h-0 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-stretch lg:divide-x lg:divide-[color:var(--line2)]">
        <div className="flex min-h-0 min-w-0 flex-col px-5 py-2 sm:px-6">
          <p className="py-3 text-sn-xs font-semibold uppercase tracking-[0.07em] text-[color:var(--t2)]">
            Signals
          </p>
          <div className="min-h-0 flex-1">
            {sortedParams.map((param, i) => (
              <MetricDataRow key={param.key} param={param} isLast={i === sortedParams.length - 1} />
            ))}
          </div>
        </div>
        <div className="flex min-h-0 min-w-0 flex-col bg-[color:var(--s2)]/25 dark:bg-[color:var(--s3)]/20">
          <ImprovementPlanPanel categoryId={categoryId} params={params} />
        </div>
      </div>
    </section>
  );
}

export function VoicePracticeEmpty() {
  return (
    <section className={cn(REP_ANALYTICS_CARD_SURFACE, 'p-6')}>
      <p className="text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">Training Hub</p>
      <h2 className="mt-1 text-sn-lg font-semibold text-[color:var(--t1)]">Voice delivery</h2>
      <p className="mt-2 text-sn-sm text-[color:var(--t2)]">Skill and style markers from scored practice calls.</p>
      <EmptyPanel
        title="No delivery signals yet"
        hint="Finish a scored voice practice to unlock pace, clarity, and tone markers."
      />
      <Link href="/training" className={cn(REP_ANALYTICS_PRIMARY_BTN_CLASS, 'mt-4 inline-flex')}>
        Start practice
        <ArrowRight className="size-3.5" aria-hidden />
      </Link>
    </section>
  );
}
