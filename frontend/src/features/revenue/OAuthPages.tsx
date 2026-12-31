'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { KeyRound, Plug } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { Card, Empty, Field, INK, Load, MUTED, Select, Skeleton, Strong, Sub } from '@/features/admin-portal/ui';
import { cn } from '@/lib/utils';
import { qs, rev, useRev, type Connected } from './api';
import { SCOPES } from './ConnectPages';
import { holdConsent, takeConsent } from './pendingConsent';
import { Btn, CopyBox, Err } from './shared';

const Frame = ({ children }: { children: ReactNode }) => (
  <ProtectedRoute>
    <main className="sn-admin-theme sn-coaching flex min-h-0 flex-1 items-start justify-center overflow-y-auto bg-[color:var(--bg)] px-4 py-16 text-[13px] text-[color:var(--t1)]">
      <Card className="w-full max-w-md">{children}</Card>
    </main>
  </ProtectedRoute>
);

const HOME = '/app/integrations';

function Callback({ provider }: { provider: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const once = useRef(false);
  const [code] = useState(() => params.get('code'));
  const [state] = useState(() => params.get('state'));
  const [denied] = useState(() => params.get('error'));
  const done = useMutation({
    mutationFn: () => rev.post<Connected>(`/integrations/${encodeURIComponent(provider)}/callback`, { code, state }),
    onSuccess: (r) => { if (!r.webhook_secret) router.replace(back(r)); },
  });
  const back = (r: Connected) => `${r.return_to?.startsWith('/') && !r.return_to.startsWith('//') ? r.return_to : HOME}?manage=${encodeURIComponent(provider)}`;
  useEffect(() => {
    if (once.current || !code || !state || denied) return;
    once.current = true; // the state is single-use
    window.history.replaceState(null, '', window.location.pathname);
    done.mutate();
  }, [code, state, denied, done]);

  if (denied || !code || !state || done.error) {
    return <Empty icon={Plug} title="Couldn’t connect" text={done.error?.message ?? (denied ? 'The sign-in was cancelled or declined.' : 'This sign-in link is incomplete. Start again from Connections.')} action={{ label: 'Back to connections', href: HOME }} />;
  }
  if (done.data?.webhook_secret) {
    const r = done.data;
    return (
      <div className="flex flex-col gap-3 p-5">
        <Strong>{r.integration?.name} is connected</Strong>
        <p className={MUTED}>Copy this webhook signing secret now. It won’t be shown again.</p>
        <CopyBox label="Signing secret" value={r.webhook_secret!} />
        <div><Btn primary onClick={() => router.replace(back(r))}>Continue</Btn></div>
      </div>
    );
  }
  return <div><p role="status" className={cn('px-5 pt-5', MUTED)}>Finishing the connection…</p><Skeleton rows={2} /></div>;
}

export const OAuthCallback = ({ provider }: { provider: string }) => <Frame><Callback provider={provider} /></Frame>;

type Consent = { client: string; redirect_host: string; requested_scope: string; role_scope: string; workspace: string };

function ConsentForm({ request }: { request: string }) {
  const q = useRev<Consent>(`/integrations/mcp/consent${qs({ request })}`, { once: true });
  const [scopes, setScopes] = useState('read_only');
  const settled = q.isFetched;
  useEffect(() => { if (settled) takeConsent(); }, [settled]);
  const decide = useMutation({
    mutationFn: (approve: boolean) => rev.post<{ redirect: string }>('/integrations/mcp/consent', { request, approve, scopes }),
    onSuccess: ({ redirect }) => { if (/^https?:\/\//.test(redirect)) window.location.assign(redirect); },
  });
  const busy = decide.isPending || decide.isSuccess;
  return (
    <Load q={q}>{(c) => (
      <div className="flex flex-col gap-4 p-5">
        <h1 className={cn('text-[18px] font-semibold', INK)}>Connect {c.client} to SalesNest?</h1>
        <p className={MUTED}>This app will act as you in <Strong>{c.workspace}</Strong> with your {c.role_scope} access. Its name is self-reported, so only continue if you started this.</p>
        <Sub>You’ll return to {c.redirect_host}.</Sub>
        {c.requested_scope === 'read_write'
          ? <Field label="Access" hint="Read and write lets it create bots and drills and make other changes your role allows."><Select value={scopes} onChange={setScopes} options={SCOPES} /></Field>
          : <p className={MUTED}>Access: read only.</p>}
        <Err m={decide} />
        <div className="flex justify-end gap-2">
          <Btn disabled={busy} onClick={() => decide.mutate(false)}>Deny</Btn>
          <Btn primary busy={busy} onClick={() => decide.mutate(true)}>Allow</Btn>
        </div>
      </div>
    )}</Load>
  );
}

export function McpConsent() {
  const request = useSearchParams().get('request');
  useEffect(() => { if (request) holdConsent(request); }, [request]);
  return <Frame>{request ? <ConsentForm request={request} /> : <Empty icon={KeyRound} title="Nothing to authorize" text="Start the connection from your MCP client." action={{ label: 'Open connections', href: HOME }} />}</Frame>;
}
