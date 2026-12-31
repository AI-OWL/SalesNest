'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { MessagesSquare, Repeat, Send, Sparkles } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { adminApi, adminKey, useAdminContext, useAdminMutation, useAdminQuery } from './api';
import { sourceName, ToolApproval } from './ConnectorFlow';
import { ScorecardEditor } from './KnowledgePages';
import { BLANK_PERSONA, BotEditor } from './RoleplayPages';
import type { Automation, KotaDraft, KotaThread, KotaThreadDetail } from './types';
import { Area, Badge, Bone, Card, Confirm, Empty, FOCUS_RING, Field, human, InlineError, Input, joined, Load, Modal, MUTED, Page, PRIMARY_BTN, QUIET_BTN, Row, Rows, Select, Strong, Sub, Submit, SURFACE, useParam, useToast, when } from './ui';

type View = 'ask' | 'create' | 'shared';
const COPY: Record<View, [string, string, string]> = {
  ask: ['Ask Anything', 'Answers drawn only from your last 30 days of workspace data and your knowledge base', 'Ask about a rep, a skill gap, or a deal…'],
  create: ['Creation Assist', 'Draft buyer bots and scorecards from your team’s real gaps', 'Describe the bot or scorecard you need…'],
  shared: ['Shared Chats', 'Conversations other admins have shared with the workspace', 'Continue this chat…'],
};

function DraftCard({ d }: { d: KotaDraft }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const base = { name: d.name, description: d.description, call_type: d.call_type };
  return (
    <div className="mt-3 flex flex-col gap-2 rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] p-3">
      <div className="flex items-center gap-2"><Badge tone="blue">{d.kind === 'bot' ? 'Bot draft' : 'Scorecard draft'}</Badge><Strong>{d.name}</Strong></div>
      <p className={MUTED}>{d.kind === 'bot' ? d.situation : d.description}</p>
      <ul className={cn('list-disc pl-4', MUTED)}>{(d.kind === 'bot' ? d.objections : d.criteria.map((c) => `${c.name} (weight ${c.weight})`)).map((x, i) => <li key={i}>{x}</li>)}</ul>
      <div><button type="button" className={PRIMARY_BTN} onClick={() => setOpen(true)}>Review and save</button></div>
      {open && d.kind === 'bot' ? <BotEditor onClose={close} seed={{ draft: { ...base, persona_config: { ...BLANK_PERSONA, persona_name: d.persona_name, job_title: d.job_title, situation: d.situation, goal: d.goal, objections: d.objections } } }} /> : null}
      {open && d.kind === 'scorecard' ? <ScorecardEditor onClose={close} draft={{ ...base, criteria: d.criteria.map((c) => ({ ...c, tags: [] })) }} /> : null}
    </div>
  );
}

export function KotaPage({ view }: { view: View }) {
  const [title, meta, placeholder] = COPY[view];
  const [id, setId] = useParam('thread');
  const [text, setText] = useState('');
  const client = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const ctx = useAdminContext().data;
  const list = useAdminQuery<KotaThread[]>(view === 'shared' ? '/kota/threads?shared=true' : '/kota/threads');
  const thread = useAdminQuery<KotaThreadDetail>(id ? `/kota/threads/${id}` : null, { poll: false });
  const keep = (t: KotaThreadDetail) => client.setQueryData(adminKey(userId, `/kota/threads/${t.id}`), t);
  const send = useAdminMutation((message: string) => adminApi.ai<KotaThreadDetail>('/kota/chat', { message, thread_id: id, mode: view === 'create' ? 'create' : 'ask' }).then((t) => { keep(t); return t; }), (t) => { setText(''); if (t.id !== id) setId(t.id); });
  const share = useAdminMutation((is_shared: boolean) => adminApi.patch<KotaThreadDetail>(`/kota/threads/${id}`, { is_shared }).then(keep));
  const remove = useAdminMutation(() => adminApi.del(`/kota/threads/${id}`));
  const end = useRef<HTMLDivElement>(null);
  const t = id ? thread.data : undefined;
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [t?.messages.length, send.isPending]);
  const pick = (next: string | null) => { send.reset(); share.reset(); setId(next); };
  const canWrite = view !== 'shared' ? !id || Boolean(t?.is_mine) : Boolean(t?.is_mine);
  const submit = () => { if (text.trim() && !send.isPending) send.mutate(text.trim()); };

  return (
    <Page title={title} meta={meta} actions={view !== 'shared' && id ? <button type="button" className={QUIET_BTN} onClick={() => pick(null)}>New chat</button> : null}>
      {ctx && !ctx.ai_enabled && view !== 'shared' ? <p role="status" className="rounded-lg bg-[color:var(--at)] px-3 py-2 text-[color:var(--t1)]">AI isn’t configured for this environment, so Kota can’t answer questions about your data.</p> : null}
      <div className="grid items-start gap-4 lg:grid-cols-[240px_1fr]">
        <Card title={view === 'shared' ? 'Shared' : 'History'} className="max-h-60 lg:max-h-[640px]">
          <div className="min-h-0 overflow-y-auto">
            <Load q={list} rows={3}>{(all) => {
              const rows = view === 'shared' ? all : all.filter((x) => x.mode === view);
              return rows.length ? <ul className="p-1.5">{rows.map((x) => (
                <li key={x.id}><button type="button" disabled={send.isPending} onClick={() => pick(x.id)} className={cn('w-full rounded-md px-2.5 py-2 text-left transition-colors', FOCUS_RING, x.id === id ? 'bg-[color:var(--bt)] text-[color:var(--blue-h)]' : 'hover:bg-[color:var(--s3)]')}>
                  <span className="block truncate font-medium">{x.title}</span><span className="block truncate text-[12px] text-[color:var(--t3)]">{joined(view === 'shared' && x.owner_name, when(x.updated_at))}</span>
                </button></li>
              ))}</ul> : <p className={cn('p-4', MUTED)}>{view === 'shared' ? 'No shared chats yet.' : 'No chats yet.'}</p>;
            }}</Load>
          </div>
        </Card>

        <section className={cn(SURFACE, 'h-[min(640px,calc(100dvh-220px))] min-h-[420px]')}>
          {t ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[color:var(--line)] px-4 py-2.5">
              <p className="min-w-0 flex-1 truncate font-medium">{t.title}</p>
              {t.is_mine ? <div className="flex gap-2">
                <button type="button" className={QUIET_BTN} disabled={share.isPending} onClick={() => share.mutate(!t.is_shared)}>{t.is_shared ? 'Stop sharing' : 'Share'}</button>
                <Confirm label="Delete" title="Delete this chat?" text="The conversation is removed for everyone." run={() => remove.mutateAsync()} onDone={() => pick(null)} />
              </div> : <Sub>Shared by {t.owner_name}</Sub>}
            </div>
          ) : null}
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4" aria-live="polite">
            {share.error ? <InlineError message={share.error.message} onDismiss={share.reset} /> : null}
            {id ? <Load q={thread}>{(d) => d.messages.map((m) => m.role === 'user'
              ? <p key={m.id} className="max-w-[85%] self-end whitespace-pre-wrap break-words rounded-xl bg-[color:var(--blue)] px-3.5 py-2 text-white">{m.content}</p>
              : <div key={m.id} className="max-w-[90%] self-start rounded-xl bg-[color:var(--s3)] px-3.5 py-2.5">
                  <p className="whitespace-pre-wrap break-words">{m.content}</p>
                  {m.sources.length ? <Sub className="mt-2">Sources: {m.sources.map(sourceName).join(', ')}</Sub> : null}
                  {m.draft ? <DraftCard d={m.draft} /> : null}
                  {d.is_mine && !send.isPending && m.id === d.messages[d.messages.length - 1].id ? <ToolApproval key={m.id} threadId={d.id} messageId={m.id} /> : null}
                </div>)}</Load>
              : send.isPending ? null
              : view === 'shared' ? <div className="my-auto"><Empty icon={MessagesSquare} title={list.data?.length ? 'Choose a shared chat' : 'No shared chats yet'} text={ctx && ctx.visibility !== 'all_data' ? 'Seeing other admins’ shared chats requires access to all workspace data.' : 'Use Share on any of your chats to make it visible to other admins.'} action={{ label: 'Start a chat', href: '/admin/kota' }} /></div>
              : <div className="my-auto flex flex-col items-center text-center"><span className="mb-3 flex size-10 items-center justify-center rounded-full bg-[color:var(--bt)] text-[color:var(--blue-h)]"><Sparkles className="size-5" aria-hidden /></span><p className="text-[15px] font-medium">{view === 'create' ? 'What do you want to build?' : 'What do you want to know?'}</p><p className={cn('mt-1 max-w-sm', MUTED)}>{view === 'create' ? 'For example, “Draft a buyer bot for our weakest skill” or “Create a discovery call scorecard.”' : 'For example, “Who needs coaching this week?” or “Which objections do we lose most?”'}</p></div>}
            {send.isPending ? <>
              <p className="max-w-[85%] self-end whitespace-pre-wrap break-words rounded-xl bg-[color:var(--blue)] px-3.5 py-2 text-white opacity-70">{send.variables}</p>
              <div role="status" aria-label="Kota is answering" className="flex w-2/3 flex-col gap-2"><Bone className="h-4 w-full" /><Bone className="h-4 w-3/4" /></div>
            </> : null}
            <div ref={end} />
          </div>
          {canWrite ? (
            <form className="flex flex-col gap-2 border-t border-[color:var(--line)] p-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
              {send.error ? <InlineError message={send.error.message} onRetry={submit} /> : null}
              <div className="flex items-end gap-2">
                <Area rows={2} aria-label="Message Kota" maxLength={4000} placeholder={placeholder} className="resize-none" readOnly={send.isPending} value={text} onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} />
                <Submit busy={send.isPending} disabled={!text.trim()}>{send.isPending ? null : <Send className="size-3.5" aria-hidden />}Send</Submit>
              </div>
            </form>
          ) : null}
        </section>
      </div>
    </Page>
  );
}

export function AutomationsPage() {
  const q = useAdminQuery<Automation[]>('/kota/automations');
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const blank = { name: '', prompt: '', cadence: 'weekly' };
  const [f, setF] = useState(blank);
  const create = useAdminMutation(() => adminApi.post('/kota/automations', f), () => { setOpen(false); setF(blank); toast('Automation created'); });
  const toggle = useAdminMutation((a: Automation) => adminApi.patch(`/kota/automations/${a.id}`, { enabled: !a.enabled }));
  const run = useAdminMutation((id: string) => adminApi.ai(`/kota/automations/${id}/run`), () => toast('Automation finished'));
  const remove = useAdminMutation((id: string) => adminApi.del(`/kota/automations/${id}`));
  const err = toggle.error ?? run.error;
  const start = () => { create.reset(); setOpen(true); };
  return (
    <Page title="Automations" meta="Have Kota answer the same question on a schedule. Results collect in one chat." actions={<button type="button" className={PRIMARY_BTN} onClick={start}>New automation</button>}>
      {err ? <InlineError message={err.message} onDismiss={() => { toggle.reset(); run.reset(); }} /> : null}
      <Card><Load q={q}>{(rows) => rows.length ? <Rows>{rows.map((a) => (
        <Row key={a.id}>
          <div className="min-w-0 flex-1 basis-72">
            <div className="flex items-center gap-2"><Strong>{a.name}</Strong><Badge>{human(a.cadence)}</Badge></div>
            <p className={cn('mt-0.5', MUTED)}>{a.prompt}</p>
            <Sub>{joined(a.enabled ? `Next run ${when(a.next_run_at)}` : 'Paused', a.last_run_at ? `Last run ${when(a.last_run_at)}` : 'Never run')}</Sub>
            {a.last_error ? <p className="text-[12px] text-[color:var(--r)]">{a.last_error}</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {a.thread_id ? <Link href={`/admin/kota?thread=${a.thread_id}`} className={QUIET_BTN}>Results</Link> : null}
            <button type="button" className={QUIET_BTN} disabled={run.isPending} onClick={() => run.mutate(a.id)}>{run.isPending && run.variables === a.id ? 'Running…' : 'Run now'}</button>
            <Confirm label="Delete" title={`Delete ${a.name}?`} text="It stops running. Past results stay in your chat history." run={() => remove.mutateAsync(a.id)} />
            <Switch aria-label={`Enable ${a.name}`} className="ml-2" checked={a.enabled} disabled={toggle.isPending} onCheckedChange={() => toggle.mutate(a)} />
          </div>
        </Row>
      ))}</Rows> : <Empty icon={Repeat} title="No automations yet" text="Schedule a weekly summary of reps who need coaching, or any other question." action={{ label: 'New automation', onClick: start }} />}</Load></Card>
      {open ? (
        <Modal title="New automation" onClose={() => setOpen(false)} onSubmit={() => create.mutate()} submit="Create" busy={create.isPending} error={create.error}>
          <Field label="Name"><Input required maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Question for Kota"><Area required minLength={5} maxLength={2000} placeholder="Which reps need coaching and why?" value={f.prompt} onChange={(e) => setF({ ...f, prompt: e.target.value })} /></Field>
          <Field label="Runs"><Select value={f.cadence} options={[['daily', 'Daily'], ['weekly', 'Weekly']]} onChange={(cadence) => setF({ ...f, cadence })} /></Field>
        </Modal>
      ) : null}
    </Page>
  );
}
