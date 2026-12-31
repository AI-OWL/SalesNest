'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { CheckCheck, FileText } from 'lucide-react';
import { Segmented } from '@/features/admin-portal/AdminTabs';
import { Act, Area, Badge, Card, Checks, Confirm, Empty, Field, human, INK, Input, joined, Load, Modal, MUTED, Paged, PRIMARY_BTN, QUIET_BTN, Row, Rows, Select, Strong, Sub, TEXT_LINK, useParam, useToast, when } from '@/features/admin-portal/ui';
import { cn } from '@/lib/utils';
import { rev, useAct, useCtx, useRev, type Collateral, type Deal, type Payload, type Person, type Review } from './api';
import { Btn, Cited, Err, intOrNull, opts, Screen, useLinks } from './shared';

export const FORECASTS = opts(['pipeline', 'best_case', 'commit', 'closed', 'omitted'], human);
const CRM = opts(['next_steps', 'pain_points', 'decision_maker', 'budget', 'close_date_risk', 'close_date', 'value'], human);
const KIND: Record<Review['kind'], string> = { email: 'Email', crm_field: 'Deal update', forecast: 'Forecast' };
const FROM: Record<string, string> = { kota: 'Suggested by Kota', manual: 'Added manually', whisper: 'From live coaching', crm_autofill: 'CRM auto-fill' };
const DONE: Record<string, string> = { applied: 'Applied to the deal', synced: 'Synced to your CRM', sent: 'Email sent', manual: 'Approved. Send it from your own mailbox.', failed: 'Delivery failed' };

const mailto = (p: Payload) => `mailto:${(p.to ?? []).map(encodeURIComponent).join(',')}?subject=${encodeURIComponent(p.subject ?? '')}&body=${encodeURIComponent(p.body ?? '')}`;

// Approving removes the item from the list, so the send link lives above it.
let outbox: Payload | null = null;
const watchers = new Set<() => void>();
const setOutbox = (p: Payload | null) => { outbox = p; watchers.forEach((w) => w()); };
const watch = (w: () => void) => { watchers.add(w); return () => { watchers.delete(w); }; };

function useDecided() {
  const toast = useToast();
  return (r: Review) => {
    if (r.delivery_status === 'manual') setOutbox(r.proposed_payload);
    else toast(r.status === 'rejected' ? 'Rejected' : DONE[r.delivery_status ?? ''] ?? 'Approved');
  };
}

export function Outbox() {
  const p = useSyncExternalStore(watch, () => outbox, () => null);
  useEffect(() => () => setOutbox(null), []);
  if (!p) return null;
  return (
    <Modal title="Email approved" text="Send it from your own mailbox. You can find it again under Approved in the review queue." onClose={() => setOutbox(null)}>
      <PayloadView kind="email" p={p} />
      <div className="flex justify-end gap-2">
        <Btn onClick={() => setOutbox(null)}>Later</Btn>
        <a href={mailto(p)} className={PRIMARY_BTN} onClick={() => setTimeout(() => setOutbox(null))}>Open in email</a>
      </div>
    </Modal>
  );
}

function PayloadView({ kind, p }: { kind: Review['kind']; p: Payload }) {
  const rows: [string, string][] = kind === 'email' ? [['To', (p.to ?? []).join(', ')], ['Subject', p.subject ?? '']]
    : kind === 'forecast' ? [['Forecast', human(p.forecast_category)], ...(p.probability != null ? [['Probability', `${p.probability}%`] as [string, string]] : [])]
    : (p.fields ?? []).map((f) => [human(f.field), String(f.value ?? '')]);
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-[color:var(--line)] p-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {rows.map(([k, v], i) => <div key={i} className="contents"><dt className="text-[color:var(--t3)]">{k}</dt><dd className={cn('break-words', INK)}>{v}</dd></div>)}
      </dl>
      {kind === 'email' ? <p className={cn('max-h-60 overflow-y-auto whitespace-pre-wrap break-words border-t border-[color:var(--line)] pt-2', MUTED)}>{p.body}</p> : null}
    </div>
  );
}

/** Edits a queued proposal, or creates one when `deal` is given. */
export function ProposalDialog({ item, deal, people, onClose }: { item?: Review; deal?: Deal; people?: Person[]; onClose: () => void }) {
  const toast = useToast();
  const decided = useDecided();
  const p = item?.proposed_payload ?? {};
  const [kind, setKind] = useState<Review['kind']>(item?.kind ?? 'crm_field');
  const [title, setTitle] = useState('');
  const [to, setTo] = useState(p.to ?? []);
  const [subject, setSubject] = useState(p.subject ?? '');
  const [body, setBody] = useState(p.body ?? '');
  const [fields, setFields] = useState(p.fields ?? [{ field: 'next_steps', value: '' }]);
  const [fc, setFc] = useState(p.forecast_category ?? deal?.forecast_category ?? 'pipeline');
  const [prob, setProb] = useState(p.probability == null ? '' : String(p.probability));
  const payload: Payload = kind === 'email' ? { to, subject, body } : kind === 'crm_field' ? { fields } : { forecast_category: fc, probability: intOrNull(prob) };
  const save = useAct(() => item ? rev.post<Review>(`/review-queue/${item.id}/approve`, { proposed_payload: payload })
    : rev.post<Review>('/review-queue', { deal_id: deal!.id, kind, title, proposed_payload: payload }),
  (r) => { if (item) decided(r); else toast('Added to the review queue'); onClose(); });
  const emails = (people ?? []).filter((x) => x.email).map((x) => ({ id: x.email!, label: `${x.name} (${x.email})` }));
  const crm = deal?.crm_synced ? CRM.slice(0, 5) : CRM;
  const edit = (i: number, x: Partial<(typeof fields)[0]>) => setFields((all) => all.map((f, j) => (j === i ? { ...f, ...x } : f)));
  return (
    <Modal title={item ? 'Edit and approve' : 'Propose an update'} text={item ? item.title : 'It goes to the review queue and applies once approved.'} onClose={onClose} onSubmit={() => save.mutate()}
      submit={item ? 'Approve' : 'Add to queue'} busy={save.isPending} error={save.error} disabled={kind === 'email' && !to.length}>
      {!item ? <>
        <Field label="Type"><Select value={kind} onChange={(v) => setKind(v as Review['kind'])} options={Object.entries(KIND)} /></Field>
        <Field label="Title"><Input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      </> : null}
      {kind === 'email' ? <>
        {item ? <Sub>To: {to.join(', ')}</Sub> : emails.length ? <div className="flex flex-col gap-1.5"><span className="text-[12px] font-medium">To</span><Checks max={5} options={emails} value={to} onChange={setTo} /></div>
          : <Sub>Add a stakeholder with an email address to this deal first.</Sub>}
        <Field label="Subject"><Input required maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
        <Field label="Message"><Area required rows={8} maxLength={10000} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
      </> : null}
      {kind === 'crm_field' ? fields.map((f, i) => (
        <div key={i} className="grid gap-3 sm:grid-cols-2">
          <Field label="Field"><Select disabled={Boolean(item)} value={f.field} onChange={(field) => edit(i, { field, value: '' })} options={crm} /></Field>
          <Field label="New value"><Input required maxLength={1000} type={f.field === 'close_date' ? 'date' : f.field === 'value' ? 'number' : 'text'} min={0} step="any" value={f.value} onChange={(e) => edit(i, { value: e.target.value })} /></Field>
        </div>
      )) : null}
      {kind === 'forecast' ? <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Forecast"><Select value={fc} onChange={setFc} options={FORECASTS} /></Field>
        <Field label="Probability (%)"><Input type="number" min={0} max={100} placeholder="Unchanged" value={prob} onChange={(e) => setProb(e.target.value)} /></Field>
      </div> : null}
    </Modal>
  );
}

export function ReviewItem({ r, onDeal }: { r: Review; onDeal?: boolean }) {
  const l = useLinks();
  const decided = useDecided();
  const ctx = useCtx().data;
  const [editing, setEditing] = useState(false);
  const act = useAct((a: 'approve' | 'reject') => rev.post<Review>(`/review-queue/${r.id}/${a}`), decided);
  const pending = r.status === 'pending';
  const effect = r.writes_to_crm ? 'Approving writes this to your CRM.' : r.kind === 'email' ? (ctx?.email_enabled ? 'Approving sends this email.' : 'Approving gives you a link to send it from your own mailbox.') : 'Approving updates this deal in SalesNest.';
  return (
    <li className="flex flex-col gap-3 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Strong>{r.title}</Strong>
          <Sub>{joined(KIND[r.kind], FROM[r.source] ?? human(r.source), when(r.decided_at ?? r.created_at))}{onDeal ? null : <> · <Link href={l.deal(r.deal_id)} className={cn(TEXT_LINK, 'text-[12px]')}>{r.deal_title}</Link></>}</Sub>
        </div>
        {r.delivering ? <Badge tone="blue">Delivering</Badge> : r.delivery_status === 'failed' ? <Badge tone="red">Failed</Badge> : !pending ? <Badge tone={r.status === 'approved' ? 'green' : 'gray'}>{human(r.status)}</Badge> : null}
      </div>
      <PayloadView kind={r.kind} p={r.proposed_payload} />
      {r.evidence.map((e, i) => <Cited key={i} e={e} />)}
      {r.delivery_error && !act.error ? <p className="text-[color:var(--r)]">{r.delivery_error}</p> : null}
      <Err m={act} />
      {pending ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Sub>{effect}</Sub>
          <div className="flex flex-wrap gap-2">
            <Btn disabled={act.isPending || r.delivering} onClick={() => act.mutate('reject')}>Reject</Btn>
            {r.editable ? <Btn disabled={act.isPending || r.delivering} onClick={() => setEditing(true)}>Edit</Btn> : null}
            <Btn primary busy={act.isPending && act.variables === 'approve'} disabled={act.isPending} onClick={() => act.mutate('approve')}>{r.delivery_status === 'failed' ? 'Retry' : 'Approve'}</Btn>
          </div>
        </div>
      ) : r.delivery_status ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Sub>{DONE[r.delivery_status]}</Sub>
          {r.delivery_status === 'manual' ? <a href={mailto(r.proposed_payload)} className={QUIET_BTN}>Open in email</a> : null}
        </div>
      ) : null}
      {editing ? <ProposalDialog item={r} onClose={() => setEditing(false)} /> : null}
    </li>
  );
}

type St = Review['status'];
export function ReviewPage() {
  const [s, setS] = useParam('status');
  const status: St = s === 'approved' || s === 'rejected' ? s : 'pending';
  const q = useRev<Review[]>(`/review-queue?status=${status}`);
  const l = useLinks();
  return (
    <Screen title="Review Queue" meta="Updates proposed from calls and deals wait here for approval, unless an admin turned on CRM auto-sync."
      actions={<Segmented<St> label="Status" value={status} onChange={setS} options={[['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected']]} />}>
      <Card>
        <Load q={q} rows={5}>{(rows) => rows.length ? <Paged items={rows} size={10}>{(page) => <ul className="divide-y divide-[color:var(--line)]">{page.map((r) => <ReviewItem key={r.id} r={r} />)}</ul>}</Paged>
          : <Empty icon={CheckCheck} title={status === 'pending' ? 'You’re all caught up' : `Nothing ${status} yet`} text="Kota suggests follow-ups and deal updates after analyzing a deal’s calls and emails." action={{ label: 'Open deals', href: l.deals }} />}</Load>
      </Card>
    </Screen>
  );
}

// --- collateral ---

function NewCollateral({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState({ title: '', description: '', url: '' });
  const t = (k: keyof typeof f) => ({ required: true, value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });
  const save = useAct(() => rev.post('/whisper/collateral', f), onClose);
  return (
    <Modal title="Approve collateral" onClose={onClose} onSubmit={() => save.mutate()} submit="Approve" busy={save.isPending} error={save.error}>
      <Field label="Title"><Input maxLength={160} {...t('title')} /></Field>
      <Field label="When to use it" hint="Live coaching uses this to decide when to suggest it."><Area maxLength={600} {...t('description')} /></Field>
      <Field label="Link"><Input type="url" pattern="https://.*" placeholder="https://" maxLength={2000} {...t('url')} /></Field>
    </Modal>
  );
}

export function CollateralPage() {
  const q = useRev<Collateral[]>('/whisper/collateral');
  const ctx = useCtx().data;
  const can = Boolean(ctx?.is_admin && ctx.sees_all);
  const [adding, setAdding] = useState(false);
  const del = useAct((id: string) => rev.del(`/whisper/collateral/${id}`));
  return (
    <Screen title="Collateral" meta="Customer-facing material live coaching can suggest during a call." actions={can ? <Act label="Add collateral" onClick={() => setAdding(true)} /> : null}>
      <Card>
        <Load q={q}>{(rows) => rows.length ? <Rows>{rows.map((c) => (
          <Row key={c.id}>
            <div className="min-w-0 flex-1 basis-72"><a href={c.url} target="_blank" rel="noreferrer" className={TEXT_LINK}>{c.title}</a><p className={MUTED}>{c.description}</p></div>
            {can ? <Confirm label="Remove" title={`Remove ${c.title}?`} text="Live coaching will stop suggesting it." run={() => del.mutateAsync(c.id)} /> : null}
          </Row>
        ))}</Rows> : <Empty icon={FileText} title="No approved collateral" text={can ? 'Add case studies, pricing sheets, or security docs reps can send.' : 'An admin with access to all workspace data can add collateral.'} action={can ? { label: 'Add collateral', onClick: () => setAdding(true) } : undefined} />}</Load>
      </Card>
      {adding ? <NewCollateral onClose={() => setAdding(false)} /> : null}
    </Screen>
  );
}
