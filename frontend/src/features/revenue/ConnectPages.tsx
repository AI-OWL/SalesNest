'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { KeyRound, Plug } from 'lucide-react';
import { ToolLogo } from '@/components/company-dna/dnaUi';
import { Segmented } from '@/features/admin-portal/AdminTabs';
import { needsMigration } from '@/features/admin-portal/api';
import type { Option } from '@/features/admin-portal/types';
import { Act, Area, Badge, Bone, Card, Checks, Confirm, day, Empty, Field, human, INK, InlineError, Input, joined, Load, Modal, MUTED, NumField, QUIET_BTN, Row, Rows, Select, Strong, Sub, SURFACE, TEXT_LINK, Toggle, useParam, useToast, when, type Tone } from '@/features/admin-portal/ui';
import { cn } from '@/lib/utils';
import { qs, rev, useAct, useCatalog, useCtx, useRev, type Catalog, type Config, type Connected, type DocPick, type Integration, type Mcp, type McpKey } from './api';
import { Meetings } from './CoachingPages';
import { CrmReviews, McpActivity, McpSetup, SHARING, SyncedDocs, WebhookHealth } from './HubPanels';
import { Btn, CopyBox, Err, H3, Screen, useLinks } from './shared';

// [tab id, label, categories or providers]
const GROUPS: [string, string, string[]][] = [
  ['crm', 'CRM', ['crm']], ['recorders', 'Call Recorders & Dialers', ['recorder']], ['calendars', 'Calendars & Meetings', ['calendar', 'zoom', 'google_meet', 'ms_teams']],
  ['messaging', 'Messaging', ['messaging']], ['knowledge', 'Knowledge Base', ['knowledge']], ['lms', 'LMS & SSO', ['lms']], ['mcp', 'MCP & API', ['api']],
];
const inGroup = (i: Integration, [, , cs]: (typeof GROUPS)[number]) => cs.includes(i.category) || cs.includes(i.provider);
const VIEW_TAB: Record<string, string> = { reviews: 'crm', meetings: 'calendars' };
const STATUS: Record<string, [string, Tone]> = { connected: ['Connected', 'green'], syncing: ['Syncing', 'blue'], error: ['Error', 'red'], disconnected: ['Not connected', 'gray'] };
const GRID = 'grid gap-3 md:grid-cols-2 xl:grid-cols-3';
const base = (i: Integration) => `/integrations/${i.provider}`;

function Secret({ title, value, onClose }: { title: string; value: string; onClose: () => void }) {
  return (
    <Modal title={title} text="Copy it now. It won’t be shown again." onClose={onClose}>
      <CopyBox label={title} value={value} />
      <div className="flex justify-end"><Btn primary onClick={onClose}>Done</Btn></div>
    </Modal>
  );
}

function ConnectDialog({ i, onClose, onDone }: { i: Integration; onClose: () => void; onDone: (r: Connected) => void }) {
  const path = usePathname();
  const [useKey, setUseKey] = useState(!i.oauth_ready);
  const [f, setF] = useState<Record<string, string>>({});
  const fields = useKey ? i.key_fields : i.connect_fields;
  const go = useAct(() => rev.post<Connected>(`${base(i)}/connect`, { fields: f, use_key: useKey, return_to: path }), (r) => (r.auth_url ? window.location.assign(r.auth_url) : onDone(r)));
  return (
    <Modal title={`Connect ${i.name}`} text={i.auth_scope === 'personal_oauth' ? 'This connects your own account.' : 'This connects for the whole workspace.'} onClose={onClose}
      onSubmit={() => go.mutate()} submit={useKey ? 'Connect' : `Continue to ${i.name}`} busy={go.isPending || Boolean(go.data?.auth_url)} error={go.error}>
      {i.oauth_ready && i.key_ready ? <Segmented label="How to connect" value={useKey ? 'key' : 'oauth'} onChange={(v) => { setUseKey(v === 'key'); setF({}); go.reset(); }} options={[['oauth', 'Sign in'], ['key', 'API key']]} /> : null}
      {useKey && i.key_help ? <p className={MUTED}>{i.key_help}</p> : null}
      {fields.map((x) => (
        <Field key={x.key} label={x.label} hint={x.hint || undefined}>
          <Input type={x.secret ? 'password' : 'text'} autoComplete="off" required={x.required} maxLength={2000} value={f[x.key] ?? ''} onChange={(e) => setF({ ...f, [x.key]: e.target.value })} />
        </Field>
      ))}
      {!fields.length ? <p className={MUTED}>{useKey ? i.description : `You’ll sign in to ${i.name} and come back here.`}</p> : null}
    </Modal>
  );
}

function Docs({ i, value, onChange }: { i: Integration; value: DocPick[]; onChange: (v: DocPick[]) => void }) {
  const ctx = useCtx().data;
  const [text, setText] = useState('');
  const [term, setTerm] = useState('');
  const q = useRev<Option[]>(`${base(i)}/options${qs({ q: term })}`, { once: true, keep: true });
  const share = ctx?.is_admin && ctx.sees_all ? [...SHARING, ['workspace', 'Whole workspace'] as [string, string]] : SHARING;
  const picked = new Set(value.map((d) => d.id));
  return (
    <div className="flex flex-col gap-2">
      <H3>Documents ({value.length}/25)</H3>
      <Sub>Kota and your bots only use the documents you pick, and only for the people you choose.</Sub>
      {value.map((d) => (
        <div key={d.id} className="flex flex-wrap items-center gap-2">
          <span className={cn('min-w-0 flex-1 basis-40 truncate', INK)}>{d.title || d.id}</span>
          <Select label={`Who can use ${d.title}`} className="w-52" value={d.sharing} options={share} onChange={(sharing) => onChange(value.map((x) => (x.id === d.id ? { ...x, sharing } : x)))} />
          <Btn onClick={() => onChange(value.filter((x) => x.id !== d.id))}>Remove</Btn>
        </div>
      ))}
      <div className="flex gap-2">
        <Input aria-label="Search documents" placeholder="Search documents" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setTerm(text.trim()); } }} /><Btn onClick={() => setTerm(text.trim())}>Search</Btn>
      </div>
      <Load q={q} rows={2}>{(rows) => {
        const left = rows.filter((o) => !picked.has(o.id));
        return left.length ? (
          <ul className="max-h-52 divide-y divide-[color:var(--line)] overflow-y-auto rounded-lg border border-[color:var(--line)]">
            {left.map((o) => <li key={o.id} className="flex items-center justify-between gap-2 px-3 py-1.5"><span className="truncate">{o.label}</span><Btn disabled={value.length >= 25} onClick={() => onChange([...value, { id: o.id, title: o.label.slice(0, 200), sharing: 'private' }])}>Add</Btn></li>)}
          </ul>
        ) : <Sub>{term ? 'No other documents match.' : 'No other documents found.'}</Sub>;
      }}</Load>
    </div>
  );
}

function Settings({ i, cat }: { i: Integration; cat: Catalog }) {
  const toast = useToast();
  const [c, setC] = useState<Config>(i.config ?? {});
  const set = (x: Config) => setC((v) => ({ ...v, ...x }));
  const needs = ['crm', 'calendar', 'messaging'].includes(i.category);
  const q = useRev<Option[]>(needs ? `${base(i)}/options` : null, { once: true });
  const save = useAct((body: Config) => rev.patch(`${base(i)}/config`, body), () => toast('Settings saved'));
  const submit = () => {
    const body: Config = i.category === 'crm' ? { approval_mode: c.approval_mode ?? 'review', field_mapping: c.field_mapping ?? {} }
      : i.category === 'calendar' ? { calendars: c.calendars ?? [], briefs_enabled: c.briefs_enabled ?? true }
      : i.category === 'messaging' ? { brief_delivery: c.brief_delivery, brief_channel_id: c.brief_channel_id || null, digest_channel_id: c.digest_channel_id || null }
      : i.category === 'knowledge' ? { documents: c.documents ?? [] }
      : { scorecard_id: c.scorecard_id || null, auto_drills: c.auto_drills ?? true, min_duration_seconds: c.min_duration_seconds ?? 0 };
    save.mutate(body);
  };
  // Keep saved choices selectable even when the provider no longer lists them.
  const withSaved = (rows: Option[], ...ids: (string | null | undefined)[]) => [...rows, ...ids.filter((x): x is string => Boolean(x) && !rows.some((r) => r.id === x)).map((id) => ({ id, label: id }))];
  if (i.category === 'lms') return null;
  const map = c.field_mapping ?? {};
  return (
    <div className="flex flex-col gap-4">
      {i.category === 'crm' ? <>
        <div className="flex flex-col gap-1.5">
          <H3>Write-back approval</H3>
          <Segmented label="Write-back approval" value={c.approval_mode ?? 'review'} onChange={(approval_mode) => set({ approval_mode })} options={[['review', 'Needs rep review'], ['auto', 'Auto-sync']]} />
          <Sub>{c.approval_mode === 'auto' ? `Updates from calls in the last two days go straight to ${i.name}. Each one is recorded in the audit log, and failed writes wait for review.` : 'Updates wait in the review queue until the deal owner or a manager approves them.'}</Sub>
        </div>
        <H3>Field mapping</H3>
        <Sub>Choose where each insight from a call is written in {i.name}.</Sub>
        <Load q={q} rows={3}>{(rows) => cat.crm_fields.map((f) => (
          <Field key={f.id} label={f.label}><Select value={map[f.id] ?? ''} placeholder="Don’t write" options={withSaved(rows, map[f.id])}
            onChange={(v) => { const next = { ...map }; if (v) next[f.id] = v; else delete next[f.id]; set({ field_mapping: next }); }} /></Field>
        ))}</Load>
      </> : null}
      {i.category === 'calendar' ? <>
        <div className="flex flex-col gap-1.5"><H3>Calendars</H3><Sub>Leave all unchecked to use your main calendar. Only meetings with outside guests are synced.</Sub>
          <Load q={q} rows={2}>{(rows) => <Checks max={10} options={withSaved(rows, ...(c.calendars ?? []))} value={c.calendars ?? []} onChange={(calendars) => set({ calendars })} />}</Load></div>
        <Toggle label="Pre-call briefs" hint="Send a brief with three hard questions and a voice rehearsal 30–60 minutes before each meeting matched to a deal." checked={c.briefs_enabled ?? true} onChange={(briefs_enabled) => set({ briefs_enabled })} />
      </> : null}
      {i.category === 'messaging' ? (
        <Load q={q} rows={3}>{(rows) => <>
          <Field label="Send pre-call briefs"><Select value={c.brief_delivery ?? 'dm'} onChange={(brief_delivery) => set({ brief_delivery })} options={[['dm', 'Direct message to the rep'], ['channel', 'To a channel']]} /></Field>
          {c.brief_delivery === 'channel' ? <Field label="Brief channel"><Select value={c.brief_channel_id ?? ''} placeholder="Choose a channel" options={withSaved(rows, c.brief_channel_id)} onChange={(brief_channel_id) => set({ brief_channel_id })} /></Field> : null}
          <Field label="Digest channel" hint="Where coaching digests and deal risk alerts go."><Select value={c.digest_channel_id ?? ''} placeholder="None" options={withSaved(rows, c.digest_channel_id)} onChange={(digest_channel_id) => set({ digest_channel_id })} /></Field>
        </>}</Load>
      ) : null}
      {i.category === 'recorder' || i.category === 'api' ? <>
        <Field label="Scorecard"><Select value={c.scorecard_id ?? ''} placeholder="Match automatically" options={cat.scorecards} onChange={(scorecard_id) => set({ scorecard_id })} /></Field>
        <Field label="Skip calls shorter than (seconds)"><NumField max={3600} value={c.min_duration_seconds ?? 0} onChange={(min_duration_seconds) => set({ min_duration_seconds })} /></Field>
        <Toggle label="Assign drills automatically" hint="Create a 3–5 minute drill, preloaded with any objection the rep missed, when a skill falls below threshold." checked={c.auto_drills ?? true} onChange={(auto_drills) => set({ auto_drills })} />
      </> : null}
      {i.category === 'knowledge' ? <Docs i={i} value={c.documents ?? []} onChange={(documents) => set({ documents })} /> : null}
      <Err m={save} />
      <div><Btn primary busy={save.isPending} disabled={(needs && !q.data) || Number.isNaN(c.min_duration_seconds) || (c.brief_delivery === 'channel' && !c.brief_channel_id)} onClick={submit}>Save settings</Btn></div>
    </div>
  );
}

function Digest() {
  const toast = useToast();
  const [days, setDays] = useState(7);
  const [note, setNote] = useState('');
  const [kind, setKind] = useState('coaching');
  const send = useAct(() => rev.post('/integrations/slack/digest', { kind, days, note }), () => { toast('Sent to Slack'); setNote(''); });
  return (
    <div className="flex flex-col gap-3">
      <H3>Send a digest now</H3>
      <Segmented label="What to send" value={kind} onChange={(v) => { setKind(v); send.reset(); }} options={[['coaching', 'Coaching digest'], ['deal_risk', 'Deal risk alert']]} />
      {kind === 'coaching' ? <Field label="Days covered"><NumField min={1} max={90} value={days} onChange={setDays} /></Field> : <Sub>Posts up to eight open deals with risk signals, largest first.</Sub>}
      <Field label="Note"><Area rows={2} maxLength={1000} placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <Err m={send} />
      <div><Btn busy={send.isPending} disabled={!(days >= 1 && days <= 90)} onClick={() => send.mutate()}>{kind === 'coaching' ? 'Send digest' : 'Send alert'}</Btn></div>
    </div>
  );
}

function Manage({ i, cat, onClose, onReconnect }: { i: Integration; cat: Catalog; onClose: () => void; onReconnect: () => void }) {
  const [secret, setSecret] = useState<string | null>(null);
  const rotate = useAct(() => rev.post<{ webhook_secret: string }>(`${base(i)}/webhook-secret`), (r) => setSecret(r.webhook_secret));
  const drop = useAct(() => rev.del(base(i)));
  return (
    <Modal side wide title={i.name} text={joined(i.account, i.last_synced_at && `Last synced ${when(i.last_synced_at)}`) || undefined} onClose={onClose}>
      {i.error_message ? <><InlineError message={i.error_message} /><div><Btn onClick={onReconnect}>Reconnect</Btn></div></> : null}
      <Settings i={i} cat={cat} />
      {i.provider === 'slack' && i.config?.digest_channel_id ? <Digest /> : null}
      {i.webhook_url ? (
        <div className="flex flex-col gap-3 border-t border-[color:var(--line)] pt-4">
          <div className="flex items-center gap-2"><H3>Webhook</H3><Badge tone={i.webhook_active ? 'green' : 'gray'}>{i.webhook_active ? 'Active' : 'Not set up'}</Badge></div>
          {i.webhook_mode !== 'push' ? <><p className={MUTED}>{i.webhook_help}</p><CopyBox label="Webhook URL" value={i.webhook_url} /></> : <p className={MUTED}>{i.name} notifies SalesNest automatically.</p>}
          {i.webhook_mode === 'hook' ? <>
            <Sub>Sign each request with X-SalesNest-Timestamp (Unix seconds) and X-SalesNest-Signature: sha256= followed by the hex HMAC-SHA256 of “timestamp.body”.</Sub>
            {secret ? <><CopyBox label="Signing secret" value={secret} /><Sub>Copy this secret now. It won’t be shown again.</Sub></>
              : <div><Confirm label="New secret" title="Replace the signing secret?" text="Requests signed with the old secret will be rejected." run={() => rotate.mutateAsync()} /></div>}
          </> : null}
          <WebhookHealth i={i} />
        </div>
      ) : null}
      <div className="border-t border-[color:var(--line)] pt-4"><Confirm label="Disconnect" title={`Disconnect ${i.name}?`} text="Stored credentials are deleted and syncing stops." run={() => drop.mutateAsync()} onDone={onClose} /></div>
    </Modal>
  );
}

function IntegrationCard({ i, onConnect, onManage }: { i: Integration; onConnect: () => void; onManage: () => void }) {
  const toast = useToast();
  const sync = useAct(() => rev.post<Integration>(`${base(i)}/sync?background=true`), (r) => toast(r?.status === 'error' ? `${i.name} couldn’t sync` : r?.status === 'syncing' ? `Syncing ${i.name}` : `${i.name} synced`, r?.status === 'error' ? 'error' : 'success'));
  const on = i.status !== 'disconnected';
  const ready = i.oauth_ready || i.key_ready;
  const st = STATUS[i.status];
  return (
    <article className={cn(SURFACE, 'flex min-h-[150px] flex-col gap-2 p-4')}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3"><ToolLogo id={i.provider} /><div className="min-w-0"><h3 className={cn('text-[14px] font-medium', INK)}>{i.name}</h3><Badge>{i.auth_scope === 'personal_oauth' ? 'Personal OAuth' : 'Workspace'}</Badge></div></div>
        {st ? <Badge tone={st[1]}>{st[0]}</Badge> : null}
      </div>
      <p className={cn('flex-1', MUTED)}>{i.description}</p>
      {i.account ? <Sub className="truncate">{i.account}</Sub> : null}
      {i.error_message ? <p className="text-[12px] text-[color:var(--r)]">{i.error_message}</p> : null}
      <Err m={sync} />
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
        <Sub>{on ? (i.syncs ? (i.last_synced_at ? `Synced ${when(i.last_synced_at)}` : 'Not synced yet') : 'Receives webhooks') : !i.can_manage ? 'An admin connects this' : !ready ? 'Not set up on this server' : ''}</Sub>
        {i.can_manage ? <div className="flex gap-2">
          {on ? <>{i.syncs ? <Btn busy={sync.isPending || i.status === 'syncing'} onClick={() => sync.mutate()} aria-label={`Sync ${i.name} now`}>Sync Now</Btn> : null}<Btn onClick={onManage} aria-label={`Manage ${i.name}`}>Manage</Btn></>
            : ready ? <Btn onClick={onConnect} aria-label={`Connect ${i.name}`}>Connect</Btn> : null}
        </div> : null}
      </div>
    </article>
  );
}

const canConnect = (i: Integration) => i.can_manage && i.status === 'disconnected' && (i.oauth_ready || i.key_ready);

/** Cards plus the connect, manage, and secret dialogs they open. */
function useTools(cat: Catalog | undefined) {
  const [open, setOpen] = useParam('manage');
  const [connecting, setConnecting] = useState<Integration | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const toast = useToast();
  const managed = cat?.integrations.find((i) => i.provider === open && i.id);
  const cards = (rows: Integration[], grid = GRID) => <div className={grid}>{rows.map((i) => <IntegrationCard key={i.provider} i={i} onConnect={() => setConnecting(i)} onManage={() => setOpen(i.provider)} />)}</div>;
  const start = (rows: Integration[]) => {
    const mine = rows.find((i) => i.id);
    const next = rows.find(canConnect);
    return mine ? () => setOpen(mine.provider) : next ? () => setConnecting(next) : undefined;
  };
  const dialogs = <>
    {connecting ? <ConnectDialog i={connecting} onClose={() => setConnecting(null)} onDone={(r) => { setConnecting(null); toast(`${connecting.name} connected`); if (r.webhook_secret) setSecret(r.webhook_secret); else setOpen(connecting.provider); }} /> : null}
    {secret ? <Secret title="Signing secret" value={secret} onClose={() => setSecret(null)} /> : null}
    {cat && managed && !connecting ? <Manage key={managed.provider} i={managed} cat={cat} onClose={() => setOpen(null)} onReconnect={() => setConnecting(managed)} /> : null}
  </>;
  return { cards, start, dialogs, connect: setConnecting };
}

function Tools({ tab, above }: { tab: string; above?: ReactNode }) {
  const q = useCatalog();
  const t = useTools(q.data);
  if (!q.data) {
    return q.isError ? <Card><Load q={q}>{() => null}</Load></Card>
      : <div role="status" aria-label="Loading" className={GRID}>{Array.from({ length: 6 }, (_, n) => <div key={n} className={cn(SURFACE, 'flex h-[150px] flex-col gap-3 p-4')}><Bone className="h-5 w-32" /><Bone className="h-4 w-full" /><Bone className="mt-auto h-8 w-24" /></div>)}</div>;
  }
  const all = q.data.integrations;
  const group = GROUPS.find(([id]) => id === tab);
  const shown = group ? all.filter((i) => inGroup(i, group)) : all;
  const first = shown.find(canConnect);
  const none = !shown.some((i) => i.status !== 'disconnected');
  return (
    <>
      {q.isError ? <InlineError message={`Couldn't refresh. ${q.error.message}`} onRetry={() => void q.refetch()} /> : null}
      {above}
      {none && !above ? <Card><Empty icon={Plug} title="No integrations connected yet" text={first ? 'Connect a tool to bring real work into coaching.' : 'None of these tools are available for you to connect yet.'} action={first ? { label: `Connect ${first.name}`, onClick: () => t.connect(first) } : undefined} /></Card> : null}
      {above ? <h2 className={cn('text-[14px]', INK)}>Inbound API</h2> : null}
      {group ? t.cards(shown) : GROUPS.map((g) => {
        const rows = all.filter((i) => GROUPS.find((x) => inGroup(i, x)) === g);
        return rows.length ? <section key={g[0]} className="flex flex-col gap-2"><h2 className={cn('text-[14px]', INK)}>{g[1]}</h2>{t.cards(rows)}</section> : null;
      })}
      {tab === 'crm' ? <CrmReviews /> : tab === 'calendars' ? <Meetings /> : tab === 'knowledge' ? <SyncedDocs onAdd={t.start(shown)} /> : null}
      {tab === 'lms' ? <Sub>Single sign-on isn’t offered as a connection here. Members sign in with their SalesNest account.</Sub> : null}
      {t.dialogs}
    </>
  );
}

/** Drive and Notion sync on Knowledge Base → Connectors. Hidden until the migration is applied. */
export function SyncedKnowledge() {
  const q = useCatalog();
  const t = useTools(q.data);
  if (needsMigration(q.error) || (!q.data && !q.isError)) return null;
  const rows = q.data?.integrations.filter((i) => i.category === 'knowledge') ?? [];
  return (
    <section aria-label="Synced knowledge" className="flex min-w-0 flex-col gap-3">
      <div>
        <h2 className={cn('text-[15px]', INK)}>Synced knowledge</h2>
        <p className="mt-0.5 text-[13px] text-[color:var(--t3)]">Keep chosen documents in sync for Kota and buyer bots, with access set per document.</p>
      </div>
      {q.data ? <>{t.cards(rows, 'grid gap-3 md:grid-cols-2')}<SyncedDocs onAdd={t.start(rows)} /></> : <Card><Load q={q}>{() => null}</Load></Card>}
      {t.dialogs}
    </section>
  );
}

// --- MCP ---

export const SCOPES: [string, string][] = [['read_only', 'Read only'], ['read_write', 'Read and write']];
const scopeName = (s: string) => SCOPES.find(([k]) => k === s)?.[1] ?? human(s);

function NewKey({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState('read_only');
  const make = useAct(() => rev.post<McpKey>('/integrations/mcp/keys', { name, scopes }));
  if (make.data?.key) return <Secret title="API key" value={make.data.key} onClose={onClose} />;
  return (
    <Modal title="Create API key" onClose={onClose} onSubmit={() => make.mutate()} submit="Create key" busy={make.isPending} error={make.error}>
      <Field label="Name" hint="Shown in the audit log whenever this key is used."><Input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Access"><Select value={scopes} onChange={setScopes} options={SCOPES} /></Field>
    </Modal>
  );
}

function McpPanel() {
  const q = useRev<Mcp>('/integrations/mcp');
  const [adding, setAdding] = useState(false);
  const revoke = useAct((id: string) => rev.del(`/integrations/mcp/keys/${id}`));
  const add = { label: 'Create API key', onClick: () => setAdding(true) };
  const list = (rows: McpKey[]) => <Rows>{rows.map((k) => (
    <Row key={k.id}>
      <div className="min-w-0 flex-1 basis-60"><Strong>{k.name}</Strong><Sub>{joined(k.key_prefix && `${k.key_prefix}…`, scopeName(k.scopes), k.last_used_at ? `Used ${when(k.last_used_at)}` : 'Never used', `Added ${day(k.created_at)}`)}</Sub></div>
      <Confirm label="Revoke" title={`Revoke ${k.name}?`} text="It loses access immediately." run={() => revoke.mutateAsync(k.id)} />
    </Row>
  ))}</Rows>;
  if (!q.data) return <Card><Load q={q}>{() => null}</Load></Card>;
  const m = q.data;
  if (!m.enabled) return <Card><Empty icon={KeyRound} title="The MCP server is turned off" text="Set MCP_SERVER_ENABLED on the API server to allow AI assistants to connect." /></Card>;
  return (
    <>
      <Card title="Server URL" hint={`Connections act as you, with ${m.role_scope} access. Every tool call is recorded in the audit log.`} pad>
        <CopyBox label="Server URL" value={m.url} />
        <Sub>{m.oauth_enabled ? 'Add this URL to an MCP client that supports Streamable HTTP. Sign in with OAuth, or send an API key as a Bearer token.' : 'Add this URL to an MCP client that supports Streamable HTTP and send an API key as a Bearer token.'}</Sub>
      </Card>
      <McpSetup m={m} />
      <Card title="API keys" action={m.keys.length ? <Act {...add} /> : null}>
        {m.keys.length ? list(m.keys) : <Empty icon={KeyRound} title="No API keys yet" text="Create a key for clients that can’t sign in with OAuth." action={add} />}
      </Card>
      {m.clients.length ? <Card title="Connected apps">{list(m.clients)}</Card> : null}
      <McpActivity onAdd={add.onClick} />
      <Card title="Available tools"><Rows>{m.tools.map((t) => <Row key={t.name}><div className="min-w-0 flex-1"><code className={cn('text-[12px]', INK)}>{t.name}</code><Sub>{t.description}</Sub></div>{t.write ? <Badge>Read and write</Badge> : null}</Row>)}</Rows></Card>
      {adding ? <NewKey onClose={() => setAdding(false)} /> : null}
    </>
  );
}

export const McpPage = () => <Screen title="MCP Access" meta="Let AI assistants work with your SalesNest data."><McpPanel /></Screen>;

export function ConnectionsPage({ legacy }: { legacy?: string }) {
  const l = useLinks();
  const [param, setTab] = useParam('category');
  const [old] = useParam('tab');
  const [view] = useParam('view');
  const want = param ?? VIEW_TAB[view ?? ''] ?? old ?? 'all';
  const tab = GROUPS.some(([id]) => id === want) ? want : 'all';
  return (
    <Screen title={legacy ? 'Integrations' : l.admin ? 'Connected Tools' : 'Connections'} meta="Bring in meetings, calls, deals, and documents."
      actions={legacy ? <Link href={legacy} className={QUIET_BTN}>Classic integrations</Link> : <Link href={l.review} className={TEXT_LINK}>Review queue</Link>}>
      <Segmented label="Category" value={tab} onChange={setTab} options={[['all', 'All'], ...GROUPS.map(([id, name]): [string, string] => [id, name])]} />
      <Tools tab={tab} above={tab === 'mcp' ? <McpPanel /> : undefined} />
    </Screen>
  );
}
