'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Ban, Check, Download, Loader2, Plug, Plus, RefreshCw, Search, ShieldQuestion } from 'lucide-react';
import { ago, type DnaTool } from '@/components/company-dna/dnaSections';
import { Status, ToolLogo } from '@/components/company-dna/dnaUi';
import { DIALOG_SHELL, DIALOG_TITLE } from '@/components/overview/huddleUi';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { adminApi, adminKey, qs, useAdminMutation, useAdminQuery } from './api';
import type { KotaThreadDetail } from './types';
import { Card, Confirm, day, Empty, Field, FOCUS_RING, human, INK, InlineError, Input, joined, Load, Modal, MUTED, plural, PRIMARY_BTN, QUIET_BTN, Strong, Sub, Submit, Table, TD, TEXT_LINK, useToast } from './ui';

type Mode = 'personal' | 'workspace';
type Perm = 'allow' | 'ask' | 'block';
type Perms = Record<string, Perm>;
type Tool = { id: string; name: string; description: string; default: Perm; needs: string | null; importable: boolean };
type Connection = { mode: Mode; configured: boolean; permissions: Perms; connected_by: string | null; imported: number; refreshed_at: string | null; error: string | null; synced: boolean };
type Connector = { id: string; name: string; category: string; description: string; items: string; oauth: boolean; key_hint: string | null; tools: Tool[]; connections: Connection[] };
type Connectors = { can_manage_workspace: boolean; connectors: Connector[] };
type Item = { id: string; tool: string; title: string; at: string | null; url: string | null; imported: boolean };
type Imported = { imported: number; failed: string[] };
type View = { step: 'catalog' } | { step: 'access'; id: string; mode?: Mode } | { step: 'import'; id: string };

const HOME = '/admin/knowledge';
const MODE: Record<Mode, string> = { personal: 'Your account', workspace: 'Workspace' };
const PERMS: [Perm, string, typeof Check][] = [['allow', 'Always allow', Check], ['ask', 'Ask first', ShieldQuestion], ['block', 'Block', Ban]];
const RANK: Record<Perm, number> = { block: 0, ask: 1, allow: 2 };
const MAX_PICKS = 20;
const NAMES: Record<string, string> = { notion: 'Notion', google_drive: 'Google Drive', hubspot: 'HubSpot', salesforce: 'Salesforce', followupboss: 'Follow Up Boss', slack: 'Slack', microsoft_teams: 'Microsoft Teams', google_chat: 'Google Chat', google_gmail: 'Gmail', outlook: 'Outlook', google_calendar: 'Google Calendar' };
const claimed = new Set<string>();

const ready = (c: Connector) => c.oauth || Boolean(c.key_hint);
const canImport = (c: Connector, perms: Perms) => c.tools.some((t) => t.importable && perms[t.id] !== 'block');
const count = (perms: Perms, p: Perm) => Object.values(perms).filter((v) => v === p).length;
const summary = (perms: Perms) => joined(count(perms, 'allow') > 0 && `${plural(count(perms, 'allow'), 'tool')} allowed`, count(perms, 'ask') > 0 && `${count(perms, 'ask')} ${count(perms, 'ask') === 1 ? 'asks' : 'ask'} first`);
const itemCount = (c: Connector, n: number) => plural(n, c.items.replace(/s$/, ''));

function SearchBox({ label, value, onChange, autoFocus }: { label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]" aria-hidden />
      <Input type="search" autoFocus={autoFocus} maxLength={100} aria-label={label} placeholder={label} className="pl-8" value={value} onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} />
    </div>
  );
}

function Heading({ title, text }: { title: string; text: string }) {
  return <div><h3 className={cn('text-[14px] font-medium', INK)}>{title}</h3><p className={cn('mt-0.5', MUTED)}>{text}</p></div>;
}

// --- catalog ---

function Catalog({ apps, onPick, onRequest, onClose }: { apps: Connector[]; onPick: (c: Connector) => void; onRequest: () => void; onClose: () => void }) {
  const [find, setFind] = useState('');
  const [group, setGroup] = useState('');
  const needle = find.trim().toLowerCase();
  const hits = apps.filter((c) => `${c.name} ${c.category} ${c.description}`.toLowerCase().includes(needle));
  const groups = [...new Set(apps.map((c) => c.category))];
  const shown = hits.filter((c) => !group || c.category === group).sort((a, b) => Number(ready(b)) - Number(ready(a)));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={cn(DIALOG_SHELL, 'sn-admin-theme h-[min(640px,calc(100dvh-2rem))] text-[13px] sm:max-w-4xl')}>
        <div className="border-b border-[color:var(--line)] px-5 py-4 pr-12">
          <DialogTitle className={DIALOG_TITLE}>Add connector</DialogTitle>
          <DialogDescription className={cn('mt-1 text-[13px]', MUTED)}>Choose an app, then decide what Kota can read from it.</DialogDescription>
        </div>
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          <nav aria-label="Categories" className="flex shrink-0 gap-1 overflow-x-auto border-b border-[color:var(--line)] p-2 sm:w-48 sm:flex-col sm:border-b-0 sm:border-r sm:p-3">
            {['', ...groups].map((g) => (
              <button key={g} type="button" aria-pressed={g === group} onClick={() => setGroup(g)}
                className={cn('flex shrink-0 items-center justify-between gap-3 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-left transition-colors', FOCUS_RING,
                  g === group ? 'bg-[color:var(--bt)] font-medium text-[color:var(--blue-h)]' : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]')}>
                {g || 'All apps'}<span className="text-[12px] tabular-nums opacity-70">{hits.filter((c) => !g || c.category === g).length}</span>
              </button>
            ))}
          </nav>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 p-4">
            <SearchBox autoFocus label="Search apps" value={find} onChange={setFind} />
            <div className="flex items-center justify-between"><Strong>{group || 'All apps'}</Strong><Sub>{plural(shown.length, 'app')}</Sub></div>
            <div className="-m-1 min-h-0 flex-1 overflow-y-auto p-1">
              {shown.length ? (
                <ul className="grid gap-3 min-[480px]:grid-cols-2 md:grid-cols-3">
                  {shown.map((c) => {
                    const on = c.connections.length > 0;
                    return (
                      <li key={c.id} className="flex flex-col gap-3 rounded-xl border border-[color:var(--line)] p-3">
                        <div className="flex items-start justify-between gap-2"><ToolLogo id={c.id} />{on ? <Status tone="green">Connected</Status> : null}</div>
                        <div className="flex-1"><Strong>{c.name}</Strong><Sub className="mt-0.5 line-clamp-2">{c.description}</Sub></div>
                        {on || ready(c) ? (
                          <button type="button" className={QUIET_BTN} aria-label={`${on ? 'Manage' : 'Connect'} ${c.name}`} onClick={() => onPick(c)}>
                            {on ? 'Manage' : <><Plug className="size-3.5" aria-hidden />Connect</>}
                          </button>
                        ) : <p className="flex h-8 items-center justify-center text-[12px] text-[color:var(--t3)]">Not set up on this server</p>}
                      </li>
                    );
                  })}
                </ul>
              ) : <Empty icon={Search} title="No matching apps" text={needle ? `Nothing here matches “${find.trim()}”.` : undefined} action={{ label: 'Request this app', onClick: onRequest }} />}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// --- authorization and permissions ---

function Permissions({ app, value, onChange }: { app: Connector; value: Perms; onChange: (v: Perms) => void }) {
  const set = (t: Tool, p: Perm) => {
    const next = { ...value, [t.id]: p };
    // A tool can't have more access than the one it depends on.
    if (t.needs && RANK[p] > RANK[next[t.needs]]) next[t.needs] = p;
    for (const d of app.tools) if (d.needs === t.id && RANK[next[d.id]] > RANK[p]) next[d.id] = p;
    onChange(next);
  };
  return (
    <section className="flex flex-col gap-3">
      <Heading title="Tool permissions" text={`Kota only uses the tools you allow. Everything here is read-only, so Kota can’t change anything in ${app.name}.`} />
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[color:var(--t2)]">
        {PERMS.map(([p, label, Icon]) => <span key={p} className="inline-flex items-center gap-1.5"><Icon className="size-3.5" aria-hidden />{label}</span>)}
      </div>
      <p className="mt-1 text-[12px] font-medium text-[color:var(--t3)]">Read</p>
      <ul className="-mt-2 divide-y divide-[color:var(--line)]">
        {app.tools.map((t) => {
          const need = app.tools.find((x) => x.id === t.needs);
          return (
            <li key={t.id} className="flex items-center justify-between gap-4 py-2.5">
              <div className="min-w-0">
                <Strong>{t.name}</Strong>
                <Sub>{t.description}{need && RANK[value[need.id]] < 2 && value[t.id] === value[need.id] ? `. Follows ${need.name}` : ''}</Sub>
              </div>
              <div role="radiogroup" aria-label={t.name} className="inline-flex shrink-0 gap-0.5 rounded-[10px] bg-[color:color-mix(in_oklab,var(--t1)_7%,transparent)] p-[3px]">
                {PERMS.map(([p, label, Icon]) => (
                  <label key={p} title={label} className={cn('flex size-7 cursor-pointer items-center justify-center rounded-[8px] transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[color:var(--blue)]',
                    value[t.id] === p ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[0_1px_2px_rgba(15,23,42,0.10)] dark:bg-[color:var(--s4)]' : 'text-[color:var(--t3)] hover:bg-[color:color-mix(in_oklab,var(--t1)_6%,transparent)] hover:text-[color:var(--t1)]')}>
                    <input type="radio" className="sr-only" name={`perm-${t.id}`} aria-label={label} checked={value[t.id] === p} onChange={() => set(t, p)} />
                    <Icon className="size-3.5" aria-hidden />
                  </label>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const initial = (app: Connector, conn?: Connection): Perms =>
  conn?.configured ? conn.permissions : Object.fromEntries(app.tools.map((t) => [t.id, t.default]));

function Access({ app, canShare, start, sync, onImport, onClose, onChanged }: {
  app: Connector; canShare: boolean; start?: Mode; sync?: ReactNode; onImport: () => void; onClose: () => void; onChanged: () => void;
}) {
  const toast = useToast();
  const [mode, setMode] = useState<Mode>(start ?? app.connections[0]?.mode ?? 'personal');
  const conn = app.connections.find((c) => c.mode === mode);
  const [perms, setPerms] = useState<Perms>(() => initial(app, conn));
  const [again, setAgain] = useState(false);
  const [useKey, setUseKey] = useState(!app.oauth);
  const [key, setKey] = useState('');
  const [leaving, setLeaving] = useState(false);
  const signing = !conn || again;
  const path = `/connectors/${app.id}`;

  const finish = (made: boolean) => {
    onChanged();
    if (made && mode === 'workspace' && canImport(app, perms)) { toast(`${app.name} connected`); onImport(); return; }
    toast(made ? `${app.name} connected` : `${app.name} permissions saved`);
    onClose();
  };
  const save = useAdminMutation(async () => {
    if (!signing) { await adminApi.patch(`${path}/${mode}`, { permissions: perms }); return true; }
    const r = await adminApi.ai<{ url: string | null }>(`${path}/connect`, { mode, permissions: perms, api_key: useKey ? key.trim() : null });
    if (!r.url) return true;
    setLeaving(true);
    window.location.assign(r.url);
    return false;
  }, (done) => { if (done) finish(signing || !conn?.configured); });
  const refresh = useAdminMutation(() => adminApi.ai<Imported>(`${path}/refresh`), (r) => {
    if (r.failed.length) toast(r.failed[0], 'error'); else toast(`${itemCount(app, r.imported)} up to date`);
  });
  const drop = useAdminMutation(() => adminApi.del(`${path}/${mode}`));

  useEffect(() => {
    // Coming back from the sign-in page with the browser's back button.
    const back = (e: PageTransitionEvent) => { if (e.persisted) setLeaving(false); };
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);

  const choose = (m: Mode) => { setMode(m); setPerms(initial(app, app.connections.find((c) => c.mode === m))); setAgain(false); save.reset(); refresh.reset(); };
  const none = Object.values(perms).every((p) => p === 'block');
  const dirty = JSON.stringify(perms) !== JSON.stringify(conn?.permissions);
  const blocked = signing && (!ready(app) || (useKey && key.trim().length < 8));
  const options: [Mode, string, string][] = [
    ['personal', app.oauth ? 'Your account (OAuth)' : 'Your account', `For chats you start. Kota reads ${app.name} as you, and only in your own chats.`],
    ['workspace', 'Workspace service credential', `Shared with admins who have full access. Works in the background for automations and pre-call briefs${app.tools.some((t) => t.importable) ? `, and lets you import ${app.items}` : ''}.`],
  ];
  const label = !signing ? (conn?.configured ? 'Done' : 'Turn on') : useKey ? 'Connect' : `Continue to ${app.name}`;

  return (
    <Modal wide title={app.connections.length ? app.name : `Connect ${app.name}`} text={app.description} onClose={onClose} submit={label}
      busy={save.isPending || leaving} disabled={none || blocked} error={save.error ?? refresh.error}
      onSubmit={() => (!signing && conn?.configured && !dirty ? onClose() : save.mutate())}>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-3"><Heading title="Authorization" text={`How Kota accesses ${app.name}.`} /></legend>
        {options.map(([m, title, text]) => {
          const has = app.connections.some((c) => c.mode === m);
          const off = m === 'workspace' && !canShare;
          return (
            <label key={m} className={cn('flex items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors',
              off ? 'cursor-not-allowed border-[color:var(--line)] opacity-60' : mode === m ? 'cursor-pointer border-[color:var(--blue)] bg-[color:var(--bt)]' : 'cursor-pointer border-[color:var(--line)] hover:bg-[color:var(--s3)]')}>
              <input type="radio" name="mode" className="mt-0.5 accent-[color:var(--blue)]" checked={mode === m} disabled={off} onChange={() => choose(m)} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center justify-between gap-2"><Strong>{title}</Strong>{has ? <Status tone="green">Connected</Status> : null}</span>
                <span className={cn('mt-0.5 block', MUTED)}>{off ? 'Requires access to all workspace data.' : text}</span>
              </span>
            </label>
          );
        })}
        {mode === 'workspace' && (conn ? conn.synced : app.category === 'CRM') ? (
          <Sub>{app.category === 'CRM' ? 'This connection also feeds deal sync across SalesNest, which these permissions don’t limit.' : 'This connection also feeds automatic sync, which these permissions don’t limit.'}</Sub>
        ) : null}
        {conn && !conn.configured ? <p role="status" className="rounded-lg bg-[color:var(--at)] px-3 py-2">{app.name} is already connected. Kota won’t read from it until you turn on access.</p> : null}
      </fieldset>

      {signing && !ready(app) ? <InlineError message={`Signing in with ${app.name} isn’t set up on this server.`} /> : null}
      {signing && app.key_hint ? (
        useKey ? (
          <div className="flex flex-col gap-1.5">
            <Field label={app.id === 'notion' ? 'Integration secret' : app.id === 'slack' ? 'Bot token' : 'API key'} hint={app.key_hint}>
              <Input type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => { setKey(e.target.value); if (save.error) save.reset(); }} />
            </Field>
            {app.oauth ? <div><button type="button" className={TEXT_LINK} onClick={() => setUseKey(false)}>Sign in with {app.name} instead</button></div> : null}
          </div>
        ) : <div><button type="button" className={TEXT_LINK} onClick={() => setUseKey(true)}>Use {app.id === 'notion' ? 'an integration secret' : 'a token'} instead</button></div>
      ) : null}

      <Permissions app={app} value={perms} onChange={setPerms} />
      {none ? <p role="alert" className="text-[12px] text-[color:var(--r)]">Allow at least one tool{conn ? ', or disconnect the app' : ''}.</p>
        : mode === 'workspace' && count(perms, 'ask') ? <Sub>Automations and pre-call briefs skip tools set to Ask first.</Sub> : null}

      {conn?.configured && !again ? (
        <>
          {mode === 'workspace' && app.tools.some((t) => t.importable) ? (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[color:var(--line)] p-3.5">
              <div className="min-w-0 flex-1 basis-56">
                <Strong>Imported {app.items}</Strong>
                <Sub>{conn.imported ? joined(`${itemCount(app, conn.imported)} in your knowledge base`, conn.refreshed_at && `updated ${ago(conn.refreshed_at)}`) : `Pick ${app.items} to keep in your knowledge base.`}</Sub>
                {dirty ? <Sub>Save your permission changes first.</Sub> : !canImport(app, perms) ? <Sub>Allow a tool that reads content to import.</Sub> : null}
                {conn.error ? <p className="text-[12px] text-[color:var(--r)]">{conn.error}</p> : null}
              </div>
              <div className="flex gap-2">
                {conn.imported ? <button type="button" className={QUIET_BTN} disabled={dirty || refresh.isPending} onClick={() => refresh.mutate()}><RefreshCw className={cn('size-3.5', refresh.isPending && 'animate-spin')} aria-hidden />Refresh</button> : null}
                <button type="button" className={QUIET_BTN} disabled={dirty || !canImport(app, perms)} onClick={onImport}><Download className="size-3.5" aria-hidden />Choose {app.items}</button>
              </div>
            </section>
          ) : null}
        </>
      ) : null}
      {mode === 'workspace' && conn ? sync : null}
      {conn && !again ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-[color:var(--line)] pt-4">
          <Sub className="mr-auto">{conn.connected_by && mode === 'workspace' ? `Connected by ${conn.connected_by}` : ''}</Sub>
          {ready(app) ? <button type="button" className={QUIET_BTN} onClick={() => { save.reset(); setAgain(true); }}><RefreshCw className="size-3.5" aria-hidden />Reconnect</button> : null}
          <Confirm label="Disconnect" title={`Disconnect ${app.name}?`} run={() => drop.mutateAsync()} onDone={() => { onChanged(); toast(`${app.name} disconnected`); onClose(); }}
            text={`Kota loses access right away.${conn.synced ? ' Syncing for the rest of SalesNest stops too.' : ''}${conn.imported ? ' Anything you imported stays in your knowledge base.' : ''}`} />
        </div>
      ) : null}
    </Modal>
  );
}

// --- import ---

function Picker({ app, onClose }: { app: Connector; onClose: () => void }) {
  const toast = useToast();
  const [find, setFind] = useState('');
  const [term, setTerm] = useState('');
  const [picked, setPicked] = useState<Record<string, Item>>({});
  const [failed, setFailed] = useState<string[]>([]);
  useEffect(() => { const t = setTimeout(() => setTerm(find.trim()), 350); return () => clearTimeout(t); }, [find]);
  const q = useAdminQuery<Item[]>(`/connectors/${app.id}/items${qs({ q: term })}`, { poll: false, keep: true });
  const id = (i: Item) => `${i.tool}:${i.id}`;
  const chosen = Object.values(picked);
  const save = useAdminMutation(() => adminApi.ai<Imported>(`/connectors/${app.id}/import`, { items: chosen.map((i) => ({ tool: i.tool, id: i.id })) }), (r) => {
    if (r.imported) toast(`Importing ${itemCount(app, r.imported)}`);
    if (!r.failed.length) return onClose();
    setFailed(r.failed);
    setPicked({});
  });
  const toggle = (i: Item) => setPicked(({ [id(i)]: was, ...rest }) => (was ? rest : { ...rest, [id(i)]: i }));
  const searchable = app.category !== 'CRM';
  return (
    <Modal wide title={`Import from ${app.name}`} text={`Choose the ${app.items} to add. Everyone who uses your knowledge base, Kota, and buyer bots can draw on them.`}
      onClose={onClose} onSubmit={() => { setFailed([]); save.mutate(); }} submit={chosen.length ? `Import ${itemCount(app, chosen.length)}` : 'Import'}
      busy={save.isPending} disabled={!chosen.length} error={save.error}>
      {searchable ? <SearchBox label={`Search ${app.items}`} value={find} onChange={setFind} /> : null}
      {failed.length ? <div role="alert" className="rounded-lg border border-[color:var(--line)] px-3 py-2 text-[color:var(--r)]">{failed.map((f, i) => <p key={i}>{f}</p>)}</div> : null}
      <div className="min-h-40 shrink-0 overflow-hidden rounded-xl border border-[color:var(--line)]">
        <Load q={q} rows={4}>{(items) => items.length ? (
          <ul className="max-h-[45dvh] divide-y divide-[color:var(--line)] overflow-y-auto">
            {items.map((i) => {
              const on = id(i) in picked;
              const off = i.imported || (!on && chosen.length >= MAX_PICKS);
              return (
                <li key={id(i)} className="flex items-center gap-2 pr-3 transition-colors hover:bg-[color:var(--s3)]">
                  <label className={cn('flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3', off ? 'cursor-default' : 'cursor-pointer')}>
                    <input type="checkbox" className="accent-[color:var(--blue)]" checked={on || i.imported} disabled={off} onChange={() => toggle(i)} />
                    <span className={cn('min-w-0 flex-1 truncate', i.imported ? MUTED : INK)}>{i.title}</span>
                    <span className="shrink-0 text-[12px] text-[color:var(--t3)]">{i.imported ? 'Imported' : i.at ? day(i.at) : ''}</span>
                  </label>
                  {i.url ? <a href={i.url} target="_blank" rel="noreferrer" aria-label={`Open ${i.title} in ${app.name}`} className={cn('rounded p-1 text-[color:var(--t3)] hover:text-[color:var(--t1)]', FOCUS_RING)}><ArrowUpRight className="size-3.5" aria-hidden /></a> : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty icon={Search} title={term ? `No matching ${app.items}` : `No ${app.items} found`}
            text={term ? `Nothing matches “${term}”.` : app.id === 'notion' ? 'In Notion, open a page, choose ••• and then Connections, and add your integration.' : app.id === 'slack' ? 'Invite the SalesNest app to the channels you want to use.' : undefined} />
        )}</Load>
      </div>
      {chosen.length >= MAX_PICKS ? <Sub>You can import {MAX_PICKS} at a time.</Sub> : null}
    </Modal>
  );
}

// --- section ---

export function useConnectorFlow({ legacy, sync, onRequest, onChanged }: {
  legacy: DnaTool[]; sync: (t: DnaTool, close: () => void) => ReactNode; onRequest: () => void; onChanged: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const client = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const q = useAdminQuery<Connectors>('/connectors');
  // /admin/knowledge?connect=<app> opens that app's workspace setup, e.g. from bot guidelines.
  const [view, setView] = useState<View | null>(() => {
    const id = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('connect');
    return id ? { step: 'access', id, mode: 'workspace' } : null;
  });
  const [failed, setFailed] = useState('');
  const latest = useRef({ toast, onChanged });
  latest.current = { toast, onChanged };

  const finish = useMutation({
    mutationFn: async ({ app, code, state }: { app: string; code: string; state: string }) => {
      const { mode } = await adminApi.ai<{ mode: Mode }>(`/connectors/${app}/callback`, { code, state });
      const all = await client.fetchQuery({ queryKey: adminKey(userId, '/connectors'), queryFn: () => adminApi.get<Connectors>('/connectors'), staleTime: 0 });
      return { mode, c: all.connectors.find((x) => x.id === app) };
    },
    onSuccess: ({ mode, c }, { app }) => {
      latest.current.onChanged();
      latest.current.toast(`${NAMES[app] ?? 'App'} connected`);
      const perms = c?.connections.find((x) => x.mode === mode)?.permissions;
      if (c && perms && mode === 'workspace' && canImport(c, perms)) setView({ step: 'import', id: app });
    },
    onError: (e) => setFailed(e.message),
  });
  const { mutate } = finish;
  useEffect(() => {
    if (!userId) return;
    const p = new URLSearchParams(window.location.search);
    const app = p.get('kb_app'), code = p.get('kb_code'), state = p.get('kb_state'), error = p.get('kb_error');
    if (!app) return;
    router.replace(HOME);
    if (error || !code || !state) {
      setFailed(error === 'access_denied' ? `${NAMES[app] ?? 'The app'} wasn’t connected because access was declined.` : `Couldn’t connect ${NAMES[app] ?? 'that app'}. Try again.`);
    } else if (!claimed.has(code)) {
      claimed.add(code);
      mutate({ app, code, state });
    }
  }, [userId, router, mutate]);

  const close = () => { setView(null); if (window.location.search.includes('connect=')) router.replace(HOME); };
  const apps = q.data?.connectors ?? [];
  const open = view && view.step !== 'catalog' ? apps.find((c) => c.id === view.id) : undefined;
  const old = (id: string, c?: Connection) => (c?.synced ? legacy.find((t) => t.id === id && t.connected) : undefined);
  const rows = apps.flatMap((app) => app.connections.map((conn) => ({ app, conn })));
  const add = () => { setFailed(''); setView({ step: 'catalog' }); };
  const oldFor = open && old(open.id, open.connections.find((c) => c.mode === 'workspace'));

  return {
    action: rows.length ? <button type="button" className={PRIMARY_BTN} onClick={add}><Plus className="size-3.5" aria-hidden />Add connector</button> : null,
    body: (
      <Card className="overflow-hidden">
        {failed ? <div className="p-3"><InlineError message={failed} onDismiss={() => setFailed('')} /></div> : null}
        {finish.isPending ? <p role="status" className="flex items-center gap-2 border-b border-[color:var(--line)] px-5 py-3"><Loader2 className="size-3.5 animate-spin text-[color:var(--blue)]" aria-hidden />Finishing {NAMES[finish.variables.app] ?? 'the'} connection…</p> : null}
        <Load q={q} rows={3}>{() => rows.length ? (
          <Table head={['Connector', 'Access', 'Status', '']}>
            {rows.map(({ app, conn }) => {
              const t = old(app.id, conn);
              const problem = conn.error ?? t?.error;
              return (
                <tr key={`${app.id}:${conn.mode}`}>
                  <td className={cn(TD, 'whitespace-nowrap')}><div className="flex items-center gap-3"><ToolLogo id={app.id} small /><div><Strong>{app.name}</Strong><Sub>{MODE[conn.mode]}</Sub></div></div></td>
                  <td className={cn(TD, 'min-w-[180px]')}>
                    <p className={INK}>{conn.configured ? summary(conn.permissions) : 'Kota has no access yet'}</p>
                    <Sub>{joined(conn.imported > 0 && `${itemCount(app, conn.imported)} imported`, t && (t.note ?? t.usedFor)) || app.category}</Sub>
                  </td>
                  <td className={cn(TD, 'whitespace-nowrap')}>
                    {t?.syncing ? <Status tone="blue">Syncing…</Status> : problem ? <Status tone="red" title={problem}>Needs attention</Status>
                      : conn.configured ? <Status tone="green">Connected</Status> : <Status tone="amber">Setup needed</Status>}
                  </td>
                  <td className={cn(TD, 'w-0 text-right')}>
                    <button type="button" className={QUIET_BTN} aria-label={`${conn.configured ? 'Manage' : 'Set up'} ${app.name}`} onClick={() => setView({ step: 'access', id: app.id, mode: conn.mode })}>{conn.configured ? 'Manage' : 'Set up'}</button>
                  </td>
                </tr>
              );
            })}
          </Table>
        ) : <Empty icon={Plug} title="No connectors yet" text="Connect Notion, your CRM, or a chat app and choose exactly what Kota can read." action={{ label: 'Add connector', onClick: add }} />}</Load>
      </Card>
    ),
    dialogs: (
      <>
        {view?.step === 'catalog' ? <Catalog apps={apps} onClose={close} onPick={(c) => setView({ step: 'access', id: c.id })} onRequest={() => { close(); onRequest(); }} /> : null}
        {view?.step === 'access' && open ? (
          <Access key={open.id} app={open} start={view.mode} canShare={Boolean(q.data?.can_manage_workspace)} onClose={close} onChanged={onChanged}
            onImport={() => setView({ step: 'import', id: open.id })} sync={oldFor ? sync(oldFor, close) : null} />
        ) : null}
        {view?.step === 'import' && open ? <Picker app={open} onClose={close} /> : null}
      </>
    ),
  };
}

// --- Kota ---

export const sourceName = (k: string) => NAMES[k] ?? human(k);

/** Asks before Kota uses a tool set to "Ask first". */
export function ToolApproval({ threadId, messageId }: { threadId: string; messageId: string }) {
  const client = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const [hidden, setHidden] = useState(false);
  const box = useRef<HTMLFormElement>(null);
  const q = useAdminQuery<{ message_id: string | null; tools: string[] }>(`/connectors/approvals/${threadId}?m=${messageId}`, { poll: false });
  const run = useAdminMutation(() => adminApi.ai<KotaThreadDetail>(`/connectors/approvals/${threadId}/${messageId}`)
    .then((t) => client.setQueryData(adminKey(userId, `/kota/threads/${t.id}`), t)));
  const show = !hidden && q.data?.message_id === messageId && q.data.tools.length > 0;
  useEffect(() => { if (show) box.current?.scrollIntoView({ block: 'nearest' }); }, [show]);
  if (!show) return null;
  return (
    <form ref={box} onSubmit={(e) => { e.preventDefault(); run.mutate(); }} className="mt-3 flex flex-col gap-2 rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] p-3">
      <p className="flex items-center gap-2"><ShieldQuestion className="size-4 shrink-0 text-[color:var(--t2)]" aria-hidden /><Strong>Allow Kota to look this up?</Strong></p>
      <ul className={cn('list-disc pl-5', MUTED)}>{q.data!.tools.map((t) => <li key={t}>{t}</li>)}</ul>
      {run.error ? <InlineError message={run.error.message} /> : null}
      <div className="flex gap-2">
        <Submit busy={run.isPending}>{run.isPending ? 'Looking it up…' : 'Allow once'}</Submit>
        <button type="button" className={QUIET_BTN} disabled={run.isPending} onClick={() => setHidden(true)}>Not now</button>
      </div>
    </form>
  );
}
