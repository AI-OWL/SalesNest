'use client';

import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertCircle, CalendarClock, Check, ChevronRight, Minus, RefreshCw, Sparkles, Sunrise } from 'lucide-react';
import { AMBER_TEXT, CARD_FOOT, CARD_HEAD, CardTitle, DIVIDER, EDGE, FOCUS_RING, InlineError, LINK_BTN, PRIMARY_BTN, QUIET_BTN, RED_TEXT, ROW_HOVER } from '@/components/overview/huddleUi';
import { Bone, day, joined, plural, when } from '@/features/admin-portal/ui';
import { GREEN, INK, MUTED, NEUTRAL, Pill, SURFACE, ScorePill, WELL } from '@/features/call-review/ui';
import { OVERVIEW_PILL } from '@/components/workspace/AdminOverviewKpis';
import { cn } from '@/lib/utils';
import { CADENCE_NAME, CHANNELS, DigestScheduleDrawer, hourLabel } from './DigestScheduleDrawer';
import { useDailyDigests, type Cadence, type Digest, type DigestItem, type DigestSection, type Schedule } from './useDailyDigests';

const AI = 'text-[color:var(--ai)]';
const SHOWN = 3;
const STAMPED = new Set(['call', 'practice', 'deal', 'alert', 'review']);

type Metric = [key: string, label: string, opts?: { suffix?: string; delta?: string; signed?: boolean }];
const METRICS: Record<'rep' | 'team', Record<Cadence, Metric[]>> = {
  rep: {
    morning: [['meetings', 'Meetings today'], ['real_calls', 'Calls yesterday'], ['real_call_score', 'Avg call score'], ['pending_reviews', 'To review'], ['pending_email', 'Emails to review'], ['pending_crm_field', 'CRM updates'], ['pending_forecast', 'Forecast disputes']],
    evening: [['real_calls', 'Calls today'], ['real_call_score', 'Real call score'], ['practice_score', 'Practice score'], ['score_delta', 'Real vs. practice', { signed: true }], ['drills_completed', 'Drills finished'], ['forecast_disagreements', 'Forecast disputes']],
  },
  team: {
    morning: [['reps_needing_attention', 'Need attention'], ['overdue', 'Overdue'], ['uncertified_reps', 'Certification pending'], ['deals_at_risk', 'Deals at risk'], ['forecast_disagreements', 'Forecast disputes']],
    evening: [['real_calls', 'Real calls'], ['practice_sessions', 'Practice'], ['volume_delta', 'Volume vs. yesterday', { signed: true }], ['pass_rate', 'Pass rate', { suffix: '%', delta: 'pass_rate_delta' }], ['escalations', 'Escalations']],
  },
};

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
const longDay = (iso: string) => new Date(`${iso}T00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const safeHref = (h: string | null) => (h && h.startsWith('/') && !h.startsWith('//') ? h : null);

function Loading() {
  return (
    <div role="status" aria-label="Loading digest" className="flex flex-col gap-4 p-4 sm:p-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Bone key={i} className="h-14" />)}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <Bone className="h-4 w-40" />
            <Bone className="h-10" />
            <Bone className="h-10" />
          </div>
        ))}
      </div>
    </div>
  );
}

function Item({ it }: { it: DigestItem }) {
  const href = safeHref(it.href);
  const stamp = it.occurred_at && STAMPED.has(it.source_type) ? when(it.occurred_at) : null;
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className={cn('block text-[13px] font-medium', INK)}>{it.title}</span>
        {it.detail || stamp ? <span className={cn('mt-0.5 block text-[12px]', MUTED)}>{joined(it.detail, stamp)}</span> : null}
        {it.action ? <span className={cn('mt-1 block text-[12px] font-medium', AI)}>{it.action}</span> : null}
      </span>
      {it.score != null ? <ScorePill score={it.score} /> : null}
      {href ? <ChevronRight className="size-4 shrink-0 text-[color:var(--t3)] group-hover:text-[color:var(--blue)]" aria-hidden /> : null}
    </>
  );
  const cls = 'flex items-center gap-3 rounded-lg px-2 py-2';
  return <li>{href ? <Link href={href} className={cn(cls, ROW_HOVER)}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
}

function Section({ s }: { s: DigestSection }) {
  const [all, setAll] = useState(false);
  const href = safeHref(s.href);
  const hidden = s.items.length - SHOWN;
  const range = s.range_start && s.range_end && new Date(s.range_end).getTime() - new Date(s.range_start).getTime() > 2 * 86_400_000
    ? `Since ${day(s.range_start)}` : null;
  return (
    <section className="min-w-0" aria-label={s.title}>
      <div className="flex items-baseline justify-between gap-3">
        <h4 className={cn('text-[13px] font-semibold', INK)}>
          {s.title} <span className="ml-1 font-normal tabular-nums text-[color:var(--t3)]">{s.count}</span>
        </h4>
        {range ? <span className="shrink-0 text-[12px] text-[color:var(--t3)]">{range}</span> : null}
      </div>
      {s.headline ? (
        <p className={cn('mt-1 flex items-start gap-1.5 text-[13px]', AI)}>
          <Sparkles className="mt-0.5 size-3.5 shrink-0" aria-label="AI summary" />
          {s.headline}
        </p>
      ) : null}
      <ul className={cn('-mx-2 mt-1.5', DIVIDER)}>
        {(all ? s.items : s.items.slice(0, SHOWN)).map((it, i) => <Item key={`${it.source_id}:${i}`} it={it} />)}
      </ul>
      {hidden > 0 || (href && s.count > s.items.length) ? (
        <div className="mt-1.5 flex gap-4">
          {hidden > 0 ? <button type="button" className={LINK_BTN} aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : `Show ${hidden} more`}</button> : null}
          {href && s.count > s.items.length ? <Link href={href} className={LINK_BTN}>See all {s.count}</Link> : null}
        </div>
      ) : null}
    </section>
  );
}

function Body({ d }: { d: Digest }) {
  const metrics = METRICS[d.role_scope === 'rep' ? 'rep' : 'team'][d.cadence].filter(([k]) => d.metrics[k] != null && (d.metrics[k] || !k.startsWith('pending_') || k === 'pending_reviews'));
  return (
    <div className="flex flex-col gap-5 p-4 sm:p-5">
      {metrics.length ? (
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-2">
          {metrics.map(([k, label, o]) => {
            const v = d.metrics[k] as number;
            const delta = o?.delta ? d.metrics[o.delta] : null;
            return (
              <div key={k} className={cn('rounded-lg px-3 py-2', WELL)}>
                <dt className={cn('text-[12px]', MUTED)}>{label}</dt>
                <dd className={cn('text-[18px] font-semibold tabular-nums', INK)}>
                  {o?.signed ? signed(v) : v}{o?.suffix}
                  {delta != null ? <span className={cn('ml-1.5 text-[12px] font-normal', MUTED)}>{signed(delta)} pts vs. yesterday</span> : null}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : null}
      <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
        {d.sections.map((s) => <Section key={`${d.id}:${s.key}`} s={s} />)}
      </div>
    </div>
  );
}

/** True while today's slot, plus the server's 3 hour catch-up window, is still ahead. */
function upcoming(s: Schedule) {
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: s.timezone }).format(new Date()));
  return hour < s.run_hour + 3;
}

function Deliveries({ d, schedule, current }: { d: Digest; schedule?: Schedule; current: boolean }) {
  const failed = d.deliveries.filter((x) => x.status === 'failed');
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <ul className="flex flex-wrap items-center gap-1.5" aria-label="Delivery status">
        {CHANNELS.map(([ch, label]) => {
          const x = d.deliveries.find((y) => y.channel === ch);
          const due = !x && current && d.status === 'ready' && d.sections.length > 0 && schedule?.enabled && schedule.channels.includes(ch) && upcoming(schedule);
          const [Icon, tone, text] = x?.status === 'sent' ? [Check, GREEN, 'sent']
            : x ? [AlertCircle, OVERVIEW_PILL.red, 'failed']
            : due ? [CalendarClock, NEUTRAL, 'scheduled']
            : [Minus, NEUTRAL, 'not sent'];
          return (
            <li key={ch} title={x ? `${x.error_message ?? 'Sent'} · ${when(x.sent_at)}` : undefined}>
              <Pill tone={tone}><Icon className="size-3" aria-hidden />{label}: {text}</Pill>
            </li>
          );
        })}
      </ul>
      {failed.map((x) => (
        <p key={x.channel} className={cn('text-[12px]', RED_TEXT)}>
          {CHANNELS.find(([c]) => c === x.channel)?.[1]}: {x.error_message ?? 'Delivery failed.'}
        </p>
      ))}
    </div>
  );
}

function Notice({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div role="status" className="flex flex-col items-center px-5 py-8 text-center">
      <span className={cn('mb-3 flex size-9 items-center justify-center rounded-full', OVERVIEW_PILL.blue)}>
        <Sunrise className="size-4" aria-hidden />
      </span>
      <p className={cn('text-[14px] font-medium', INK)}>{title}</p>
      <p className={cn('mt-1 max-w-md text-[13px]', MUTED)}>{text}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>
    </div>
  );
}

function Card({ admin }: { admin: boolean }) {
  const linked = useSearchParams().get('digest');
  const [cadence, setCadence] = useState<Cadence>(() => (new Date().getHours() >= 17 ? 'evening' : 'morning'));
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [browsing, setBrowsing] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const ref = useRef<HTMLElement>(null);
  const { latest, schedules, history, generate, save } = useDailyDigests(cadence, browsing);

  const pick = (c: Cadence) => { setCadence(c); setPicked(null); setNote(null); generate.reset(); };

  // Notification, Slack, and email links open a specific cadence.
  const ready = Boolean(latest.data);
  useEffect(() => {
    if (linked === 'morning' || linked === 'evening') { setCadence(linked); setPicked(null); }
  }, [linked]);
  useEffect(() => {
    if (linked && ready) ref.current?.scrollIntoView({ block: 'start' });
  }, [linked, ready]);

  const past = (history.data ?? []).filter((x) => x.cadence === cadence && x.id !== latest.data?.digest?.id);
  const d = past.find((x) => x.id === picked) ?? latest.data?.digest ?? null;
  const current = Boolean(d && d.digest_date === latest.data?.today);
  const canForce = Boolean(latest.data?.can_force);
  const schedule = schedules.data?.schedules.find((s) => s.cadence === cadence);
  const busy = generate.isPending || d?.status === 'generating';
  const name = CADENCE_NAME[cadence].toLowerCase();
  const settled = current && (d?.status === 'ready' || d?.status === 'delivered');

  const run = () => {
    setPicked(null);
    setNote(null);
    generate.mutate({ cadence, force: canForce && settled }, {
      onSuccess: (r) => {
        if (!r.created && r.digest.status !== 'generating') setNote(`Today’s ${name} was already built. Reps get one per day.`);
      },
    });
  };

  const scheduleText = !schedule ? null : schedule.enabled ? `Daily at ${hourLabel(schedule.run_hour)}` : 'Automatic delivery is off';
  const period = cadence === 'morning' ? 'the day before' : 'that day';

  let content;
  if (!latest.data) {
    content = latest.isError
      ? <div className="p-4 sm:p-5"><InlineError message={latest.error.message} onRetry={() => void latest.refetch()} /></div>
      : <Loading />;
  } else if (busy && (!d || d.status !== 'ready' && d.status !== 'delivered')) {
    content = <Loading />;
  } else if (!d) {
    content = (
      <Notice
        title={`No ${name} yet`}
        text={schedule?.enabled ? `The next one arrives at ${hourLabel(schedule.run_hour)}.` : 'Build one now, or set a schedule to get it every day.'}
      >
        <button type="button" className={PRIMARY_BTN} onClick={run}>Build today’s {name}</button>
        {!schedule?.enabled ? <button type="button" className={QUIET_BTN} onClick={() => setEditing(true)}>Set a schedule</button> : null}
      </Notice>
    );
  } else if (d.status === 'failed') {
    content = <div className="p-4 sm:p-5"><InlineError message={d.error_message || `We couldn’t build this ${name}.`} onRetry={run} /></div>;
  } else if (!d.sections.length) {
    content = (
      <Notice title="Nothing to report" text={`No calls, practice, or open items were found for ${period} when this was built.`}>
        <Link href={admin ? '/admin/settings/integrations?tab=call-capture' : '/settings/integrations?tab=call-capture'} className={PRIMARY_BTN}>Sync calendar and calls</Link>
        <Link href={admin ? '/admin/roleplay/practice' : '/training'} className={QUIET_BTN}>Start practice</Link>
      </Notice>
    );
  } else {
    content = <Body d={d} />;
  }

  return (
    <section ref={ref} id="daily-digest" aria-label="Daily digest" className={cn(SURFACE, 'sn-admin-theme scroll-mt-20')}>
      <div className={cn(CARD_HEAD, 'border-b', EDGE)}>
        <div className="min-w-0">
          <CardTitle
            title={CADENCE_NAME[cadence]}
            info={cadence === 'morning'
              ? 'Covers the previous day’s activity, plus what’s coming up and anything still open.'
              : 'Covers today’s activity up to when it was built, plus anything still open.'}
          />
          <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">
            {joined(d && `${longDay(d.digest_date)}${current ? '' : ' (earlier)'}`, d && `Built ${when(d.created_at).replace(/^(Today|Yesterday)/, (m) => m.toLowerCase())}`, scheduleText) || ' '}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Digest" className="flex rounded-lg bg-[color:var(--s3)] p-0.5">
            {(['morning', 'evening'] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={cadence === c}
                onClick={() => pick(c)}
                className={cn('h-7 rounded-md px-3 text-[13px] font-medium transition-colors', FOCUS_RING,
                  cadence === c ? cn('bg-[color:var(--s2)] shadow-sm dark:bg-[color:var(--s4)]', INK) : cn(MUTED, 'hover:text-[color:var(--t1)]'))}
              >
                {c === 'morning' ? 'Morning' : 'Evening'}
              </button>
            ))}
          </div>
          {browsing && past.length ? (
            <select
              aria-label="Earlier digests"
              value={picked ?? ''}
              onChange={(e) => setPicked(e.target.value || null)}
              className={cn('h-8 rounded-lg border bg-[color:var(--s2)] px-2 text-[13px]', EDGE, INK, FOCUS_RING)}
            >
              <option value="">Latest</option>
              {past.map((x) => <option key={x.id} value={x.id}>{longDay(x.digest_date)}</option>)}
            </select>
          ) : null}
          <button type="button" className={QUIET_BTN} onClick={run} disabled={busy || !latest.data}>
            <RefreshCw className={cn('size-3.5', busy && 'animate-spin')} aria-hidden />
            {busy ? 'Building…' : 'Refresh'}
          </button>
          <button type="button" className={QUIET_BTN} onClick={() => setEditing(true)}>
            <CalendarClock className="size-3.5" aria-hidden />
            Schedule
          </button>
        </div>
      </div>

      {generate.error ? <div className="px-4 pt-3 sm:px-5"><InlineError message={generate.error.message} onRetry={run} onDismiss={generate.reset} /></div> : null}
      {latest.isError && latest.data ? <div className="px-4 pt-3 sm:px-5"><InlineError message={`Couldn't refresh. ${latest.error.message}`} onRetry={() => void latest.refetch()} /></div> : null}
      {history.error ? <div className="px-4 pt-3 sm:px-5"><InlineError message={history.error.message} onRetry={() => void history.refetch()} /></div> : null}
      {note ? <p role="status" className={cn('px-4 pt-3 text-[12px] sm:px-5', MUTED)}>{note}</p> : null}
      {d?.metrics.calendar_unavailable ? <p role="status" className={cn('px-4 pt-3 text-[12px] sm:px-5', AMBER_TEXT)}>We couldn’t reach your calendar, so some meetings may be missing.</p> : null}

      {content}

      {d && (d.status === 'ready' || d.status === 'delivered') ? (
        <div className={CARD_FOOT}>
          <Deliveries d={d} schedule={schedule} current={current} />
          <div className={cn('flex items-center gap-3 text-[12px]', MUTED)}>
            {d.model_used ? <span className={cn('inline-flex items-center gap-1', AI)}><Sparkles className="size-3" aria-hidden />AI summaries</span> : null}
            {!browsing ? <button type="button" className={LINK_BTN} onClick={() => setBrowsing(true)}>Earlier digests</button>
              : history.isLoading ? 'Loading…'
              : history.data ? (past.length ? plural(past.length, 'earlier digest') : 'No earlier digests') : null}
          </div>
        </div>
      ) : null}

      {editing ? <DigestScheduleDrawer q={schedules} save={save} onClose={() => setEditing(false)} /> : null}
    </section>
  );
}

export function DailyDigestCard({ admin = false }: { admin?: boolean }) {
  return (
    <Suspense fallback={<div className={SURFACE}><Loading /></div>}>
      <Card admin={admin} />
    </Suspense>
  );
}
