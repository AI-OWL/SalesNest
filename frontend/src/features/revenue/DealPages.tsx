'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useReducedMotion } from 'framer-motion';
import { Activity, ArrowLeft, Briefcase, Sparkles, Users } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Segmented } from '@/features/admin-portal/AdminTabs';
import {
  Act, Area, Badge, Bone, Card, Confirm, day, Empty, Field, FOCUS_RING, human, INK, InlineError, Input, joined, LINK_BTN, Load, Modal, MUTED, num, Paged, plural,
  Row, Rows, Score, Select, Skeleton, Strong, Sub, Submit, SURFACE, Table, TD, TEXT_LINK, Toggle, useParam, useToast, when,
} from '@/features/admin-portal/ui';
import { cn } from '@/lib/utils';
import { rev, useAct, useCtx, useDealCoach, useDeals, useRev, type Bot, type Call, type Coach, type Deal, type Message, type Person, type Proof, type Touch, type Whisper } from './api';
import { FORECASTS, ProposalDialog, ReviewItem } from './ReviewPages';
import { AiTitle, blank, Btn, Bullets, Cited, Err, H3, intOrNull, money, Mood, opts, Quote, Screen, useLinks, Verdict } from './shared';
import { WhisperPanel } from './Whisper';

const ROLES = opts(['champion', 'economic_buyer', 'decision_maker', 'influencer', 'blocker', 'user', 'unknown'], human);
const str = (v: unknown) => (v == null ? '' : String(v));

function DealDialog({ deal, onClose }: { deal?: Deal; onClose: () => void }) {
  const ctx = useCtx().data;
  const router = useRouter();
  const l = useLinks();
  const [f, setF] = useState({ title: str(deal?.title), company_name: str(deal?.company_name), value: str(deal?.value), currency: deal?.currency ?? 'USD', stage: str(deal?.stage), close_date: str(deal?.close_date), probability: str(deal?.probability), forecast_category: str(deal?.forecast_category), next_step: str(deal?.next_step), status: deal?.status ?? 'open', owner_id: str(deal?.owner_id) });
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const t = (k: keyof typeof f) => ({ value: f[k], disabled: deal?.crm_synced, onChange: (e: { target: { value: string } }) => set(k)(e.target.value) });
  const save = useAct(() => {
    const own = { forecast_category: blank(f.forecast_category), next_step: blank(f.next_step), ...(ctx?.is_admin && f.owner_id ? { owner_id: f.owner_id } : {}) };
    const body = { ...own, title: f.title, company_name: blank(f.company_name), value: intOrNull(f.value), stage: blank(f.stage), close_date: blank(f.close_date), probability: intOrNull(f.probability) };
    if (!deal) return rev.post<Deal>('/deals', { ...body, currency: f.currency });
    return rev.patch<Deal>(`/deals/${deal.id}`, deal.crm_synced ? own : { ...body, status: f.status });
  }, (d) => { onClose(); if (!deal) router.push(l.deal(d.id)); });
  return (
    <Modal title={deal ? 'Edit deal' : 'New deal'} text={deal?.crm_synced ? 'Fields owned by your CRM are locked here.' : undefined} onClose={onClose} onSubmit={() => save.mutate()} submit={deal ? 'Save' : 'Create deal'} busy={save.isPending} error={save.error}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Deal name"><Input required maxLength={200} {...t('title')} /></Field>
        <Field label="Company"><Input maxLength={160} {...t('company_name')} /></Field>
        <Field label={deal ? `Value (${deal.currency})` : 'Value'}><Input type="number" min={0} step="any" {...t('value')} /></Field>
        {deal ? <Field label="Status"><Select disabled={deal.crm_synced} value={f.status} onChange={set('status')} options={opts(['open', 'won', 'lost'], human)} /></Field>
          : <Field label="Currency"><Input required pattern="[A-Za-z]{3}" maxLength={3} {...t('currency')} /></Field>}
        <Field label="Stage"><Input maxLength={120} placeholder="Open" {...t('stage')} /></Field>
        <Field label="Close date"><Input type="date" {...t('close_date')} /></Field>
        <Field label="Probability (%)"><Input type="number" min={0} max={100} {...t('probability')} /></Field>
        <Field label="Forecast"><Select value={f.forecast_category} onChange={set('forecast_category')} placeholder="Not set" options={FORECASTS} /></Field>
        {ctx?.is_admin ? <Field label="Owner" className="sm:col-span-2"><Select value={f.owner_id} onChange={set('owner_id')} placeholder={deal ? 'Unassigned' : 'Me'} options={ctx.members} /></Field> : null}
        <Field label="Next step" className="sm:col-span-2"><Input maxLength={500} value={f.next_step} onChange={(e) => set('next_step')(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

type St = 'open' | 'won' | 'lost';
export function DealsPage() {
  const [open] = useParam('deal');
  return open ? <DealPage key={open} id={open} /> : <DealList />;
}

function DealList() {
  const [s, setS] = useParam('status');
  const [adding, setAdding] = useParam('new');
  const status: St = s === 'won' || s === 'lost' ? s : 'open';
  const q = useDeals(status);
  const ctx = useCtx().data;
  const l = useLinks();
  const add = { label: 'New deal', onClick: () => setAdding('1') };
  return (
    <Screen title="Deals" meta="Open a deal for Kota’s read on risks, stakeholders, and whether the forecast holds up."
      actions={<><Segmented<St> label="Deal status" value={status} onChange={setS} options={[['open', 'Open'], ['won', 'Won'], ['lost', 'Lost']]} /><Act {...add} /></>}>
      <Card>
        <Load q={q} rows={6}>{(rows) => rows.length ? (
          <Paged items={rows} size={20}>{(page) => (
            <Table head={['Deal', 'Value', 'Stage', 'Close', 'Forecast', 'Kota’s check', 'Last contact']}>
              {page.map((d) => (
                <tr key={d.id} className="transition-colors hover:bg-[color:var(--s3)]">
                  <td className={cn(TD, 'min-w-52')}>
                    <Link href={l.deal(d.id)} className={TEXT_LINK}>{d.title}</Link>
                    <Sub>{joined(d.company_name, ctx?.is_admin && (d.owner_name ?? 'Unassigned'), d.pending_reviews ? `${d.pending_reviews} to review` : null)}</Sub>
                  </td>
                  <td className={TD}>{money(d.value, d.currency)}</td>
                  <td className={TD}>{d.stage ?? '—'}</td>
                  <td className={cn(TD, 'whitespace-nowrap')}>{day(d.close_date)}</td>
                  <td className={TD}>{human(d.forecast_category)}</td>
                  <td className={TD}>{d.forecast_verdict ? <Verdict v={d.forecast_verdict} /> : '—'}</td>
                  <td className={cn(TD, 'whitespace-nowrap')}>{day(d.last_touch_at)}</td>
                </tr>
              ))}
            </Table>
          )}</Paged>
        ) : status === 'open' ? <Empty icon={Briefcase} title="No open deals" text={ctx?.is_admin ? 'Connect your CRM to bring deals in, or add one by hand.' : 'Add a deal here, or ask an admin to connect your CRM.'} action={ctx?.is_admin ? { label: 'Connect a CRM', href: l.integrations } : add} />
          : <Empty icon={Briefcase} title={`No ${status} deals`} action={{ label: 'View open deals', onClick: () => setS(null) }} />}</Load>
      </Card>
      {adding ? <DealDialog onClose={() => setAdding(null)} /> : null}
    </Screen>
  );
}

// --- deal dialogs ---

function PersonDialog({ dealId, p, onClose }: { dealId: string; p?: Person; onClose: () => void }) {
  const [f, setF] = useState({ name: str(p?.name), title: str(p?.title), email: str(p?.email), role: p?.role ?? 'unknown', sentiment: str(p?.sentiment) });
  const t = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });
  const base = `/deals/${dealId}/stakeholders`;
  const save = useAct(() => {
    const body = { ...f, title: blank(f.title), email: blank(f.email), sentiment: intOrNull(f.sentiment) };
    return p ? rev.put(`${base}/${p.id}`, body) : rev.post(base, body);
  }, onClose);
  const del = useAct(() => rev.del(`${base}/${p!.id}`));
  return (
    <Modal title={p ? 'Edit stakeholder' : 'Add stakeholder'} onClose={onClose} onSubmit={() => save.mutate()} busy={save.isPending} error={save.error}>
      <Field label="Name"><Input required maxLength={160} {...t('name')} /></Field>
      <Field label="Job title"><Input maxLength={160} {...t('title')} /></Field>
      <Field label="Email"><Input type="email" maxLength={255} {...t('email')} /></Field>
      <Field label="Role in the deal"><Select value={f.role} onChange={(role) => setF({ ...f, role })} options={ROLES} /></Field>
      <Field label="Sentiment" hint="From -100 to 100. Leave blank and Kota will read it from calls and emails."><Input type="number" min={-100} max={100} {...t('sentiment')} /></Field>
      {p ? <div><Confirm label="Remove" title={`Remove ${p.name}?`} text="They’ll no longer appear on this deal." run={() => del.mutateAsync()} onDone={onClose} /></div> : null}
    </Modal>
  );
}

function TouchDialog({ dealId, onClose }: { dealId: string; onClose: () => void }) {
  const [f, setF] = useState({ kind: 'email', direction: 'inbound', subject: '', body: '', at: '' });
  const t = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });
  const save = useAct(() => rev.post(`/deals/${dealId}/touchpoints`, { kind: f.kind, direction: f.kind === 'email' ? f.direction : null, subject: f.subject, body: f.body, occurred_at: f.at ? new Date(f.at).toISOString() : null }), onClose);
  return (
    <Modal title="Log activity" text="Paste the real message or notes. Kota only quotes what’s recorded here." onClose={onClose} onSubmit={() => save.mutate()} submit="Log activity" busy={save.isPending} error={save.error}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type"><Select value={f.kind} onChange={(kind) => setF({ ...f, kind })} options={opts(['email', 'meeting', 'note'], human)} /></Field>
        {f.kind === 'email' ? <Field label="Direction"><Select value={f.direction} onChange={(direction) => setF({ ...f, direction })} options={[['inbound', 'From the buyer'], ['outbound', 'Sent by us']]} /></Field> : null}
      </div>
      <Field label="Subject"><Input required maxLength={300} {...t('subject')} /></Field>
      <Field label="Content"><Area required rows={7} maxLength={20000} {...t('body')} /></Field>
      <Field label="When" hint="Leave blank for now."><Input type="datetime-local" {...t('at')} /></Field>
    </Modal>
  );
}

function LinkCallDialog({ dealId, onClose }: { dealId: string; onClose: () => void }) {
  const q = useRev<Call[]>('/coaching/calls?source=real&days=180&unlinked=true');
  const [id, setId] = useState('');
  const l = useLinks();
  const save = useAct(() => rev.post(`/deals/${dealId}/calls`, { call_id: id }), onClose);
  return (
    <Modal title="Link a call" onClose={onClose} onSubmit={() => save.mutate()} submit="Link call" disabled={!id} busy={save.isPending} error={save.error}>
      <Load q={q} rows={2}>{(rows) => rows.length
        ? <Field label="Call"><Select value={id} onChange={setId} placeholder="Choose a call" options={rows.map((c) => ({ id: c.id, label: joined(c.title || 'Call', when(c.occurred_at)) }))} /></Field>
        : <Empty title="No unlinked calls" text="Real calls from the last 180 days that aren’t on a deal appear here." action={{ label: 'Upload a call', href: l.capture }} />}</Load>
    </Modal>
  );
}

function RehearseDialog({ c, onClose }: { c: Coach; onClose: () => void }) {
  const ctx = useCtx().data;
  const router = useRouter();
  const l = useLinks();
  const [screen, setScreen] = useState('');
  const [multi, setMulti] = useState(true);
  const canMulti = Boolean(ctx?.multi_party_enabled && c.stakeholders.length > 1);
  const go = useAct(() => rev.post<Bot>(`/deals/${c.deal.id}/rehearsal`, { screen_context: screen, multi_party: canMulti && multi }), (b) => { if (b.scenario_id) router.push(l.play(b.scenario_id, b.call_type)); else onClose(); });
  return (
    <Modal title="Rehearse this deal" text="Kota builds a private buyer bot from this deal’s stakeholders and history." onClose={onClose} onSubmit={() => go.mutate()} submit="Build rehearsal" busy={go.isPending} error={go.error}>
      {canMulti ? <Toggle label="Include other stakeholders" hint="One bot voices up to four more people on this deal." checked={multi} onChange={setMulti} /> : null}
      {ctx?.screen_aware_enabled ? <Field label="What you’ll show on screen" hint="Optional. Describe your slides or demo so the buyer can question them."><Area maxLength={1000} value={screen} onChange={(e) => setScreen(e.target.value)} /></Field> : null}
      {go.isPending ? <Sub>Building the rehearsal…</Sub> : !canMulti && !ctx?.screen_aware_enabled ? <p className={MUTED}>You’ll practice one-on-one with the most important stakeholder.</p> : null}
    </Modal>
  );
}

// --- deal sections ---

function People({ c, onEdit }: { c: Coach; onEdit: (p?: Person) => void }) {
  return (
    <Card title="Stakeholders" action={c.stakeholders.length ? <Btn onClick={() => onEdit()}>Add</Btn> : null}>
      {c.stakeholders.length ? (
        <ul className="flex snap-x gap-3 overflow-x-auto p-4 sm:px-5">
          {c.stakeholders.map((p) => (
            <li key={p.id} className="w-56 shrink-0 snap-start">
              <button type="button" aria-label={`Edit ${p.name}`} onClick={() => onEdit(p)} className={cn('flex h-full w-full flex-col gap-1 rounded-lg border border-[color:var(--line)] p-3 text-left transition-colors hover:bg-[color:var(--s3)]', FOCUS_RING)}>
                <span className="w-full truncate"><Strong>{p.name}</Strong></span>
                <span className="w-full truncate text-[12px] text-[color:var(--t3)]">{joined(p.role === 'unknown' ? 'Role not set' : human(p.role), p.title)}</span>
                <Mood v={p.sentiment} />
              </button>
            </li>
          ))}
        </ul>
      ) : <Empty icon={Users} title="No stakeholders yet" text="Add the people involved so Kota can spot gaps in the buying group." action={{ label: 'Add stakeholder', onClick: () => onEdit() }} />}
    </Card>
  );
}

const Claims = ({ title, items }: { title: string; items: Proof[] }) => (items.length ? <div className="flex flex-col gap-3"><H3>{title}</H3>{items.map((e, i) => <Cited key={i} e={e} />)}</div> : null);

function Analysis({ c, refresh, onLog }: { c: Coach; refresh: ReturnType<typeof useRefresh>; onLog: () => void }) {
  const a = c.coach;
  const can = c.ai_enabled && c.touchpoints.length > 0;
  return (
    <Card title={<AiTitle>Kota deal coach</AiTitle>} hint={a && c.deal.coach_at ? `Analyzed ${when(c.deal.coach_at)}` : undefined}
      action={a && can ? <Btn primary={c.coach_stale} busy={refresh.isPending} onClick={() => refresh.mutate()}>Refresh</Btn> : null}>
      {refresh.isPending && !a ? <><Sub className="px-5 pt-4">Kota is reading this deal’s activity…</Sub><Skeleton rows={3} /></> : a ? (
        <div className="flex flex-col gap-5 p-4 sm:p-5">
          {c.coach_stale ? <p className="text-[color:var(--a)]">This deal changed since the last analysis. Refresh to include it.</p> : null}
          <Err m={refresh} />
          <p className={INK}>{a.summary}</p>
          {a.next_steps.length ? <div className="flex flex-col gap-1.5"><H3>Next steps</H3><Bullets items={a.next_steps} /></div> : null}
          <Claims title="Risks" items={a.risks} />
          <Claims title="Working in your favor" items={a.strengths} />
        </div>
      ) : !c.touchpoints.length ? <Empty icon={Sparkles} title="Nothing to analyze yet" text="Link a call or log an email. Kota coaches only from recorded buyer evidence." action={{ label: 'Log activity', onClick: onLog }} />
        : !c.ai_enabled ? <Empty icon={Sparkles} title="AI coaching is off" text="An OpenAI API key needs to be configured on the server." />
        : c.coach_error || refresh.error ? <div className="p-4"><InlineError message={refresh.error?.message ?? c.coach_error!} onRetry={() => refresh.mutate()} /></div>
        : <Empty icon={Sparkles} title="No analysis available" text="Generate an analysis from the activity you can see." action={{ label: 'Analyze deal', onClick: () => refresh.mutate() }} />}
    </Card>
  );
}

const useRefresh = (id: string) => useAct(() => rev.post<Coach>(`/deals/${id}/coach/refresh`));

function Forecast({ c }: { c: Coach }) {
  const f = c.coach?.forecast;
  const d = c.deal;
  return (
    <Card title="Forecast check" hint={joined(d.forecast_category ? human(d.forecast_category) : 'No forecast set', d.probability != null ? `${d.probability}% probability` : null)} action={f ? <Verdict v={f.verdict} /> : null} pad>
      {f ? <p className={INK}>{f.reasoning}</p> : <p className={MUTED}>Kota compares the forecast with buyer evidence once this deal is analyzed.</p>}
      {f?.evidence.map((e, i) => <Cited key={i} e={e} />)}
      {c.forecast_flags.length ? <ul className="flex flex-col gap-1.5">{c.forecast_flags.map((x) => <li key={x} className={cn('flex items-baseline gap-2', MUTED)}><span aria-hidden className="size-1.5 shrink-0 -translate-y-0.5 rounded-full bg-[color:var(--a)]" />{x}</li>)}</ul> : null}
    </Card>
  );
}

function Sentiment({ c, onLog, onRefresh }: { c: Coach; onLog: () => void; onRefresh?: () => void }) {
  const reduce = useReducedMotion();
  const pts = c.sentiment.map((p) => ({ ...p, day: day(p.at) }));
  return (
    <Card title="Buyer sentiment" hint="Read from each call and message, from -100 to 100.">
      {pts.length > 1 ? (
        <div className="h-56 p-4" role="img" aria-label={`Sentiment over ${pts.length} touchpoints, latest ${pts[pts.length - 1].sentiment}`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={pts} margin={{ top: 8, right: 12, bottom: 0, left: -20 }}>
              <CartesianGrid stroke="var(--line)" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: 'var(--t3)' }} tickLine={false} axisLine={false} />
              <YAxis domain={[-100, 100]} ticks={[-100, 0, 100]} tick={{ fontSize: 11, fill: 'var(--t3)' }} tickLine={false} axisLine={false} />
              <ReferenceLine y={0} stroke="var(--t3)" strokeDasharray="3 3" />
              <Tooltip contentStyle={{ background: 'var(--s1)', border: '1px solid var(--line)', borderRadius: 8, fontSize: 12 }} labelFormatter={(_, p) => p?.[0]?.payload?.label ?? ''} />
              <Line type="monotone" dataKey="sentiment" name="Sentiment" stroke="var(--ai, var(--blue))" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={!reduce} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : pts.length ? <div className="flex flex-col gap-1 p-5"><Mood v={pts[0].sentiment} /><Sub>One reading so far, from {pts[0].label}. A trend appears after the next one.</Sub></div>
        : <Empty icon={Activity} title="No sentiment readings yet" text="Kota reads buyer sentiment from recorded calls and messages." action={onRefresh && c.touchpoints.length ? { label: 'Analyze deal', onClick: onRefresh } : { label: 'Log activity', onClick: onLog }} />}
    </Card>
  );
}

function TouchRow({ t, dealId }: { t: Touch; dealId: string }) {
  const l = useLinks();
  const del = useAct(() => rev.del(`/deals/${dealId}/touchpoints/${t.id}`));
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          {t.call_id ? <Link href={l.call(t.call_id)} className={TEXT_LINK}>{t.subject}</Link> : <Strong>{t.subject}</Strong>}
          <Sub>{joined(human(t.kind), t.direction && human(t.direction), when(t.occurred_at), t.outcome && human(t.outcome))}</Sub>
        </div>
        <div className="flex items-center gap-3">{t.sentiment != null ? <Mood v={t.sentiment} /> : null}{t.score != null ? <Score v={t.score} /> : null}</div>
      </div>
      {t.body && t.body.length > 220 ? <details className="group"><summary className={cn('cursor-pointer rounded', MUTED, FOCUS_RING)}><span className="group-open:hidden">{t.body.slice(0, 200)}… </span><span className={LINK_BTN}><span className="group-open:hidden">Show more</span><span className="hidden group-open:inline">Show less</span></span></summary><p className={cn('mt-2 whitespace-pre-wrap break-words', MUTED)}>{t.body}</p></details>
        : t.body ? <p className={cn('whitespace-pre-wrap break-words', MUTED)}>{t.body}</p> : null}
      {t.quotes?.map((q, i) => <Quote key={i}>{q}</Quote>)}
      <div className="self-start"><Confirm label={t.call_id ? 'Unlink' : 'Delete'} title={t.call_id ? 'Unlink this call?' : 'Delete this activity?'} text={t.call_id ? 'The call itself is kept.' : 'Kota will no longer use it.'} run={() => del.mutateAsync()} /></div>
    </li>
  );
}

function Chat({ c }: { c: Coach }) {
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const send = useAct((message: string) => rev.post<Message[]>(`/deals/${c.deal.id}/kota-chat`, { message }), () => setText(''));
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [c.messages.length, send.isPending]);
  const off = !c.touchpoints.length ? 'Log activity or link a call to ask Kota about this deal.' : !c.ai_enabled ? 'AI chat isn’t configured on this server.' : null;
  return (
    <Card title={<AiTitle>Ask Kota</AiTitle>}>
      <div ref={box} aria-live="polite" className="flex max-h-96 flex-col gap-3 overflow-y-auto p-4 sm:p-5">
        {!c.messages.length && !send.isPending ? <p className={MUTED}>{off ?? 'Ask about risks, stakeholders, or how to approach the next call.'}</p> : null}
        {c.messages.map((m) => (
          <div key={m.id} className={cn('max-w-[90%] rounded-lg px-3 py-2', m.role === 'user' ? 'self-end bg-[color:var(--bt)]' : 'self-start bg-[color:var(--s3)]')}>
            <p className={cn('whitespace-pre-wrap break-words', INK)}>{m.content}</p>
            {m.sources?.length ? <Sub className="mt-1">Based on: {m.sources.map((s) => human(s).toLowerCase()).join(', ')}</Sub> : null}
          </div>
        ))}
        {send.isPending ? <Sub>Kota is thinking…</Sub> : null}
      </div>
      <form className="flex flex-col gap-2 border-t border-[color:var(--line)] p-3" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send.mutate(text.trim()); }}>
        <Err m={send} />
        <div className="flex gap-2"><Input aria-label="Message Kota" placeholder="Ask about this deal" maxLength={4000} disabled={Boolean(off) || send.isPending} value={text} onChange={(e) => setText(e.target.value)} /><Submit busy={send.isPending} disabled={Boolean(off) || !text.trim()}>Send</Submit></div>
      </form>
    </Card>
  );
}

type Dlg = { k: 'edit' | 'touch' | 'call' | 'rehearse' | 'propose' } | { k: 'person'; p?: Person } | null;

export function DealPage({ id }: { id: string }) {
  const q = useDealCoach(id);
  const client = useQueryClient();
  const refresh = useRefresh(id);
  const router = useRouter();
  const l = useLinks();
  const toast = useToast();
  const [dlg, setDlg] = useState<Dlg>(null);
  const [live, setLive] = useState<Whisper | null>(null);
  const start = useAct(() => rev.post<Whisper>('/whisper/sessions', { deal_id: id }), setLive);
  const close = () => setDlg(null);
  const c = q.data;
  const d = c?.deal;
  const back = <Link href={l.deals} className={cn(LINK_BTN, 'w-fit')}><ArrowLeft className="size-3.5" aria-hidden />All deals</Link>;
  const log = () => setDlg({ k: 'touch' });
  const meta = d ? joined(d.company_name, d.owner_name, d.crm_synced && `Synced from ${human(d.provider)}`) : undefined;
  return (
    <Screen title={d?.title ?? 'Deal'} meta={d && l.admin ? <><span aria-hidden className={cn('block text-[16px] font-semibold', INK)}>{d.title}</span>{meta}</> : meta}
      actions={c ? <><Btn onClick={() => setDlg({ k: 'edit' })}>Edit</Btn><Btn disabled={!c.ai_enabled} busy={start.isPending} onClick={() => start.mutate()}>Live coaching</Btn><Btn primary disabled={!c.ai_enabled} onClick={() => setDlg({ k: 'rehearse' })}>Rehearse</Btn></> : null}>
      {back}
      <Err m={start} />
      {!c ? (q.isError ? <Card><Load q={q}>{() => null}</Load></Card> : (
        <div role="status" aria-label="Loading" className="flex flex-col gap-4">
          <div className={cn(SURFACE, 'p-5')}><Bone className="h-10 w-full" /></div>
          <div className={cn(SURFACE, 'flex gap-3 overflow-hidden p-5')}>{[0, 1, 2].map((i) => <Bone key={i} className="h-20 w-56 shrink-0" />)}</div>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className={SURFACE}><Sub className="px-5 pt-4">Loading the deal. Kota may take a moment to analyze it the first time.</Sub><Skeleton rows={5} /></div>
            <div className={SURFACE}><Skeleton height={260} /></div>
          </div>
        </div>
      )) : (
        <>
          {q.isError ? <InlineError message={`Couldn't refresh. ${q.error.message}`} onRetry={() => void q.refetch()} /> : null}
          <Card pad>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {[['Value', money(c.deal.value, c.deal.currency)], ['Stage', c.deal.stage ?? '—'], ['Status', human(c.deal.status)], ['Close date', day(c.deal.close_date)], ['Probability', num(c.deal.probability, '%')]].map(([k, v]) => (
                <div key={k} className="min-w-0"><dt className="text-[12px] text-[color:var(--t3)]">{k}</dt><dd className={cn('truncate text-[15px] font-medium tabular-nums', INK)}>{v}</dd></div>
              ))}
            </dl>
            <div className="flex flex-wrap items-end justify-between gap-3 border-t border-[color:var(--line)] pt-3">
              <dl className="flex min-w-0 flex-1 basis-72 flex-col gap-1">
                {[['Next step', c.deal.next_step || 'Not set'], ...Object.entries(c.deal.custom_fields).filter(([, v]) => typeof v === 'string' || typeof v === 'number').map(([k, v]) => [human(k), String(v)])].map(([k, v]) => (
                  <div key={k} className="flex gap-2"><dt className="shrink-0 text-[color:var(--t3)]">{k}</dt><dd className={cn('break-words', INK)}>{v}</dd></div>
                ))}
              </dl>
              <div className="flex gap-2">
                {!c.deal.crm_synced ? <Confirm label="Delete" title="Delete this deal?" text="Linked calls are kept. Pending reviews for this deal disappear." run={async () => { await rev.del(`/deals/${id}`); void client.invalidateQueries({ queryKey: ['admin-portal'], refetchType: 'none' }); }} onDone={() => { toast('Deal deleted'); router.push(l.deals); }} /> : null}
                <Btn onClick={() => setDlg({ k: 'propose' })}>Propose update</Btn>
              </div>
            </div>
          </Card>
          <People c={c} onEdit={(p) => setDlg({ k: 'person', p })} />
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="flex min-w-0 flex-col gap-4">
              <Analysis c={c} refresh={refresh} onLog={log} />
              {c.reviews.length ? <Card title="Awaiting your review" action={<Badge tone="amber">{plural(c.reviews.length, 'item')}</Badge>}><ul className="divide-y divide-[color:var(--line)]">{c.reviews.map((r) => <ReviewItem key={r.id} r={r} onDeal />)}</ul></Card> : null}
              <Sentiment c={c} onLog={log} onRefresh={c.ai_enabled && !c.coach ? () => refresh.mutate() : undefined} />
              <Card title="Activity" action={<><Btn onClick={() => setDlg({ k: 'call' })}>Link call</Btn><Btn onClick={log}>Log activity</Btn></>}>
                {c.touchpoints.length ? <Paged items={c.touchpoints} size={8}>{(page) => <ul className="divide-y divide-[color:var(--line)]">{page.map((t) => <TouchRow key={t.id} t={t} dealId={id} />)}</ul>}</Paged>
                  : <Empty icon={Activity} title="No activity yet" text="Calls, emails, and notes on this deal appear here." action={{ label: 'Link a call', onClick: () => setDlg({ k: 'call' }) }} />}
              </Card>
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              <Forecast c={c} />
              <Chat c={c} />
              {c.meetings.length ? <Card title="Upcoming meetings"><Rows>{c.meetings.map((m) => (
                <Row key={m.id}><div className="min-w-0"><Strong>{m.title}</Strong><Sub>{when(m.start_time)}</Sub></div>{m.meeting_url?.startsWith('https://') ? <a href={m.meeting_url} target="_blank" rel="noreferrer" className={TEXT_LINK}>Join</a> : null}</Row>
              ))}</Rows></Card> : null}
            </div>
          </div>
          {dlg?.k === 'edit' ? <DealDialog deal={c.deal} onClose={close} /> : null}
          {dlg?.k === 'person' ? <PersonDialog dealId={id} p={dlg.p} onClose={close} /> : null}
          {dlg?.k === 'touch' ? <TouchDialog dealId={id} onClose={close} /> : null}
          {dlg?.k === 'call' ? <LinkCallDialog dealId={id} onClose={close} /> : null}
          {dlg?.k === 'rehearse' ? <RehearseDialog c={c} onClose={close} /> : null}
          {dlg?.k === 'propose' ? <ProposalDialog deal={c.deal} people={c.stakeholders} onClose={close} /> : null}
          {live ? <WhisperPanel w={live} people={c.stakeholders} onClose={() => setLive(null)} /> : null}
        </>
      )}
    </Screen>
  );
}
