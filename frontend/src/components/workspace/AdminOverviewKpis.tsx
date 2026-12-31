'use client';

import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { MetricDetailPanel, type MetricExplain } from '@/components/ui/metric-detail-panel';
import {
  OVERVIEW_KPI_MIN_H,
  OVERVIEW_KPI_TILE_SURFACE,
  OverviewKpiInfoTip,
} from '@/components/workspace/OverviewWeekGlanceKpi';
import { authFetch } from '@/lib/api/authFetch';
import { readActiveUnitId } from '@/lib/auth/roles';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

export type ReadyStatus = 'ready' | 'checks_pending' | 'in_onboarding' | 'not_enrolled';

export type OverviewAttentionRep = {
  user_id: string;
  name: string;
  overdue: number;
  practice_sessions: number;
  missed_goal: boolean;
  uncertified_walkarounds: number;
};

export type CoachingRep = OverviewAttentionRep & {
  status?: ReadyStatus;
  group?: string | null;
  practice_score?: number | null;
  practice_scored?: number;
  call_score?: number | null;
  calls_scored?: number;
  flagged_calls?: number;
  missed_objections?: number;
  missed_objection_type?: string | null;
  urgent?: boolean;
};

export type RosterRep = CoachingRep & {
  status: ReadyStatus;
  needs_attention: boolean;
  team?: string | null;
  modules_done: number;
  modules_total: number;
  last_active_at?: string | null;
  nudged_at?: string | null;
};

type SkillScore = { key: string; label: string; score: number | null; samples: number };

export type OverviewKpis = {
  window_days: number;
  weekly_practice_goal: number;
  floor_ready: {
    ready: number;
    total: number;
    pct: number | null;
    gained_this_week: number;
    reps: { user_id: string; name: string; status: ReadyStatus }[];
  };
  objection: {
    score: number | null;
    previous: number | null;
    delta: number | null;
    target: number;
    roleplay_score: number | null;
    roleplay_count: number;
    real_call_score: number | null;
    real_call_count: number;
    categories: { label: string; raised: number; overcome: number }[];
  };
  attention: OverviewAttentionRep[];
  coaching?: CoachingRep[];
  roster?: RosterRep[];
  call_alerts: {
    flags: number;
    analyzed_calls: number;
    items: { session_id: string; rep_name: string; client_name: string | null; reason: string }[];
  };
  skill_focus: {
    window_days: number;
    target: number;
    skills: SkillScore[];
    reps?: { user_id: string; name: string; score: number | null; skills: SkillScore[] }[];
  };
};

export function useOverviewKpis(teamId: string | null, range: string, enabled = true) {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: ['admin-overview-kpis', userId, readActiveUnitId(), teamId, range],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = `?${range}${teamId ? `&team_id=${encodeURIComponent(teamId)}` : ''}`;
      const res = await authFetch<OverviewKpis>(`/api/analytics/v2/overview-kpis${qs}`);
      if (res.error || !res.data) throw new Error(res.error || 'Failed to load overview');
      return res.data;
    },
    enabled: Boolean(userId) && enabled,
    staleTime: 30_000,
    refetchOnMount: true,
  });
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const repHref = (id: string) => `/team/members/${encodeURIComponent(id)}`;

export function attentionReason(rep: OverviewAttentionRep, goal: number): string {
  if (rep.overdue) return `${plural(rep.overdue, 'assignment')} overdue`;
  if (rep.uncertified_walkarounds) return `${plural(rep.uncertified_walkarounds, 'walkaround')} open`;
  return rep.practice_sessions ? `${rep.practice_sessions}/${goal} practice sessions` : 'No practice sessions';
}

export const READY_LABEL: Record<ReadyStatus, string> = {
  ready: 'Certified',
  checks_pending: 'Checks pending',
  in_onboarding: 'In onboarding',
  not_enrolled: 'Not enrolled',
};

const CARDS = [
  {
    title: 'Floor-Ready Reps',
    meaning:
      "Reps who completed Hatch onboarding and passed their recent inventory & objection readiness checks.",
  },
  {
    title: 'Objection Handling Score',
    meaning: 'Average AI score across roleplays and real calls for payment, trade-in, and price objections.',
  },
  {
    title: 'Overdue / Uncertified',
    meaning: 'Reps with overdue Hatch modules, missed practice goals, or uncertified model walkarounds.',
  },
  {
    title: 'Real Call Alerts (Beta)',
    meaning: 'Flags detected on live BDC/floor calls via Call Capture, such as missed trial closes or tone issues.',
  },
] as const;

// Fixed per card, so each KPI keeps its color at zero. Theme colors darkened slightly so small pill text stays readable on its tint.
export const OVERVIEW_PILL = {
  blue: 'bg-[color:var(--bt)] text-[color:color-mix(in_oklab,var(--blue)_78%,var(--t1))]',
  amber: 'bg-[color:var(--at)] text-[color:color-mix(in_oklab,var(--a)_62%,var(--t1))]',
  red: 'bg-[color:var(--rt)] text-[color:color-mix(in_oklab,var(--r)_80%,var(--t1))]',
};

type CardBody = {
  value: number;
  suffix: string;
  pill: string;
  color: keyof typeof OVERVIEW_PILL;
  caption: string;
  explain: MetricExplain;
  valueClassName?: string;
  meter?: boolean;
};

function buildCards(data: OverviewKpis, period: string, phrase: string): CardBody[] {
  const { floor_ready: fr, objection: ob, attention, call_alerts: ca } = data;
  const days = plural(data.window_days, 'day');
  const goal = data.weekly_practice_goal;
  const delta = ob.delta ?? 0;
  const score = ob.score ?? 0;

  const source = (label: string, score: number | null, n: number) =>
    score == null ? [] : [{ label: `${label} (${n})`, value: `${score} / 100`, share: score }];

  const reasons = [
    [attention.filter((r) => r.overdue).length, 'overdue'],
    [attention.filter((r) => r.uncertified_walkarounds).length, 'uncertified'],
    [attention.filter((r) => r.missed_goal).length, 'behind on practice'],
  ]
    .filter(([n]) => n)
    .map(([n, label]) => `${n} ${label}`);

  return [
    {
      value: fr.ready,
      suffix: `/ ${fr.total} Certified`,
      pill: `+${fr.gained_this_week} new`,
      color: 'blue',
      caption: `${fr.pct ?? 0}% of floor cleared`,
      explain: {
        meaning: CARDS[0].meaning,
        calculation:
          'A rep is certified after finishing their new-hire Hatch course (or any Hatch course if they have no new-hire course) and passing every inventory and objection module assigned to them that month or in the selected range. The new count is reps certified in the selected range. Past ranges show readiness as of their last day.',
        breakdownTitle: 'Reps',
        breakdown: fr.reps.map((r) => ({
          label: r.name,
          value: READY_LABEL[r.status],
          href: repHref(r.user_id),
        })),
        emptyBreakdown: 'No reps on this team yet.',
        action: { label: 'Assign training', href: '/library?tab=courses' },
      },
    },
    {
      value: score,
      suffix: '/ 100',
      pill: `${delta < 0 ? '▼ -' : '▲ +'}${plural(Math.abs(delta), 'pt')}`,
      color: delta < 0 ? 'red' : 'blue',
      caption: `Target benchmark: ${ob.target}`,
      meter: true,
      explain: {
        meaning: CARDS[1].meaning,
        calculation: `Average of the overall objection-handling score from every scored roleplay, uploaded call, and captured call ${phrase}, compared with the ${days} before. Scores cover all objection types. Payment, trade-in, and price rows show how many of those objections reps overcame.`,
        previous: ob.previous == null ? null : `${ob.previous} / 100`,
        periodLabel: `Previous ${days}`,
        breakdownTitle: period,
        breakdown: [
          ...source('Roleplays', ob.roleplay_score, ob.roleplay_count),
          ...source('Real calls', ob.real_call_score, ob.real_call_count),
          ...ob.categories.map((c) => ({
            label: `${c.label} objections overcome`,
            value: `${c.overcome} / ${c.raised}`,
            share: (c.overcome / c.raised) * 100,
          })),
        ],
        emptyBreakdown: `No scored objections ${phrase}.`,
        action: { label: 'View team skills', href: '/analytics?section=team&teamTab=skills' },
      },
    },
    {
      value: attention.length,
      suffix: attention.length === 1 ? 'Rep' : 'Reps',
      pill: 'Needs action',
      color: 'amber',
      valueClassName: 'text-[color:color-mix(in_oklab,var(--a)_85%,var(--t1))]',
      caption: attention.length ? reasons.join(' · ') : '0 reps need action',
      explain: {
        meaning: CARDS[2].meaning,
        calculation: `Each rep is counted once if they have a past-due assignment, fewer than ${plural(goal, 'practice session')} ${phrase} (5 a week, scaled to the range), or an assigned walkaround module they haven't passed. Reps in their first week are exempt from the practice goal.`,
        breakdownTitle: 'Reps',
        breakdown: attention.map((r) => ({
          label: r.name,
          value: attentionReason(r, goal),
          href: repHref(r.user_id),
        })),
        emptyBreakdown: 'No reps need action right now.',
        action: { label: 'Open My Team', href: '/team' },
      },
    },
    {
      value: ca.flags,
      suffix: ca.flags === 1 ? 'Flag' : 'Flags',
      pill: 'Review',
      color: 'red',
      valueClassName: 'text-[color:var(--r)]',
      caption: `From ${plural(ca.analyzed_calls, 'analyzed call')}`,
      explain: {
        meaning: CARDS[3].meaning,
        calculation: `Captured calls ${phrase}. A call is flagged once if its closing score is below 50, AI marked it high coaching priority, or it was flagged for a 1:1. Older calls without skill scores are flagged when the overall score is below 50. Tone isn't scored separately yet.`,
        breakdownTitle: 'Flagged calls',
        breakdown: ca.items.map((c) => ({
          label: c.client_name ? `${c.rep_name} · ${c.client_name}` : c.rep_name,
          value: c.reason,
          href: `/home/call-insights/${encodeURIComponent(c.session_id)}`,
        })),
        emptyBreakdown: ca.analyzed_calls ? `No flags on calls ${phrase}.` : `No analyzed calls ${phrase}.`,
        action: ca.analyzed_calls
          ? { label: 'Open call coaching', href: '/home/call-insights' }
          : { label: 'Connect calls', href: '/home/call-insights?tab=connections' },
      },
    },
  ];
}

const SEGMENTS = 5;

function KpiCard({
  title,
  meaning,
  body,
  onRetry,
}: {
  title: string;
  meaning: string;
  body?: CardBody;
  onRetry?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const shell = cn(OVERVIEW_KPI_TILE_SURFACE, OVERVIEW_KPI_MIN_H, 'flex h-full min-w-0 flex-col gap-3 p-4');

  if (!body && !onRetry) {
    return (
      <div className={cn(shell, 'justify-between')} aria-busy="true">
        <span className="h-3.5 w-28 rounded bg-[color:var(--s4)]" />
        <span className="h-8 w-20 rounded bg-[color:var(--s4)]" />
        <span className="h-3 w-28 rounded bg-[color:var(--s4)]" />
      </div>
    );
  }

  const label = body ? `${body.value} ${body.suffix}` : 'Unavailable';
  const activate = onRetry ?? (() => setOpen(true));
  const split = title.lastIndexOf(' ') + 1;
  const filled = body?.meter ? Math.round((body.value / 100) * SEGMENTS) : 0;

  return (
    <>
      <article
        role="button"
        tabIndex={0}
        aria-label={body ? `${title}: ${label}, ${body.pill}. Open details` : `${title} unavailable. Retry`}
        onClick={activate}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
          e.preventDefault();
          activate();
        }}
        className={cn(
          shell,
          'cursor-pointer transition-shadow hover:shadow-[0_4px_14px_rgba(16,24,40,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--bb)]',
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 text-[13px] font-normal leading-snug text-[color:var(--t2)]">
            {title.slice(0, split)}
            {/* Keep the info icon on the same line as the last word. */}
            <span className="whitespace-nowrap [&>button]:ml-1 [&>button]:align-[-3px]">
              {title.slice(split)}
              <OverviewKpiInfoTip title={title} meaning={meaning} />
            </span>
          </h3>
          {body ? (
            <span
              className={cn(
                'shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums',
                OVERVIEW_PILL[body.color],
              )}
            >
              {body.pill}
            </span>
          ) : null}
        </div>
        <div className="mt-auto flex flex-col gap-1.5">
          <div className="flex items-end justify-between gap-3">
            <p className="flex shrink-0 items-baseline gap-1.5 tabular-nums">
              <span
                className={cn(
                  'text-[26px] font-medium leading-none tracking-[-0.02em] text-[color:var(--t1)]',
                  body?.valueClassName,
                )}
              >
                {body ? body.value : '—'}
              </span>
              {body ? (
                <span className="text-[13px] leading-none text-[color:var(--t3)]">
                  {body.suffix}
                </span>
              ) : null}
            </p>
            {body?.meter ? (
              <div className="flex max-w-28 flex-1 gap-0.5" aria-hidden>
                {Array.from({ length: SEGMENTS }, (_, i) => (
                  <span
                    key={i}
                    className={cn('h-3 flex-1 rounded-[2px]', i < filled ? 'bg-[color:var(--blue)]' : 'bg-[color:var(--bt)]')}
                    style={i < filled ? { opacity: 0.45 + (0.55 * (i + 1)) / filled } : undefined}
                  />
                ))}
              </div>
            ) : null}
          </div>
          <p title={body?.caption} className="truncate text-sn-xs leading-snug text-[color:var(--t2)] tabular-nums">
            {body ? body.caption : "Couldn't load · click to retry"}
          </p>
        </div>
      </article>
      {body ? (
        <MetricDetailPanel
          open={open}
          onOpenChange={setOpen}
          title={title}
          value={label}
          explain={body.explain}
        />
      ) : null}
    </>
  );
}

export function AdminOverviewKpis({
  query,
  period,
  phrase,
}: {
  query: ReturnType<typeof useOverviewKpis>;
  period: string;
  phrase: string;
}) {
  const bodies = query.data ? buildCards(query.data, period, phrase) : null;
  return (
    <section
      aria-label="Team at a glance"
      aria-busy={query.isPlaceholderData}
      className={cn('flex min-w-0 flex-col gap-2.5 transition-opacity', query.isPlaceholderData && 'opacity-60')}
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <p className="text-[13px] font-medium text-[color:var(--t2)]">
          Team at a glance
        </p>
        <p className="text-sn-xs text-[color:var(--t3)]">{period}</p>
      </div>
      <div className="grid min-w-0 grid-cols-1 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {CARDS.map((card, i) => (
          <KpiCard
            key={card.title}
            {...card}
            body={bodies?.[i]}
            onRetry={!bodies && query.isError ? () => void query.refetch() : undefined}
          />
        ))}
      </div>
    </section>
  );
}
