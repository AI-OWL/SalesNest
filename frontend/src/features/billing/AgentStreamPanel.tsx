'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { authSSE } from '@/lib/api/authFetch';

export function AgentStreamPanel({ accessAllowed }: { accessAllowed: boolean }) {
  const [prompt, setPrompt] = useState('Summarize this discovery call and list objections.');
  const [output, setOutput] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  async function run() {
    setRunning(true);
    setOutput('');
    setStatus('Connecting…');
    await authSSE('/api/v1/agent/stream', {
      method: 'POST',
      body: { message: prompt },
      onMessage: (event) => {
        const payload = event as { event?: string; data?: string } | Record<string, unknown>;
        const name = String((payload as { event?: string }).event || (payload as { type?: string }).type || '');
        let data: Record<string, unknown> = {};
        const raw = (payload as { data?: string }).data;
        if (typeof raw === 'string') {
          try {
            data = JSON.parse(raw) as Record<string, unknown>;
          } catch {
            data = { text: raw };
          }
        } else if (payload && typeof payload === 'object') {
          data = payload as Record<string, unknown>;
        }
        if (name === 'token' || data.text) {
          setOutput((prev) => prev + String(data.text || ''));
        }
        if (name === 'status' || name === 'tool') {
          setStatus(String(data.stage || data.name || name));
        }
        if (name === 'done') setStatus('Done');
        if (name === 'error') setStatus(String(data.message || 'Error'));
      },
      onError: (message) => {
        setStatus(message);
        setRunning(false);
      },
      onComplete: () => setRunning(false),
    });
  }

  return (
    <Card className="rounded-[12px] border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold tracking-[-0.01em]">Workspace agent</CardTitle>
        <CardDescription className="text-xs leading-relaxed">
          Live streaming assistant for paid workspaces. Unavailable when billing is past due.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 pt-0">
        {!accessAllowed && (
          <p className="text-sm text-muted-foreground">Subscribe first. Unpaid workspaces cannot run the agent.</p>
        )}
        <textarea
          className="min-h-[90px] w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/20 p-3 text-sm text-foreground outline-none focus:border-[color:var(--blue)] focus:ring-2 focus:ring-[color:var(--blue)]/15"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          disabled={!accessAllowed || running}
        />
        <Button onClick={run} disabled={!accessAllowed || running || !prompt.trim()}>
          {running ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Stream response
        </Button>
        {status && <p className="text-xs text-muted-foreground">{status}</p>}
        {output && (
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/25 p-3 text-sm">
            {output}
          </pre>
        )}
      </CardContent>
    </Card>
  );
}
