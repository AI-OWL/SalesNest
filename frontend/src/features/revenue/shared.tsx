'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { Database, Loader2, Sparkles } from 'lucide-react';
import { useHuddleToast } from '@/components/overview/huddleUi';
import { needsMigration, useAdminRealtime } from '@/features/admin-portal/api';
import { callTypeHref, callTypeOf } from '@/features/admin-portal/callTypes';
import { Badge, Card, day, Empty, INK, InlineError, joined, LINK_BTN, MUTED, Page, PRIMARY_BTN, QUIET_BTN, Score, Sub, ToastContext, useToast, type Tone } from '@/features/admin-portal/ui';
import { cn } from '@/lib/utils';
import { useCtx, type Grade, type Proof } from './api';

export const AI_INK = 'text-[color:var(--ai,var(--blue))]';
export const AiTitle = ({ children }: { children: ReactNode }) => (
  <span className="inline-flex items-center gap-1.5"><Sparkles className={cn('size-4', AI_INK)} aria-hidden />{children}</span>
);

/** Realtime and toasts for /app. AdminShell provides both under /admin. */
export function RevenueShell({ children }: { children: ReactNode }) {
  useAdminRealtime(useCtx().data?.org_id);
  const { show, node } = useHuddleToast();
  return <ToastContext.Provider value={show}>{node}{children}</ToastContext.Provider>;
}

const ADMIN = { home: '/admin/analytics/performance', deals: '/admin/deals', calls: '/admin/calls/scored', practice: '/admin/overview/assignments', review: '/admin/deals/review', integrations: '/admin/settings/connections', capture: '/admin/calls/upload' };
const REP = { home: '/app', deals: '/app/deals', calls: '/app/calls', practice: '/app/practice', review: '/app/review-queue', integrations: '/app/integrations', capture: '/training/analyze' };

export function useLinks() {
  const admin = (usePathname() ?? '').startsWith('/admin');
  const l = admin ? ADMIN : REP;
  return {
    ...l, admin,
    deal: (id: string) => (admin ? `${l.deals}?deal=${id}` : `${l.deals}/${id}`),
    call: (id: string) => `${l.calls}?call=${id}`,
    play: (id: string, type?: string | null) => `${admin ? callTypeHref(callTypeOf(type)) : '/training'}?scenario=${id}`,
  };
}

/** A page that explains itself while the database migration is pending. */
export function Screen(props: { title: string; meta?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  const ctx = useCtx();
  const l = useLinks();
  if (!needsMigration(ctx.error)) return <Page {...props} />;
  return (
    <Page title={props.title}>
      <Card><Empty icon={Database} title="This page isn’t set up yet" text="The revenue coaching database migration needs to be applied first. Your existing pages are still available."
        action={{ label: 'Go to overview', href: l.admin ? '/admin/overview' : '/home' }} /></Card>
    </Page>
  );
}

export function Btn({ busy, primary, className, children, ...p }: { busy?: boolean; primary?: boolean; disabled?: boolean; onClick: () => void; className?: string; children: ReactNode; 'aria-label'?: string }) {
  return (
    <button type="button" {...p} disabled={busy || p.disabled} className={cn(primary ? PRIMARY_BTN : QUIET_BTN, className)}>
      {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}{children}
    </button>
  );
}

export const Err = ({ m }: { m: { error: Error | null; reset: () => void } }) => (m.error ? <InlineError message={m.error.message} onDismiss={m.reset} /> : null);
export const H3 = ({ children }: { children: ReactNode }) => <h3 className={cn('text-[13px] font-medium', INK)}>{children}</h3>;
export const Bullets = ({ items }: { items: string[] }) => <ul className={cn('list-disc space-y-1 pl-4', MUTED)}>{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
export const Quote = ({ children }: { children: ReactNode }) => <blockquote className="whitespace-pre-wrap break-words rounded-md bg-[color:var(--s3)] px-3 py-2 italic text-[color:var(--t2)]">“{children}”</blockquote>;

export function Cited({ e }: { e: Proof }) {
  const l = useLinks();
  const src = joined(e.label, e.at && day(e.at));
  return (
    <div className="flex flex-col gap-1.5">
      {e.point ? <p className={INK}>{e.point}</p> : null}
      <Quote>{e.quote}</Quote>
      {src ? <Sub>{e.call_id ? <Link href={l.call(e.call_id)} className={LINK_BTN}>{src}</Link> : src}</Sub> : null}
    </div>
  );
}

export function money(v: number | null, currency = 'USD') {
  if (v == null) return '—';
  try { return v.toLocaleString(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }); } catch { return `${v.toLocaleString()} ${currency}`; }
}

export const opts = (ids: string[], label: (s: string) => string): [string, string][] => ids.map((i) => [i, label(i)]);
export const blank = (s: string) => s.trim() || null;
export const intOrNull = (s: string) => (s === '' ? null : Number(s));

const VERDICT: Record<string, [string, Tone]> = { supported: ['Supported', 'green'], at_risk: ['At risk', 'amber'], unsupported: ['Unsupported', 'red'], insufficient_evidence: ['Not enough evidence', 'gray'] };
export const Verdict = ({ v }: { v: string | null }) => (v && VERDICT[v] ? <Badge tone={VERDICT[v][1]}>{VERDICT[v][0]}</Badge> : null);

export const sentimentOf = (v: number | null): [string, string] =>
  v == null ? ['No read yet', 'var(--s4)'] : v >= 20 ? ['Positive', 'var(--g)'] : v <= -20 ? ['Negative', 'var(--a)'] : ['Neutral', 'var(--t3)'];
export function Mood({ v }: { v: number | null }) {
  const [label, color] = sentimentOf(v);
  return <span className="inline-flex items-center gap-1.5 text-[12px] tabular-nums text-[color:var(--t2)]"><span aria-hidden className="size-1.5 rounded-full" style={{ background: color }} />{label}{v == null ? '' : ` (${v > 0 ? '+' : ''}${v})`}</span>;
}

/** Shows a one-time secret or link with a copy button. */
export function CopyBox({ value, label }: { value: string; label: string }) {
  const toast = useToast();
  const copy = useMutation({ mutationFn: () => navigator.clipboard.writeText(value), onSuccess: () => toast(`${label} copied`) });
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <input readOnly aria-label={label} value={value} onFocus={(e) => e.target.select()} className="h-9 min-w-0 flex-1 rounded-lg border border-[color:var(--line)] bg-[color:var(--s3)] px-3 font-mono text-[12px] text-[color:var(--t1)]" />
        <Btn onClick={() => copy.mutate()}>{copy.isSuccess ? 'Copied' : 'Copy'}</Btn>
      </div>
      {copy.error ? <Sub>Couldn’t copy automatically. Select the text and copy it.</Sub> : null}
    </div>
  );
}

const stamp = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

export function GradeView({ g, pass, skill }: { g: Grade; pass?: number; skill: (k: string) => string }) {
  const scored = Object.entries(g.skills).filter(([, v]) => v != null);
  return (
    <div className="flex flex-col gap-5">
      {g.summary ? <p className={INK}>{g.summary}</p> : null}
      {scored.length ? (
        <section className="flex flex-col gap-3">
          <H3>Skills</H3>
          {scored.map(([k, v]) => {
            const e = g.evidence[k];
            return (
              <div key={k} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-3"><span className={INK}>{skill(k)}</span><Score v={v} pass={pass} /></div>
                {e?.quote ? <Quote>{e.quote}</Quote> : null}
                {e?.quote && e.at_ms != null ? <Sub className="tabular-nums">At {stamp(e.at_ms)} in the call</Sub> : null}
                {e?.rationale ? <p className={MUTED}>{e.rationale}</p> : null}
              </div>
            );
          })}
        </section>
      ) : null}
      {g.criteria.length ? (
        <section className="flex flex-col gap-2">
          <H3>Scorecard criteria</H3>
          <ul className="divide-y divide-[color:var(--line)]">
            {g.criteria.map((c, i) => (
              <li key={i} className="flex items-start justify-between gap-3 py-2">
                <div className="min-w-0"><p className={INK}>{c.name}</p><Sub>{c.score == null ? 'Didn’t come up in this conversation.' : c.rationale}</Sub>{c.at_ms != null && c.evidence ? <Sub><span className="tabular-nums">{stamp(c.at_ms)}</span> “{c.evidence}”</Sub> : null}</div>
                <Score v={c.score} pass={pass} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
