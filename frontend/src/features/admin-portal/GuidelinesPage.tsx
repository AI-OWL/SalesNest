'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import { FileText, Link2, ListChecks, Loader2, Pencil, Plus, Trash2, UploadCloud } from 'lucide-react';
import { ToolLogo } from '@/components/company-dna/dnaUi';
import { cn } from '@/lib/utils';
import { Segmented } from './AdminTabs';
import { adminApi, qs, useAdminContext, useAdminMutation, useAdminQuery } from './api';
import { Timeline } from './ConnectorsPage';
import { Dropzone, isBusy, UploadList, useUploads } from './KnowledgeUpload';
import { MoreLink } from './shared';
import type { Guideline, Guidelines, KnowledgeDoc } from './types';
import { Area, Card, Checks, Empty, Field, FOCUS_RING, INK, Input, Load, Modal, MUTED, Page, plural, PRIMARY_BTN, QUIET_BTN, Row, Rows, Select, Strong, Sub, TEXT_LINK, useToast } from './ui';

const API = '/roleplay/guidelines';
const CONNECT = '/admin/knowledge';
const MAX = 30;
const MAX_CHARS = 300;
const MAX_DOCS = 5;

/** The parts of /api/admin/connectors this page uses. */
type App = {
  id: string; name: string; category: string; items: string;
  tools: { id: string; importable: boolean }[];
  connections: { mode: string; configured: boolean; permissions: Record<string, string> }[];
};
type Item = { id: string; title: string; tool?: string };
type Source = 'upload' | 'knowledge' | 'connector' | 'link';

const SOURCES: [Source, string][] = [['upload', 'Upload'], ['knowledge', 'Knowledge base'], ['connector', 'Connected tools'], ['link', 'Link']];
const shared = (a: App) => a.connections.find((c) => c.mode === 'workspace');
const readable = (a: App) => {
  const c = shared(a);
  return Boolean(c?.configured && a.tools.some((t) => t.importable && c.permissions[t.id] !== 'block'));
};
/** Document tools always show; other tools only once they're connected. */
const listed = (apps: App[]) => apps.filter((a) => a.tools.some((t) => t.importable) && (a.category === 'Files and docs' || shared(a)));
const keyOf = (i: Item) => (i.tool ? `${i.tool}:${i.id}` : i.id);

const sourcesOf = (list: Guideline[]) => [...new Set(list.map((g) => g.source).filter(Boolean))];

/** Appends rules the list doesn't have yet. */
function merge(list: Guideline[], more: Guideline[]) {
  const seen = new Set(list.map((g) => g.text.trim().toLowerCase()));
  return [...list, ...more.filter((g) => {
    const k = g.text.trim().toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  })];
}

/** One rule per line; drops bullets and numbering from pasted lists. */
const parse = (text: string): Guideline[] =>
  text.split('\n').map((l) => l.replace(/^\s*(?:[-*•–]|\d+[.)])\s+/, '').trim().slice(0, MAX_CHARS)).filter(Boolean).map((t) => ({ text: t, source: null }));

// --- extraction ---

function useDebounced(value: string) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), 350);
    return () => clearTimeout(t);
  }, [value]);
  return v;
}

const Note = ({ children }: { children: ReactNode }) => <p className={cn('rounded-lg border border-[color:var(--line)] p-4', MUTED)}>{children}</p>;

function Picker({ app, value, onChange }: { app?: App; value: string[]; onChange: (v: string[]) => void }) {
  const [find, setFind] = useState('');
  const term = useDebounced(find.trim());
  const q = useAdminQuery<(Item | KnowledgeDoc)[]>(app ? `/connectors/${app.id}/items${qs({ q: term })}` : '/knowledge', { poll: false, keep: true });
  const noun = app?.items ?? 'documents';
  return (
    <div className="flex flex-col gap-2">
      <Input type="search" aria-label={`Search ${noun}`} placeholder={`Search ${noun}`} maxLength={100} value={find} onChange={(e) => setFind(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} />
      <Load q={q} rows={3}>{(docs) => {
        const hits = app ? docs : docs.filter((d) => !('status' in d && (isBusy(d) || (d.status === 'failed' && !d.chars))) && d.title.toLowerCase().includes(find.trim().toLowerCase()));
        if (!hits.length) return (
          <Note>
            {find.trim() ? `Nothing matches “${find.trim()}”.`
              : !app ? 'Your knowledge base has no documents ready. Upload one instead.'
              : app.id === 'notion' ? 'No pages are shared yet. In Notion, open a page, choose ••• → Connections, and add your integration.'
              : `Nothing to read in ${app.name} yet.`}
          </Note>
        );
        return <Checks max={MAX_DOCS} options={hits.map((d) => ({ id: keyOf(d as Item), label: d.title }))} value={value} onChange={onChange} />;
      }}</Load>
      <Sub>{value.length ? `${value.length} of ${MAX_DOCS} selected` : `Choose up to ${MAX_DOCS}.`}</Sub>
    </div>
  );
}

function Importer({ start, app: first, apps, onFound, onClose }: { start: Source; app?: string; apps: App[]; onFound: (g: Guideline[]) => void; onClose: () => void }) {
  const [source, setSource] = useState(start);
  const [appId, setAppId] = useState(first ?? '');
  const [ids, setIds] = useState<string[]>([]);
  const [url, setUrl] = useState('');
  const uploads = useUploads(undefined, MAX_DOCS);
  const app = apps.find((a) => a.id === appId) ?? apps[0];
  const chosen = source === 'upload' ? uploads.ready.map((d) => d.id) : ids;
  const body = () => source === 'link' ? { source, url: url.trim() }
    : source === 'connector' ? { source, app: app.id, items: ids.map((k) => ({ tool: k.slice(0, k.indexOf(':')), id: k.slice(k.indexOf(':') + 1) })) }
    : { source: 'knowledge', ids: chosen };
  const run = useMutation({ mutationFn: async () => (await adminApi.ai<Guidelines>(`${API}/extract`, body())).guidelines, onSuccess: onFound });
  const ready = source !== 'connector' || Boolean(app);
  const loading = source === 'upload' && (uploads.uploading || uploads.processing);
  const pick = (s: Source) => { setSource(s); setIds([]); run.reset(); };

  return (
    <Modal wide title="Extract guidelines" text="You’ll review and edit the guidelines before anything is saved." onClose={onClose} error={run.error}
      {...(ready ? { onSubmit: () => run.mutate(), submit: run.isPending ? 'Extracting…' : loading ? 'Processing files…' : 'Extract guidelines', busy: run.isPending, disabled: loading || (source === 'link' ? !url.trim() : !chosen.length) } : {})}>
      {run.isPending ? (
        <div role="status" className="flex flex-col items-center gap-3 py-12 text-center">
          <Loader2 className="size-5 animate-spin text-[color:var(--blue)]" aria-hidden />
          <Strong>Reading your documents…</Strong>
          <Sub>This usually takes under a minute.</Sub>
        </div>
      ) : (
        <>
          <Segmented label="Where the documents are" value={source} onChange={pick} options={SOURCES} />
          {source === 'upload' ? (
            <>
              <Dropzone onFiles={uploads.add} compact={uploads.rows.length > 0} limit={MAX_DOCS} />
              <UploadList uploads={uploads} />
              <Sub>Uploaded files are saved to your knowledge base. Remove one here to delete it.</Sub>
            </>
          ) : source === 'link' ? (
            <Field label="Public link" hint="A help center or wiki page, or a Google Docs, Dropbox, PDF, or Word link that anyone can open.">
              <Input type="url" required autoFocus maxLength={2000} placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
            </Field>
          ) : source === 'knowledge' ? <Picker value={ids} onChange={setIds} />
            : app ? (
              <>
                <Field label="Tool"><Select value={app.id} options={apps.map((a): [string, string] => [a.id, a.name])} onChange={(v) => { setAppId(v); pick('connector'); }} /></Field>
                <Picker key={app.id} app={app} value={ids} onChange={setIds} />
              </>
            ) : (
              <div className="flex flex-col items-center gap-3 rounded-xl border border-[color:var(--line)] px-5 py-8 text-center">
                <p className={cn('max-w-sm', MUTED)}>Connect Notion, Google Drive, or another tool for the whole workspace and allow it to read documents.</p>
                <Link href={CONNECT} className={PRIMARY_BTN}>Open connectors</Link>
              </div>
            )}
        </>
      )}
    </Modal>
  );
}

// --- editing ---

function Editor({ initial, found, onClose }: { initial: Guideline[]; found: number; onClose: () => void }) {
  const toast = useToast();
  const [list, setList] = useState(initial);
  const [typed, setTyped] = useState('');
  const save = useAdminMutation((guidelines: Guideline[]) => adminApi.post<Guidelines>(API, { guidelines }), () => { toast('Guidelines saved'); onClose(); });
  const kept = list.map((g) => ({ ...g, text: g.text.trim() })).filter((g) => g.text);
  const all = merge(kept, parse(typed));
  const over = all.length > MAX;
  const add = () => { setList(all); setTyped(''); };

  return (
    <Modal wide title={found ? 'Review guidelines' : 'Edit guidelines'} onClose={onClose} onSubmit={() => save.mutate(all)} submit="Save guidelines"
      text={found ? `We found ${plural(found, 'new guideline')}. Edit or remove any, and add your own.` : 'Everyone in your workspace follows these when they create a scenario or buyer bot.'}
      busy={save.isPending} error={save.error} disabled={over}>
      {list.length ? (
        <ol className="flex shrink-0 flex-col gap-2">
          {list.map((g, i) => (
            <li key={i} className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <Area rows={g.text.length > 90 ? 2 : 1} aria-label={`Guideline ${i + 1}`} maxLength={MAX_CHARS} className="block resize-y" value={g.text}
                  onChange={(e) => setList(list.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
                {g.source ? <Sub className="mt-1 truncate">From {g.source}</Sub> : null}
              </div>
              <button type="button" aria-label={`Remove guideline ${i + 1}`} onClick={() => setList(list.filter((_, j) => j !== i))}
                className={cn('inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--r)]', FOCUS_RING)}>
                <Trash2 className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ol>
      ) : null}
      <Field label={list.length ? 'Add guidelines' : 'Guidelines'} hint="One per line. Be specific about what buyers should do or what scenarios must avoid.">
        <Area autoFocus={!list.length} rows={list.length ? 3 : 8} value={typed} onChange={(e) => setTyped(e.target.value)}
          placeholder={'Buyers should mention a competitor they’re evaluating.\nNever build scenarios around discount-led openers.'} />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className={QUIET_BTN} disabled={!typed.trim()} onClick={add}><Plus className="size-3.5" aria-hidden />Add to list</button>
        <p aria-live="polite" className={cn('text-[12px] tabular-nums', over ? 'text-[color:var(--r)]' : 'text-[color:var(--t3)]')}>
          {over ? `${all.length} guidelines. Remove ${all.length - MAX} to stay within ${MAX}.` : `${all.length} of ${MAX} guidelines`}
        </p>
      </div>
    </Modal>
  );
}

// --- page ---

const PlainLogo = ({ children }: { children: ReactNode }) => (
  <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-[10px] border border-[color:var(--line)] text-[color:var(--t2)]">{children}</span>
);

const SourceRow = ({ logo, name, note, children }: { logo: ReactNode; name: string; note: string; children: ReactNode }) => (
  <Row className="flex-nowrap">
    <div className="flex min-w-0 items-center gap-3">{logo}<div className="min-w-0"><Strong>{name}</Strong><Sub>{note}</Sub></div></div>
    {children}
  </Row>
);

export function GuidelinesPanel({ children }: { children?: ReactNode }) {
  const ctx = useAdminContext().data;
  const canEdit = ctx?.visibility === 'all_data';
  const canExtract = canEdit && Boolean(ctx?.ai_enabled);
  const q = useAdminQuery<Guidelines>(API);
  const tools = useAdminQuery<{ connectors: App[] }>(canEdit ? '/connectors' : null);
  const [importing, setImporting] = useState<{ start: Source; app?: string } | null>(null);
  const [editing, setEditing] = useState<{ list: Guideline[]; found: number } | null>(null);

  const saved = q.data?.guidelines ?? [];
  const apps = listed(tools.data?.connectors ?? []).filter(readable);
  const open = (start: Source, app?: string) => setImporting({ start, app });
  const edit = () => setEditing({ list: saved, found: 0 });
  const found = (more: Guideline[]) => {
    const list = merge(saved, more);
    setImporting(null);
    setEditing({ list, found: list.length - saved.length });
  };
  const from = sourcesOf(saved).length;

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-4">
        <Card title="Guidelines" hint="Applied to every new or edited scenario and buyer bot, and to every practice call."
          action={canEdit && saved.length ? <>
            {canExtract ? <button type="button" className={QUIET_BTN} onClick={() => open('upload')}><UploadCloud className="size-3.5" aria-hidden />Extract more</button> : null}
            <button type="button" className={QUIET_BTN} onClick={edit}><Pencil className="size-3.5" aria-hidden />Edit</button>
          </> : null}>
          <Load q={q} rows={5}>{({ guidelines }) => guidelines.length ? (
            <>
              <ul className={cn('list-disc space-y-2 py-4 pl-9 pr-5 text-[13.5px] leading-relaxed marker:text-[color:var(--t3)] sm:pl-10', INK)}>
                {guidelines.map((g) => <li key={g.text} className="break-words">{g.text}</li>)}
              </ul>
              {from ? <Sub className="border-t border-[color:var(--line)] px-4 py-2.5 sm:px-5">Generated from {plural(from, 'document')}: {sourcesOf(guidelines).join(', ')}</Sub> : null}
            </>
          ) : canEdit ? (
            <div className="flex flex-col items-center pb-10">
              <Empty icon={ListChecks} title="No guidelines yet" text="Extract them from a playbook or list of rules, or write your own."
                action={canExtract ? { label: 'Extract from documents', onClick: () => open('upload') } : { label: 'Write guidelines', onClick: edit }} />
              {canExtract ? <button type="button" className={cn(TEXT_LINK, '-mt-6')} onClick={edit}>Or write them yourself</button>
                : <Sub className="-mt-6 px-5 text-center">Extracting from documents needs AI, which isn’t set up on this server.</Sub>}
            </div>
          ) : <Empty icon={ListChecks} title="No guidelines yet" text="An admin with access to all workspace data can add them." />}</Load>
        </Card>
        {children}
      </div>

      {canEdit ? (
        <aside className="flex min-w-0 flex-col gap-4">
          <Card title="Connectors" hint="Where your documents live" action={<MoreLink href={CONNECT}>Manage</MoreLink>}>
            <Load q={tools} rows={2}>{({ connectors }) => (
              <Rows>
                {listed(connectors).map((a) => {
                  const ok = readable(a);
                  const c = shared(a);
                  return (
                    <SourceRow key={a.id} logo={<ToolLogo id={a.id} small />} name={a.name} note={ok ? 'Connected' : c ? 'Reading isn’t allowed yet' : 'Not connected'}>
                      {ok ? <button type="button" className={QUIET_BTN} disabled={!canExtract} aria-label={`Choose from ${a.name}`} onClick={() => open('connector', a.id)}>Choose</button>
                        : <Link href={`${CONNECT}?connect=${a.id}`} className={QUIET_BTN} aria-label={`${c ? 'Set up' : 'Connect'} ${a.name}`}>{c ? 'Set up' : 'Connect'}</Link>}
                    </SourceRow>
                  );
                })}
              </Rows>
            )}</Load>
            <div className="border-t border-[color:var(--line)]">
              <Rows>
                <SourceRow logo={<PlainLogo><FileText className="size-4" /></PlainLogo>} name="Knowledge base" note="Your uploaded documents">
                  <button type="button" className={QUIET_BTN} disabled={!canExtract} aria-label="Choose from the knowledge base" onClick={() => open('knowledge')}>Choose</button>
                </SourceRow>
                <SourceRow logo={<PlainLogo><Link2 className="size-4" /></PlainLogo>} name="Other tools" note="Any public link">
                  <button type="button" className={QUIET_BTN} disabled={!canExtract} onClick={() => open('link')}>Add link</button>
                </SourceRow>
              </Rows>
            </div>
          </Card>
          <Card title="Recent changes">
            <Load q={q} rows={3}>{({ changes }) => changes.length ? (
              <Timeline rows={changes} />
            ) : <p className="p-4 text-[color:var(--t3)] sm:px-5">Edits to your guidelines will show up here.</p>}</Load>
          </Card>
        </aside>
      ) : null}

      {importing ? <Importer {...importing} apps={apps} onFound={found} onClose={() => setImporting(null)} /> : null}
      {editing ? <Editor initial={editing.list} found={editing.found} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

export function GuidelinesPage() {
  return <Page title="Bot Guidelines"><GuidelinesPanel /></Page>;
}
