'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import { Activity, CheckCheck, FileText } from 'lucide-react';
import { ToolLogo } from '@/components/company-dna/dnaUi';
import { Segmented } from '@/features/admin-portal/AdminTabs';
import { useIsLive } from '@/features/admin-portal/api';
import { Badge, Card, Empty, FOCUS_RING, human, INK, joined, Load, MUTED, Paged, Row, Rows, Strong, Sub, Table, TD, TEXT_LINK, useToast, when, type Tone } from '@/features/admin-portal/ui';
import { cn } from '@/lib/utils';
import { rev, useAct, useRev, type HookEvent, type HookHealth, type Integration, type Mcp, type McpCall, type Review, type SyncedDoc } from './api';
import { ReviewItem } from './ReviewPages';
import { AiTitle, Btn, Err, H3, useLinks } from './shared';

const LiveNote = () => (useIsLive() ? <span className="inline-flex items-center gap-1.5 text-[12px] text-[color:var(--t3)]"><span aria-hidden className="size-1.5 rounded-full bg-[color:var(--g)]" />Live</span> : null);

// --- webhooks ---

const EVENT: Record<string, Tone> = { processed: 'green', failed: 'red', received: 'blue', processing: 'blue' };

export function WebhookHealth({ i }: { i: Integration }) {
  const path = `/integrations/${i.provider}/events`;
  const health = useRev<HookHealth>(`${path}/health`);
  const events = useRev<HookEvent[]>(path);
  const retry = useAct((id: string) => rev.post(`${path}/${id}/retry`));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2"><H3>Webhook health, last 24 hours</H3><LiveNote /></div>
      <Load q={health} rows={1}>{(h) => (
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {([['Received', h.total], ['Processed', h.processed], ['In progress', h.pending], ['Failed', h.failed]] as const).map(([k, n]) => (
            <div key={k} className="rounded-lg border border-[color:var(--line)] px-3 py-2">
              <dt className="text-[12px] text-[color:var(--t3)]">{k}</dt>
              <dd className={cn('text-[16px] font-medium tabular-nums', k === 'Failed' && n ? 'text-[color:var(--r)]' : INK)}>{n}</dd>
            </div>
          ))}
        </dl>
      )}</Load>
      <H3>Recent events</H3>
      <Err m={retry} />
      <div className="overflow-hidden rounded-lg border border-[color:var(--line)]">
        <Load q={events} rows={2}>{(rows) => rows.length ? (
          <Paged items={rows} size={8}>{(page) => (
            <Table head={['Event', 'Received', 'Status']}>
              {page.map((e) => (
                <tr key={e.id}>
                  <td className={cn(TD, 'break-words')}><span className={INK}>{e.event_type}</span>{e.error_message ? <Sub>{e.error_message}</Sub> : null}</td>
                  <td className={cn(TD, 'whitespace-nowrap', MUTED)}>{when(e.received_at)}</td>
                  <td className={TD}><div className="flex items-center gap-2">
                    <Badge tone={EVENT[e.status]}>{human(e.status)}</Badge>
                    {e.status === 'failed' ? <Btn busy={retry.isPending && retry.variables === e.id} disabled={retry.isPending} onClick={() => retry.mutate(e.id)}>Retry</Btn> : null}
                  </div></td>
                </tr>
              ))}
            </Table>
          )}</Paged>
        ) : <Empty icon={Activity} title="No webhook events received" text={i.webhook_mode === 'push' ? `Events show up here when ${i.name} reports a change.` : 'Send an event to the webhook URL above, then check again.'} action={{ label: 'Check again', onClick: () => { void events.refetch(); void health.refetch(); } }} />}</Load>
      </div>
    </div>
  );
}

// --- CRM review queue ---

export function CrmReviews() {
  const l = useLinks();
  const q = useRev<Review[]>('/review-queue?status=pending');
  return (
    <Card title="CRM updates to review" hint="Details pulled from recent calls. Approving writes them to your CRM." action={<Link href={l.review} className={TEXT_LINK}>Open review queue</Link>}>
      <Load q={q} rows={2}>{(rows) => {
        const crm = rows.filter((r) => r.kind === 'crm_field');
        return crm.length ? <Paged items={crm} size={5}>{(page) => <ul className="divide-y divide-[color:var(--line)]">{page.map((r) => <ReviewItem key={r.id} r={r} />)}</ul>}</Paged>
          : <Empty icon={CheckCheck} title="No CRM updates to review" text="Suggestions appear after a scored call on a deal synced from your CRM." action={{ label: 'See past decisions', href: `${l.review}?status=approved` }} />;
      }}</Load>
    </Card>
  );
}

// --- synced documents ---

export const SHARING: [string, string][] = [['private', 'Only me'], ['source', 'Same people as the source'], ['team', 'My team']];
const sharingName = (d: SyncedDoc) => (d.sharing === 'workspace' ? 'Whole workspace' : d.mine ? SHARING.find(([k]) => k === d.sharing)?.[1] : 'Shared with you');

export function SyncedDocs({ onAdd }: { onAdd?: () => void }) {
  const q = useRev<SyncedDoc[]>('/integrations/documents');
  return (
    <Card title={<AiTitle>Synced documents</AiTitle>} hint="Documents you can access. Kota and buyer bots use them only for the people each one is shared with.">
      <Load q={q} rows={2}>{(rows) => rows.length ? (
        <Paged items={rows} size={8}>{(page) => <Rows>{page.map((d) => (
          <Row key={d.id}>
            <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
              <ToolLogo id={d.provider} small />
              <div className="min-w-0"><Strong>{d.title}</Strong><Sub>{joined(d.provider === 'notion' ? 'Notion' : 'Google Drive', sharingName(d))}</Sub></div>
            </div>
            {d.url?.startsWith('https://') ? <a href={d.url} target="_blank" rel="noreferrer" className={TEXT_LINK} aria-label={`Open ${d.title}`}>Open</a> : null}
          </Row>
        ))}</Rows>}</Paged>
      ) : <Empty icon={FileText} title="No synced documents yet" text="Connect Google Drive or Notion and choose which documents to bring in." action={onAdd ? { label: 'Choose documents', onClick: onAdd } : undefined} />}</Load>
    </Card>
  );
}

// --- MCP setup ---

const KEY = '<YOUR_SN_MCP_KEY>';
const json = (v: unknown) => JSON.stringify(v, null, 2);
type Client = 'claude' | 'cursor' | 'chatgpt' | 'vscode' | 'codex';
const CLIENTS: [Client, string][] = [['claude', 'Claude'], ['cursor', 'Cursor'], ['chatgpt', 'ChatGPT'], ['vscode', 'VS Code'], ['codex', 'Codex']];

/** Setup for each client. OAuth is preferred where the server offers it. */
function snippet(c: Client, url: string, oauth: boolean, keyed: boolean): [string, string] {
  const headers = keyed ? { headers: { Authorization: `Bearer ${KEY}` } } : {};
  switch (c) {
    case 'claude':
      return [keyed ? 'Run this in a terminal for Claude Code.' : 'Run this in a terminal for Claude Code, then run /mcp to sign in. In Claude Desktop, add the URL under Settings → Connectors.',
        `claude mcp add --transport http salesnest ${url}${keyed ? ` --header "Authorization: Bearer ${KEY}"` : ''}`];
    case 'cursor':
      return ['Add this to ~/.cursor/mcp.json.', json({ mcpServers: { salesnest: { url, ...headers } } })];
    case 'vscode':
      return ['Add this to .vscode/mcp.json.', json({ servers: { salesnest: { type: 'http', url, ...headers } } })];
    case 'codex':
      return [keyed ? 'Add this to ~/.codex/config.toml and set SALESNEST_MCP_KEY to your API key.' : 'Add this to ~/.codex/config.toml, then run codex mcp login salesnest.',
        `[mcp_servers.salesnest]\nurl = "${url}"${keyed ? '\nbearer_token_env_var = "SALESNEST_MCP_KEY"' : ''}`];
    case 'chatgpt':
      return [oauth ? 'In ChatGPT, turn on developer mode in connector settings, create a connector, and enter these values. ChatGPT connectors sign in with OAuth.' : 'ChatGPT connectors need OAuth, which is turned off on this server. Use Codex with an API key.',
        oauth ? json({ name: 'SalesNest', mcp_server_url: url, authentication: 'OAuth' }) : ''];
  }
}

export function McpSetup({ m }: { m: Mcp }) {
  const toast = useToast();
  const [client, setClient] = useState<Client>('claude');
  const [mode, setMode] = useState<'oauth' | 'key'>('oauth');
  const keyed = !m.oauth_enabled || mode === 'key';
  const [how, code] = snippet(client, m.url, m.oauth_enabled, keyed);
  const copy = useMutation({ mutationFn: () => navigator.clipboard.writeText(code), onSuccess: () => toast('Setup copied') });
  return (
    <Card title="Connect a client" action={m.oauth_enabled && client !== 'chatgpt' ? <Segmented label="Sign-in method" value={mode} onChange={setMode} options={[['oauth', 'OAuth'], ['key', 'API key']]} /> : null} pad>
      <Segmented label="MCP client" value={client} onChange={(v) => { setClient(v); copy.reset(); }} options={CLIENTS} />
      <p className={MUTED}>{how}</p>
      {code ? <>
        <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-[color:var(--line)] bg-[color:var(--s3)] p-3 font-mono text-[12px] text-[color:var(--t1)]">{code}</pre>
        <div className="flex flex-wrap items-center gap-3">
          <Btn onClick={() => copy.mutate()}>Copy setup</Btn>
          {copy.error ? <Sub>Couldn’t copy automatically. Select the text and copy it.</Sub> : code.includes(KEY) ? <Sub>Replace {KEY} with a key you create below.</Sub> : null}
        </div>
      </> : null}
    </Card>
  );
}

const OUTCOME: Record<string, [string, Tone]> = { ok: ['Succeeded', 'green'], denied_scope: ['Needs write access', 'amber'], denied_role: ['Not permitted', 'amber'], invalid: ['Invalid input', 'amber'], unknown_tool: ['Unknown tool', 'amber'], error: ['Failed', 'red'] };

export function McpActivity({ onAdd }: { onAdd: () => void }) {
  const q = useRev<McpCall[]>('/integrations/mcp/activity');
  return (
    <Card title="Recent MCP activity" hint="Tool calls recorded in the audit log. Sensitive parameters are redacted." action={<LiveNote />}>
      <Load q={q} rows={3}>{(rows) => rows.length ? (
        <Paged items={rows} size={10}>{(page) => (
          <Table head={['Tool', 'Called by', 'Result', 'When']}>
            {page.map((r) => {
              const [label, tone] = OUTCOME[r.outcome ?? ''] ?? [human(r.outcome), 'gray' as Tone];
              return (
                <tr key={r.id}>
                  <td className={TD}>
                    <code className={cn('text-[12px]', INK)}>{r.tool}</code>
                    {r.params && Object.keys(r.params).length ? (
                      <details className="mt-1">
                        <summary className={cn('w-fit cursor-pointer rounded text-[12px] text-[color:var(--t3)] hover:text-[color:var(--t1)]', FOCUS_RING)}>Parameters</summary>
                        <pre className="mt-1 max-w-md whitespace-pre-wrap break-all rounded-md bg-[color:var(--s3)] p-2 font-mono text-[11px] text-[color:var(--t2)]">{json(r.params)}</pre>
                      </details>
                    ) : null}
                  </td>
                  <td className={cn(TD, MUTED)}>{r.actor ?? '—'}</td>
                  <td className={cn(TD, 'whitespace-nowrap')}><Badge tone={tone}>{label}</Badge></td>
                  <td className={cn(TD, 'whitespace-nowrap', MUTED)}>{when(r.created_at)}</td>
                </tr>
              );
            })}
          </Table>
        )}</Paged>
      ) : <Empty icon={Activity} title="No MCP activity yet" text="Tool calls show up here once a connected client uses one." action={{ label: 'Create API key', onClick: onAdd }} />}</Load>
    </Card>
  );
}
