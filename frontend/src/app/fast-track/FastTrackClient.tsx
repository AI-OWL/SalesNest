'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Zap } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api/authFetch';

interface FastTrackSessionRow {
  id?: string;
  session_id?: string;
  started_at?: string;
  status?: string;
  metadata?: Record<string, unknown>;
}

export default function FastTrackClient() {
  const router = useRouter();
  const [sessions, setSessions] = useState<FastTrackSessionRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await api.get<{ sessions?: FastTrackSessionRow[] }>('/api/training/fast-track');
      if (!cancelled) {
        if (res.data?.sessions) setSessions(res.data.sessions);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="page-enter p-6 max-w-4xl mx-auto space-y-8">
          <PageHeader
            title="Fast Track"
            subtitle="Accelerated training paths for your sales team."
            backHref="/home"
            backLabel="Back to dashboard"
            icon={<Zap className="w-5 h-5" style={{ color: 'var(--sn-red)' }} />}
          />

          {loading ? (
            <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
              <Loader2 className="h-6 w-6 animate-spin" />
              Loading…
            </div>
          ) : sessions.length === 0 ? (
            <div
              className="rounded-2xl border p-8 text-center text-muted-foreground"
              style={{ borderColor: 'var(--sn-border)', background: 'var(--sn-bg-card)' }}
            >
              <p className="text-sm max-w-md mx-auto leading-relaxed">
                No fast-track sessions yet. When you complete training onboarding with a fast-track
                training path, or start sessions tagged for fast track, they will appear here.
              </p>
              <Button className="mt-6" variant="outline" onClick={() => router.push('/hatch/admin')}>
                Go to program admin
              </Button>
            </div>
          ) : (
            <ul className="space-y-3">
              {sessions.map((s) => {
                const id = String(s.id ?? s.session_id ?? '');
                return (
                  <li
                    key={id}
                    className="rounded-xl border border-border bg-card p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-foreground">Session {id.slice(0, 8)}…</p>
                      <p className="text-xs text-muted-foreground capitalize">{s.status ?? '—'}</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => router.push(`/sessions/${id}`)}>
                      Open
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
