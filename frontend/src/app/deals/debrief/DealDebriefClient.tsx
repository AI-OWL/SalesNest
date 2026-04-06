'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/button';
import { authFetch } from '@/lib/api/authFetch';

function DealDebriefInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionId = searchParams.get('session_id')?.trim() ?? '';
  const [invalidSession, setInvalidSession] = useState(false);

  useEffect(() => {
    if (!sessionId) {
      setInvalidSession(false);
      return;
    }
    let cancelled = false;
    setInvalidSession(false);
    (async () => {
      const sessionRes = await authFetch(`/api/training/sessions/${sessionId}`);
      if (cancelled) return;
      if (sessionRes.error || !sessionRes.data) {
        setInvalidSession(true);
        return;
      }
      router.replace(`/sessions/${sessionId}/debrief`);
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId, router]);

  return (
    <ProtectedRoute>
      <AppShell>
      <div className="page-enter p-6 max-w-2xl mx-auto space-y-6">
        <Link
          href="/sessions"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Sessions
        </Link>
        <PageHeader title="Deal Debrief" subtitle="Post-call analysis and coaching." />
        {!sessionId || invalidSession ? (
          <div
            className="rounded-2xl border p-8 text-center space-y-4"
            style={{ borderColor: 'var(--sn-border)', background: 'var(--sn-bg-card)' }}
          >
            <p className="text-sm text-muted-foreground">
              {!sessionId
                ? 'Add a session ID to open your debrief.'
                : 'Debrief not found. This session may not exist or you may not have access.'}
            </p>
            <Button variant="outline" onClick={() => router.push('/sessions')}>
              Back to Sessions
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
            <Loader2 className="h-8 w-8 animate-spin" />
            <p className="text-sm">Opening debrief…</p>
          </div>
        )}
      </div>
      </AppShell>
    </ProtectedRoute>
  );
}

export default function DealDebriefClient() {
  return (
    <Suspense
      fallback={
        <ProtectedRoute>
          <AppShell>
            <div className="flex min-h-[40vh] items-center justify-center text-muted-foreground gap-2">
              <Loader2 className="h-6 w-6 animate-spin" />
              Loading…
            </div>
          </AppShell>
        </ProtectedRoute>
      }
    >
      <DealDebriefInner />
    </Suspense>
  );
}
