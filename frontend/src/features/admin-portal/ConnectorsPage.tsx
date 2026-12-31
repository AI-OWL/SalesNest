'use client';

import { useCallback, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, FileText, Globe, MoreHorizontal, NotebookPen, Plus, RefreshCw, Search, Settings2, Trash2, X } from 'lucide-react';
import { ago, every, type DnaTool } from '@/components/company-dna/dnaSections';
import { SyncButton, ToolStatus, toolName } from '@/components/company-dna/dnaUi';
import { useDnaTools, type DnaTools, type Notify } from '@/components/company-dna/useDnaTools';
import { WorkspaceSyncResultModal } from '@/components/integrations/WorkspaceSyncResultModal';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { submitIntegrationRequest, updateConnectionSettings } from '@/features/crm/api';
import { ManageCRMModal } from '@/features/crm/components/ManageCRMModal';
import { RequestIntegrationModal } from '@/features/crm/components/Requestintegrationmodal';
import { companyDnaQueryKeys } from '@/lib/companyDnaQuery';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useCRMStore } from '@/store/crmStore';
import { Segmented } from './AdminTabs';
import { adminApi, useAdminMutation, useAdminQuery } from './api';
import { useConnectorFlow } from './ConnectorFlow';
import { DocStatus, Dropzone, foundIn, ICON_BTN, isBusy, isUsable, Progress, stepOf, UploadList, useKnowledge, useKnowledgeDoc, useUploads } from './KnowledgeUpload';
import { MoreLink } from './shared';
import type { AuditLog, KnowledgeDetail, KnowledgeDoc } from './types';
import { Area, Card, Confirm, Empty, Field, FOCUS_RING, human, INK, InlineError, Input, joined, Load, Modal, MUTED, Page, Paged, plural, PRIMARY_BTN, QUIET_BTN, Select, Strong, Sub, SURFACE, Table, TD, TEXT_LINK, Toggle, useParam, useToast, when } from './ui';

const HOME = '/admin/knowledge';
const SyncedKnowledge = dynamic(() => import('@/features/revenue/ConnectPages').then((m) => m.SyncedKnowledge));
const DOCS = '/admin/knowledge/documents';
const FREQUENCIES = ['Every 15 minutes', 'Every 30 minutes', 'Every 1 hour', 'Every 3 hours', 'Every 24 hours'];
const MORE = cn('inline-flex size-8 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]', FOCUS_RING);
const DANGER = 'gap-2 text-[13px] text-[color:var(--r)] focus:text-[color:var(--r)]';
const since = (iso: string) => (ago(iso) ?? '').replace(/^on /, '').replace(/^just/, 'Just');

function Section({ title, hint, action, children }: { title: string; hint: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <h2 className={cn('text-[15px]', INK)}>{title}</h2>
          <p className="mt-0.5 text-[13px] text-[color:var(--t3)]">{hint}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Menu({ label, children }: { label: string; children: ReactNode }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger aria-label={`More actions for ${label}`} className={MORE}><MoreHorizontal className="size-4" aria-hidden /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

// --- documents ---

const docIcon = (d: KnowledgeDoc) => (d.kind === 'note' ? NotebookPen : d.kind === 'website' ? Globe : FileText);
const docKind = (d: KnowledgeDoc) => (d.kind === 'document' ? (/\.(\w{2,5})$/.exec(d.title)?.[1].toUpperCase() ?? 'Document') : human(d.kind));
const docSize = (n: number) => (!n ? '' : n < 1000 ? plural(n, 'character') : `About ${(Math.round(n / 60) * 10).toLocaleString()} words`);

function AddKnowledge({ seed, start = 'files', onClose, onOpen }: { seed?: File[]; start?: 'files' | 'note'; onClose: () => void; onOpen: (id: string) => void }) {
  const [mode, setMode] = useState(start);
  const [note, setNote] = useState({ title: '', text: '' });
  const uploads = useUploads(seed);
  const save = useAdminMutation(() => adminApi.post<KnowledgeDoc>('/knowledge/notes', note), (doc) => {
    uploads.track(doc);
    setNote({ title: '', text: '' });
    setMode('files');
  });
  const writing = mode === 'note';
  return (
    <Modal
      title="Add knowledge" text="We read each document and pull out the details Kota, pre-call briefs, and buyer bots use." onClose={onClose}
      {...(writing ? { onSubmit: () => save.mutate(), submit: 'Add note', busy: save.isPending, error: save.error, disabled: !note.title.trim() || note.text.trim().length < 10 } : {})}
    >
      <Segmented label="How to add knowledge" value={mode} onChange={setMode} options={[['files', 'Upload files'], ['note', 'Write a note']]} />
      {writing ? (
        <>
          <Field label="Title"><Input autoFocus required maxLength={120} placeholder="Pricing guidelines" value={note.title} onChange={(e) => setNote({ ...note, title: e.target.value })} /></Field>
          <Field label="Content" hint="Playbooks, talk tracks, pricing rules, or answers to common objections."><Area required rows={10} minLength={10} maxLength={100000} value={note.text} onChange={(e) => setNote({ ...note, text: e.target.value })} /></Field>
        </>
      ) : (
        <>
          <Dropzone onFiles={uploads.add} compact={uploads.rows.length > 0} />
          <UploadList uploads={uploads} onOpen={onOpen} />
          {uploads.rows.length ? (
            <div className="flex items-center justify-between gap-3">
              <Sub>{uploads.processing ? 'You can close this. Processing continues in the background.' : ''}</Sub>
              <button type="button" className={PRIMARY_BTN} disabled={uploads.uploading} onClick={onClose}>{uploads.uploading ? 'Uploading…' : uploads.processing ? 'Close' : 'Done'}</button>
            </div>
          ) : null}
        </>
      )}
    </Modal>
  );
}

const removeText = 'Kota, pre-call briefs, and buyer bots will stop using it. This can’t be undone.';
const retryLabel = (d: KnowledgeDoc) => (d.status === 'unprocessed' ? 'Extract details' : d.status === 'ready' ? 'Extract again' : 'Try again');
const useRetry = () => {
  const toast = useToast();
  const m = useAdminMutation((id: string) => adminApi.post(`/knowledge/${id}/reprocess`));
  return { busy: m.isPending, run: (id: string) => m.mutate(id, { onError: (e) => toast(e.message, 'error') }) };
};

function Facts({ doc }: { doc: KnowledgeDetail }) {
  const toast = useToast();
  const drop = useAdminMutation((key: string) => adminApi.del(`/knowledge/${doc.id}/facts/${encodeURIComponent(key)}`), () => toast('Detail removed'));
  const groups = [...new Set(doc.facts.map((f) => f.group))];
  return (
    <div className="flex flex-col gap-6">
      {groups.map((g) => (
        <section key={g} aria-label={g}>
          <h3 className={cn('mb-2 text-[13.5px] font-semibold', INK)}>{g}</h3>
          <dl className="divide-y divide-[color:var(--line)] rounded-xl border border-[color:var(--line)]">
            {doc.facts.filter((f) => f.group === g).map((f) => (
              <div key={f.key} className="flex items-start gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <dt className="text-[12px] text-[color:var(--t3)]">{joined(f.label, f.pages.length > 0 && `p. ${f.pages.join(', ')}`, f.confidence < 0.7 && 'Worth checking')}</dt>
                  <dd className={cn('mt-1 break-words text-[13.5px] leading-relaxed', INK)}>
                    {f.values.length > 1
                      ? <ul className="list-disc space-y-1 pl-4 marker:text-[color:var(--t3)]">{f.values.map((v, i) => <li key={i}>{v}</li>)}</ul>
                      : <span className="whitespace-pre-wrap">{f.values[0]}</span>}
                  </dd>
                </div>
                {doc.removable ? (
                  <button type="button" className={cn(ICON_BTN, '-mr-2 -mt-1')} disabled={drop.isPending} aria-label={`Remove ${f.label}`} title="Remove this detail"
                    onClick={() => drop.mutate(f.key, { onError: (e) => toast(e.message, 'error') })}><X className="size-3.5" aria-hidden /></button>
                ) : null}
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

function Preview({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useKnowledgeDoc(id);
  const toast = useToast();
  const retry = useRetry();
  const [tab, setTab] = useState<'facts' | 'text' | null>(null);
  const remove = useAdminMutation(() => adminApi.del(`/knowledge/${id}`));
  const d = q.data;
  const view = tab ?? (d?.facts.length ? 'facts' : 'text');
  return (
    <Modal side title={d?.title ?? 'Document'} text={d ? joined(docKind(d), d.pages > 1 && plural(d.pages, 'page'), docSize(d.chars), d.added_by, when(d.created_at)) : undefined} onClose={onClose}>
      <Load q={q} rows={6}>{(doc) => (
        <>
          {isBusy(doc) ? (
            <div role="status" className="flex shrink-0 flex-col gap-2 rounded-xl border border-[color:var(--line)] p-4">
              <Strong>{stepOf(doc)}</Strong>
              <Progress value={doc.progress} label={`Processing ${doc.title}`} />
              <Sub>This usually takes under a minute. You can close this panel.</Sub>
            </div>
          ) : doc.error ? <InlineError message={doc.error} />
            : doc.warning ? <p className={cn('shrink-0 rounded-xl bg-[color:var(--at)] px-4 py-3', INK)}>{doc.warning}</p>
            : doc.status === 'unprocessed' && doc.retryable ? <p className={cn('shrink-0 rounded-xl bg-[color:var(--s3)] px-4 py-3', INK)}>This document is searchable, but its key details haven’t been extracted yet.</p> : null}
          {doc.removable ? (
            <div className="flex flex-wrap gap-2">
              {doc.retryable ? <button type="button" className={doc.status === 'ready' ? QUIET_BTN : PRIMARY_BTN} disabled={retry.busy} onClick={() => { setTab(null); retry.run(id); }}><RefreshCw className="size-3.5" aria-hidden />{retryLabel(doc)}</button> : null}
              <Confirm label="Remove" title={`Remove ${doc.title}?`} text={removeText} run={() => remove.mutateAsync()} onDone={() => { toast('Document removed'); onClose(); }} />
            </div>
          ) : null}
          {doc.content ? <Segmented label="Document view" value={view} onChange={setTab} options={[['facts', `Extracted (${doc.facts.length})`], ['text', 'Full text']]} /> : null}
          {!doc.content ? (isBusy(doc) || doc.error ? null : <p className={MUTED}>No readable text was stored for this document.</p>)
            : view === 'facts' ? (doc.facts.length ? <Facts doc={doc} /> : <p className={MUTED}>{isBusy(doc) ? 'Details will appear here when processing finishes.' : 'No specific details were extracted. Kota can still search the full text.'}</p>)
            : (
              <>
                <p className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-[color:var(--t1)]">{doc.content}</p>
                {doc.truncated ? <Sub>Showing the beginning of this document.</Sub> : null}
              </>
            )}
        </>
      )}</Load>
    </Modal>
  );
}

function DocTable({ docs, brief }: { docs: KnowledgeDoc[]; brief?: boolean }) {
  const toast = useToast();
  const retry = useRetry();
  const [open, setOpen] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<KnowledgeDoc | null>(null);
  const remove = useAdminMutation((id: string) => adminApi.del(`/knowledge/${id}`), () => { toast('Document removed'); setLeaving(null); });
  return (
    <>
      <Table head={brief ? ['Document', 'Status', 'Added', ''] : ['Document', 'Status', 'Type', 'Added by', 'Added', '']}>
        {docs.map((d) => {
          const Icon = docIcon(d);
          return (
            <tr key={d.id} className="transition-colors hover:bg-[color:var(--admin-rail)]">
              <td className={cn(TD, 'min-w-[220px]')}>
                <button type="button" onClick={() => setOpen(d.id)} className={cn('flex max-w-full items-center gap-3 rounded-md text-left', FOCUS_RING)}>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-[color:var(--s3)] text-[color:var(--t2)]"><Icon className="size-4" aria-hidden /></span>
                  <span className="min-w-0">
                    <span className={cn('block truncate font-medium sm:max-w-md', INK)}>{d.title}</span>
                    <span className="block text-[12px] text-[color:var(--t3)]">{joined(brief && docKind(d), d.status === 'failed' ? d.error : isUsable(d) ? foundIn(d) : docSize(d.chars))}</span>
                  </span>
                </button>
              </td>
              <td className={cn(TD, 'whitespace-nowrap')}><DocStatus d={d} /></td>
              {brief ? null : <><td className={cn(TD, MUTED)}>{docKind(d)}</td><td className={cn(TD, MUTED, 'whitespace-nowrap')}>{d.added_by ?? 'Onboarding'}</td></>}
              <td className={cn(TD, MUTED, 'whitespace-nowrap')} title={when(d.created_at)}>{since(d.created_at)}</td>
              <td className={cn(TD, 'w-0')}>
                <Menu label={d.title}>
                  <DropdownMenuItem className="gap-2 text-[13px]" onSelect={() => setOpen(d.id)}><FileText className="size-4" aria-hidden />View</DropdownMenuItem>
                  {d.removable && d.chars > 0 && !isBusy(d) ? <DropdownMenuItem className="gap-2 text-[13px]" onSelect={() => retry.run(d.id)}><RefreshCw className="size-4" aria-hidden />{retryLabel(d)}</DropdownMenuItem> : null}
                  {d.removable ? <DropdownMenuItem className={DANGER} onSelect={() => { remove.reset(); setLeaving(d); }}><Trash2 className="size-4" aria-hidden />Remove</DropdownMenuItem> : null}
                </Menu>
              </td>
            </tr>
          );
        })}
      </Table>
      {open ? <Preview id={open} onClose={() => setOpen(null)} /> : null}
      {leaving ? <Modal title={`Remove ${leaving.title}?`} onClose={() => setLeaving(null)} submit="Remove" busy={remove.isPending} error={remove.error} onSubmit={() => remove.mutate(leaving.id)}><p className={MUTED}>{removeText}</p></Modal> : null}
    </>
  );
}

function useAdder() {
  const [isNew, setNew] = useParam('new');
  const [seed, setSeed] = useState<{ files?: File[]; start?: 'files' | 'note' } | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const close = () => { setSeed(null); if (isNew) setNew(null); };
  return {
    open: (s: { files?: File[]; start?: 'files' | 'note' } = {}) => setSeed(s),
    dialog: <>
      {seed || isNew ? <AddKnowledge seed={seed?.files} start={seed?.start} onClose={close} onOpen={(id) => { close(); setViewing(id); }} /> : null}
      {viewing ? <Preview id={viewing} onClose={() => setViewing(null)} /> : null}
    </>,
  };
}

export function DocumentsPage() {
  const q = useKnowledge();
  const [find, setFind] = useState('');
  const adder = useAdder();
  return (
    <Page title="Documents">
      <Section title="Documents" hint="Playbooks, pricing, and guidelines that Kota, pre-call briefs, and buyer bots can use."
        action={<button type="button" className={PRIMARY_BTN} onClick={() => adder.open()}><Plus className="size-3.5" aria-hidden />Add knowledge</button>}>
        <Load q={q} rows={5}>{(docs) => {
          if (!docs.length) return (
            <div className="flex flex-col items-center gap-3">
              <Dropzone onFiles={(files) => files.length && adder.open({ files })} />
              <button type="button" className={TEXT_LINK} onClick={() => adder.open({ start: 'note' })}>Or write a note</button>
            </div>
          );
          const hits = docs.filter((d) => d.title.toLowerCase().includes(find.trim().toLowerCase()));
          return (
            <>
              <div className="relative max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]" aria-hidden />
                <Input type="search" aria-label="Search documents" placeholder="Search documents" className="pl-8" value={find} onChange={(e) => setFind(e.target.value)} />
              </div>
              <Card>{hits.length ? <Paged items={hits}>{(page) => <DocTable docs={page} />}</Paged> : <Empty icon={Search} title="No matching documents" text={`Nothing is titled “${find.trim()}”.`} action={{ label: 'Clear search', onClick: () => setFind('') }} />}</Card>
            </>
          );
        }}</Load>
      </Section>
      {adder.dialog}
    </Page>
  );
}

// --- connectors ---

/** Controls for connections that also feed the older sync pipeline. */
function Sync({ tool, api, failed, onCrm }: { tool: DnaTool; api: DnaTools; failed: Error | null; onCrm: () => void }) {
  const busy = api.saving === tool.key;
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-[color:var(--line)] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><Strong>{tool.usedFor}</Strong><div><ToolStatus tool={tool} /></div>{tool.deals > 0 ? <Sub>{plural(tool.deals, 'deal')} in the last sync</Sub> : null}{tool.note ? <Sub>{tool.note}</Sub> : null}</div>
        <div className="flex gap-2">
          {tool.via === 'crm' ? <button type="button" className={QUIET_BTN} onClick={onCrm}><Settings2 className="size-3.5" aria-hidden />CRM settings</button> : null}
          {tool.canSync ? <SyncButton busy={tool.syncing} label={toolName(tool.id)} onClick={() => api.sync(tool)} /> : null}
        </div>
      </div>
      {failed || tool.error ? <InlineError message={failed?.message ?? tool.error!} /> : null}
      {tool.canAutoSync ? (
        <>
          <Toggle label="Auto-sync" hint={tool.autoSync ? `Checks for changes ${every(tool.frequency)}` : 'Off. Updates only when you sync.'} checked={tool.autoSync} disabled={busy} onChange={(on) => void api.setAutoSync(tool, on)} />
          {tool.autoSync && tool.via === 'crm' ? (
            <Field label="How often"><Select value={tool.frequency} disabled={busy} options={[...new Set([tool.frequency, ...FREQUENCIES])].map((f): [string, string] => [f, f])} onChange={(f) => void api.setAutoSync(tool, true, f)} /></Field>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export function Timeline({ rows }: { rows: AuditLog[] }) {
  return (
    <ol className="p-4">
      {rows.map((r, i) => (
        <li key={r.id} className="relative pb-4 pl-5 last:pb-0">
          {i < rows.length - 1 ? <span aria-hidden className="absolute bottom-[-4px] left-[3px] top-3 w-px bg-[color:var(--line)]" /> : null}
          <span aria-hidden className={cn('absolute left-0 top-[6px] size-[7px] rounded-full', i ? 'bg-[color:color-mix(in_oklab,var(--t1)_22%,transparent)]' : 'bg-[color:var(--g)]')} />
          <p className={cn('break-words leading-snug', INK)}>{r.summary}</p>
          <p className="mt-0.5 text-[12px] text-[color:var(--t3)]" title={when(r.created_at)}>{joined(r.actor_name ?? 'System', since(r.created_at))}</p>
        </li>
      ))}
    </ol>
  );
}

function RecentChanges() {
  const q = useAdminQuery<AuditLog[]>('/audit-logs?limit=6');
  return (
    <aside className="min-w-0">
      <Section title="Recent changes" hint="Latest edits in this workspace" action={<MoreLink href="/admin/knowledge/activity">View all</MoreLink>}>
        <Card>
          <Load q={q} rows={4}>{(rows) => rows.length ? (
            <Timeline rows={rows} />
          ) : <p className="p-4 text-[color:var(--t3)]">Changes to documents, bots, and scorecards will show up here.</p>}</Load>
        </Card>
      </Section>
    </aside>
  );
}

export function ConnectorsPage() {
  const router = useRouter();
  const client = useQueryClient();
  const toast = useToast();
  const [failed, setFailed] = useState<Error | null>(null);
  const notify = useCallback<Notify>((text, kind) => {
    if (kind === 'error') setFailed(new Error(text));
    toast(text.replace('Company DNA', 'Company knowledge'), kind === 'error' ? 'error' : 'success');
  }, [toast]);
  const refresh = useCallback(() => client.invalidateQueries({ queryKey: companyDnaQueryKeys.all }), [client]);
  const api = useDnaTools({ returnTo: HOME, notify, onDnaChanged: refresh, onOAuthDone: () => router.replace(HOME) });
  const docs = useKnowledge();
  const adder = useAdder();

  const [requesting, setRequesting] = useState(false);
  const [crm, setCrm] = useState<string | null>(null);
  const crmConn = useCRMStore((s) => s.connections.find((c) => c.provider === crm));
  const leaveCrm = useAdminMutation((id: string) => adminApi.del(`/connectors/${id}/workspace`), () => { void api.reload(); toast('CRM disconnected'); });
  const flow = useConnectorFlow({
    legacy: api.tools,
    onRequest: () => setRequesting(true),
    onChanged: () => void api.reload(),
    sync: (t, close) => <Sync tool={t} api={api} failed={failed} onCrm={() => { close(); setCrm(t.id); }} />,
  });

  return (
    <Page title="Connectors">
      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-8">
          <Section title="Connectors" hint="Apps Kota can read from, with the access you choose." action={flow.action}>
            {flow.body}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button type="button" className={TEXT_LINK} onClick={() => setRequesting(true)}>Request another tool</button>
              <Link href={`/admin/settings/integrations?from=${encodeURIComponent(HOME)}`} className={TEXT_LINK}>All integrations<ArrowUpRight className="size-3.5" aria-hidden /></Link>
            </div>
          </Section>

          <SyncedKnowledge />

          <Section title="Uploaded knowledge" hint="Playbooks, pricing sheets, and guidelines from your team."
            action={<button type="button" className={QUIET_BTN} onClick={() => adder.open({ start: 'note' })}><NotebookPen className="size-3.5" aria-hidden />Write a note</button>}>
            <Dropzone compact={Boolean(docs.data?.length)} onFiles={(files) => files.length && adder.open({ files })} />
            {docs.data?.length === 0 && !docs.isError ? null : (
              <div className={SURFACE}>
                <Load q={docs} rows={2}>{(rows) => (
                  <>
                    <DocTable docs={rows.slice(0, 5)} brief />
                    {rows.length > 5 ? <div className="border-t border-[color:var(--line)] px-5 py-3"><MoreLink href={DOCS}>{`View all ${rows.length} documents`}</MoreLink></div> : null}
                  </>
                )}</Load>
              </div>
            )}
          </Section>
        </div>
        <RecentChanges />
      </div>

      {adder.dialog}
      {flow.dialogs}
      {api.result ? <WorkspaceSyncResultModal open onClose={api.clearResult} provider={api.result.provider} result={api.result.outcome} /> : null}
      <RequestIntegrationModal
        isOpen={requesting} onClose={() => setRequesting(false)}
        onSubmit={async (data) => {
          const token = await useAuthStore.getState().getToken();
          if (!token) throw new Error('Not signed in');
          await submitIntegrationRequest(data, { token });
          notify(`Thanks, we received your request for ${data.name}.`, 'success');
        }}
      />
      {crmConn ? (
        <ManageCRMModal
          isOpen onClose={() => setCrm(null)} connection={crmConn} provider={crmConn.provider}
          onDisconnect={async () => { await leaveCrm.mutateAsync(crmConn.provider); }}
          onUpdateSettings={async (s) => {
            const token = await useAuthStore.getState().getToken();
            if (!token) return;
            await updateConnectionSettings(crmConn.provider, { auto_sync_enabled: s.autoSync, sync_frequency: s.syncFrequency, sync_timeline_days: s.syncTimelineDays }, { token });
            await useCRMStore.getState().fetchConnections(token);
            notify('Settings saved.', 'success');
          }}
        />
      ) : null}
    </Page>
  );
}
