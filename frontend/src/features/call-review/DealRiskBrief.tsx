'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import { ArrowRight, Check, CheckCircle2, Loader2, Mic, TrendingDown } from 'lucide-react';
import {
  BLUE_TEXT,
  CARD_FOOT,
  EDGE,
  FOCUS_RING,
  InlineError,
  PRIMARY_BTN,
  QUIET_BTN,
  RED_TEXT,
  TEXT_LINK,
  useHuddleToast,
} from '@/components/overview/huddleUi';
import { OVERVIEW_PILL, plural } from '@/components/workspace/AdminOverviewKpis';
import { startPlaygroundSession } from '@/features/playground/api';
import { timeAgo } from '@/features/team/teamRoster';
import { PracticeVoiceCallOverlay } from '@/features/training/components/PracticeVoiceCallOverlay';
import { cn, noHyphens } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useVoiceSessionStore } from '@/store/voiceSessionStore';
import { useCallAction, useDeals, type Deal, type DealStatus } from './api';
import { callWhen, EmptyState, FilterChip, GREEN, INK, joined, MUTED, Pill, SECTION_LABEL, SURFACE, WELL } from './ui';

const STATUS: Record<DealStatus, { label: string; tone: string; dot?: 'red' | 'amber' }> = {
  at_risk: { label: 'At risk', tone: OVERVIEW_PILL.red, dot: 'red' },
  going_cold: { label: 'Going cold', tone: OVERVIEW_PILL.amber, dot: 'amber' },
  on_track: { label: 'On track', tone: GREEN },
};
const STATUSES = Object.keys(STATUS) as DealStatus[];
const TONE = {
  good: { bar: 'bg-[color:var(--g)]', label: 'Positive' },
  mixed: { bar: 'bg-[color:var(--a)]', label: 'Mixed' },
  poor: { bar: 'bg-[color:var(--r)]', label: 'Negative' },
};

type Warmup = { sessionId: string; token: string };

function DealDetail({ deal, onWarmup, onDone }: { deal: Deal; onWarmup: (w: Warmup) => void; onDone: (m: string) => void }) {
  const getToken = useAuthStore((s) => s.getToken);
  const action = useCallAction(onDone);
  const warmup = useMutation({
    mutationFn: async () => {
      const token = await getToken();
      if (!token) throw new Error('Sign in again to start a warmup.');
      useVoiceSessionStore.getState().disconnect();
      const res = await startPlaygroundSession(
        { custom_prompt: deal.warmup_prompt, call_direction: 'outbound', call_scope: 'direct_scenario' },
        token,
      );
      return { sessionId: res.session_id, token };
    },
    onSuccess: onWarmup,
  });
  const error = warmup.error ?? action.error;

  return (
    <section className={SURFACE} aria-label={`Deal with ${deal.client_name}`}>
      <div className="space-y-6 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-56">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className={cn('text-[16px] font-medium leading-snug', INK)}>{noHyphens(deal.client_name)}</h2>
              <Pill tone={STATUS[deal.status].tone}>{STATUS[deal.status].label}</Pill>
            </div>
            {deal.topic ? <p className={cn('mt-1 text-[13px]', INK)}>{noHyphens(deal.topic)}</p> : null}
            <p className={cn('mt-1 text-[13px]', MUTED)}>
              {joined(deal.rep_name, plural(deal.call_count, 'call'), deal.score != null && `Latest score ${deal.score}/100`)}
            </p>
          </div>
          <button type="button" className={PRIMARY_BTN} disabled={warmup.isPending} onClick={() => warmup.mutate()}>
            {warmup.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Mic className="size-4" aria-hidden />}
            {warmup.isPending ? 'Preparing warmup' : 'Start 2 min voice warmup'}
          </button>
        </div>

        {error ? (
          <InlineError
            message={error.message || "Couldn't start the warmup. Try again."}
            onDismiss={() => {
              warmup.reset();
              action.reset();
            }}
          />
        ) : null}

        <div className={cn('rounded-xl p-4', WELL)}>
          <h3 className={SECTION_LABEL}>AI risk assessment</h3>
          <p className={cn('mt-2 text-[13px] leading-relaxed', INK)}>{noHyphens(deal.assessment)}</p>
          {deal.next_step ? (
            <p className={cn('mt-3 text-[13px] leading-relaxed', BLUE_TEXT)}>
              <span className="font-medium">Recommended next step: </span>
              {noHyphens(deal.next_step)}
            </p>
          ) : null}
        </div>

        {deal.timeline.length ? (
          <div>
            <h3 className={SECTION_LABEL}>{deal.call_count > 1 ? 'Sentiment across calls' : 'Key moments in the call'}</h3>
            <ol className="mt-3 flex flex-wrap gap-x-2 gap-y-3 sm:flex-nowrap">
              {deal.timeline.map((t, i) => (
                <li key={i} className="min-w-[80px] flex-1 text-center sm:min-w-0">
                  <div className={cn('h-2 rounded-full', TONE[t.tone].bar)} aria-hidden />
                  <p className={cn('mt-2 text-[12px] font-medium leading-snug', INK)}>{noHyphens(t.label)}</p>
                  <p className={cn('text-[12px]', MUTED)}>
                    {joined(t.at && new Date(t.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), TONE[t.tone].label)}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        <div>
          <h3 className={SECTION_LABEL}>Exact buyer quotes</h3>
          {deal.quotes.length ? (
            <ul className="mt-3 space-y-2.5">
              {deal.quotes.map((q, i) => (
                <li key={i} className={cn('rounded-xl border p-3.5', EDGE)}>
                  <p className={cn('flex flex-wrap gap-x-2 text-[12px]', MUTED)}>
                    <span className={cn('font-medium', BLUE_TEXT)}>{q.source}</span>
                    <span>{callWhen(q.at)}</span>
                    {q.overcome === false ? <span className={cn('ml-auto', RED_TEXT)}>Unresolved</span> : null}
                    {q.overcome ? <span className="ml-auto">Handled</span> : null}
                  </p>
                  <blockquote className={cn('mt-1.5 text-[13px] leading-relaxed', INK)}>“{noHyphens(q.text)}”</blockquote>
                </li>
              ))}
            </ul>
          ) : (
            <p className={cn('mt-2 text-[13px]', MUTED)}>No buyer objections were captured word for word on these calls.</p>
          )}
        </div>
      </div>

      <div className={CARD_FOOT}>
        <Link href={`/home/call-insights/${deal.session_id}`} className={TEXT_LINK}>
          Open latest call <ArrowRight className="size-3.5" aria-hidden />
        </Link>
        {deal.assigned_scenario_id ? (
          <Link href={`/training?scenario=${deal.assigned_scenario_id}`} className={QUIET_BTN}>
            <CheckCircle2 className="size-4 text-[color:var(--g)]" aria-hidden />
            Roleplay assigned
          </Link>
        ) : deal.can_assign ? (
          <button
            type="button"
            className={cn(QUIET_BTN, 'max-w-full')}
            disabled={action.isPending}
            onClick={() => action.mutate({ id: deal.session_id, repName: deal.rep_name, assign: true })}
          >
            {action.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            <span className="truncate">Assign roleplay to {deal.rep_name}</span>
          </button>
        ) : null}
      </div>
    </section>
  );
}

export function DealRiskBrief({ initialFilter }: { initialFilter: string | null }) {
  const query = useDeals();
  const [filter, setFilter] = useState<DealStatus | null>(STATUSES.find((s) => s === initialFilter) ?? null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [warmup, setWarmup] = useState<Warmup | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const toast = useHuddleToast();

  if (query.isError && !query.data) return <InlineError message="Couldn't load deals." onRetry={() => void query.refetch()} />;
  if (!query.data) {
    return (
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" aria-busy="true" aria-label="Loading deals">
        <div className="sn-sk h-72" />
        <div className="sn-sk h-96" />
      </div>
    );
  }

  const { items, window_days } = query.data;
  if (!items.length) {
    return (
      <EmptyState
        icon={TrendingDown}
        title="No open deals to review"
        text={`Deals appear here from analyzed customer calls in the last ${window_days} days. Deals marked won or lost drop off.`}
      >
        <Link href="/home/call-insights" className={QUIET_BTN}>Go to Real Call Capture</Link>
        <Link href="/settings/integrations?tab=call-capture" className={PRIMARY_BTN}>Connect call providers</Link>
      </EmptyState>
    );
  }

  const shown = filter ? items.filter((d) => d.status === filter) : items;
  const selected = shown.find((d) => d.id === selectedId) ?? shown[0];

  const select = (id: string) => {
    setSelectedId(id);
    if (!window.matchMedia('(min-width: 1024px)').matches) {
      requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter deals">
        <FilterChip on={!filter} count={items.length} onClick={() => setFilter(null)}>All</FilterChip>
        {STATUSES.map((s) => {
          const count = items.filter((d) => d.status === s).length;
          return (
            <FilterChip key={s} on={filter === s} count={count} dot={count ? STATUS[s].dot : undefined} onClick={() => setFilter(s)}>
              {STATUS[s].label}
            </FilterChip>
          );
        })}
      </div>

      {selected ? (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <ul className="flex max-h-[340px] flex-col gap-2.5 overflow-y-auto p-1 lg:max-h-[calc(100dvh-140px)]" aria-label="Deals">
            {shown.map((d) => (
              <li key={d.id} className="shrink-0">
                <button
                  type="button"
                  aria-current={d.id === selected.id}
                  onClick={() => select(d.id)}
                  className={cn(
                    SURFACE,
                    FOCUS_RING,
                    'gap-1.5 p-4 text-left transition-colors hover:border-[color:var(--bb)]',
                    d.id === selected.id && 'border-[color:var(--blue)] dark:border-[color:var(--blue)]',
                  )}
                >
                  <span className="flex w-full items-center justify-between gap-3">
                    <span className={cn('truncate text-[14px] font-medium', INK)}>{noHyphens(d.client_name)}</span>
                    <Pill tone={STATUS[d.status].tone}>{STATUS[d.status].label}</Pill>
                  </span>
                  <span className={cn('line-clamp-1 text-[13px]', MUTED)}>{noHyphens(d.topic || d.assessment)}</span>
                  <span className={cn('flex w-full justify-between gap-3 text-[12px]', MUTED)}>
                    <span className="truncate">Rep: {d.rep_name}</span>
                    <span className="shrink-0 tabular-nums">{timeAgo(d.last_contact_at)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div ref={detailRef} className="min-w-0 scroll-mt-4">
            <DealDetail key={selected.id} deal={selected} onWarmup={setWarmup} onDone={toast.show} />
          </div>
        </div>
      ) : (
        <EmptyState icon={Check} title={`No deals marked ${STATUS[filter!].label.toLowerCase()}`}>
          <button type="button" className={QUIET_BTN} onClick={() => setFilter(null)}>Show all deals</button>
        </EmptyState>
      )}

      <PracticeVoiceCallOverlay
        open={warmup !== null}
        sessionId={warmup?.sessionId ?? ''}
        token={warmup?.token ?? null}
        mode="ai-practice"
        returnTo="/home/deal-risk"
        onClose={() => setWarmup(null)}
      />
      {toast.node}
    </div>
  );
}
