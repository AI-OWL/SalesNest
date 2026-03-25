'use client';

import { useCallback, useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
import { ArrowLeft, Download, Loader2, RefreshCw } from 'lucide-react';

export default function SessionReportPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-screen">
          <Loader2 className="w-10 h-10 animate-spin text-primary" />
        </div>
      }
    >
      <SessionReportInner />
    </Suspense>
  );
}

function SessionReportInner() {
  const params = useParams();
  const router = useRouter();
  const getToken = useAuthStore((s) => s.getToken);
  const sessionId = params?.sessionId as string;
  const [status, setStatus] = useState<string>('loading');
  const [report, setReport] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sessionId) return;
    setError(null);
    const { data, error: err } = await api.get<{ status: string; report: Record<string, unknown> | null }>(
      `/api/scoring/sessions/${sessionId}/coaching-report`
    );
    if (err) {
      setError(err);
      setStatus('error');
      return;
    }
    setStatus(data?.status || 'none');
    setReport(data?.report || null);
  }, [sessionId]);

  const kickoff = useCallback(async () => {
    if (!sessionId) return;
    await api.post(`/api/scoring/sessions/${sessionId}/coaching-report/generate`);
    setStatus('generating');
  }, [sessionId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (status !== 'generating' && status !== 'none' && status !== 'pending') return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [status, load]);

  const es = (report?.executive_summary || {}) as Record<string, unknown>;
  const headline = (es.headline as string) || 'Coaching report';
  const grade = (es.overall_grade as string) || '—';
  const score = es.overall_score as number | undefined;

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="max-w-4xl mx-auto px-6 py-8 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="sm" asChild>
                <Link href={`/training/${sessionId}/results`}>
                  <ArrowLeft className="w-4 h-4 mr-1" /> Back to results
                </Link>
              </Button>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={kickoff} disabled={status === 'generating'}>
                <RefreshCw className={`w-4 h-4 mr-1 ${status === 'generating' ? 'animate-spin' : ''}`} />
                Regenerate
              </Button>
              <Button
                size="sm"
                disabled={!report}
                onClick={async () => {
                  const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
                  const token = await getToken();
                  const res = await fetch(`${base}/api/scoring/sessions/${sessionId}/coaching-report/pdf`, {
                    headers: token ? { Authorization: `Bearer ${token}` } : {},
                  });
                  if (!res.ok) return;
                  const blob = await res.blob();
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `salesnest-report-${sessionId.slice(0, 8)}.pdf`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                <Download className="w-4 h-4 mr-1" /> PDF
              </Button>
            </div>
          </div>

          <div>
            <h1 className="text-2xl font-bold text-foreground">Call performance report</h1>
            <p className="text-sm text-muted-foreground mt-1 font-mono">{sessionId}</p>
          </div>

          {error && (
            <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {error}
            </div>
          )}

          {(status === 'generating' || status === 'pending' || status === 'none') && !report && (
            <div className="rounded-2xl border border-border bg-card p-10 text-center space-y-4">
              <Loader2 className="w-10 h-10 animate-spin text-primary mx-auto" />
              <p className="text-foreground font-semibold">
                {status === 'generating' ? 'Generating your AI coaching report…' : 'No report yet.'}
              </p>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                We analyze your transcript and scores to produce key moments, phrase fixes, and next steps.
              </p>
              {status !== 'generating' && (
                <Button onClick={kickoff}>Generate report</Button>
              )}
            </div>
          )}

          {report && (
            <>
              <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
                <div className="flex flex-wrap items-end gap-6">
                  <div
                    className="text-6xl font-black tabular-nums"
                    style={{ color: 'var(--sn-red)' }}
                  >
                    {grade}
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Overall</p>
                    <p className="text-3xl font-bold text-foreground">
                      {score != null ? `${Math.round(score)} / 100` : '—'}
                    </p>
                  </div>
                </div>
                <p className="text-lg font-semibold text-foreground leading-snug">{headline}</p>
                {Array.isArray(es.what_went_well) && (es.what_went_well as string[]).length > 0 && (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-2">
                      What went well
                    </p>
                    <ul className="list-disc list-inside text-sm text-foreground space-y-1">
                      {(es.what_went_well as unknown[]).map((w, i) => (
                        <li key={i}>{String(w)}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {String(es.critical_improvement ?? '').length > 0 && (
                  <p className="text-sm">
                    <span className="font-semibold text-warning">Focus: </span>
                    <span className="text-foreground">{String(es.critical_improvement)}</span>
                  </p>
                )}
                {String(es.readiness_assessment ?? '').length > 0 && (
                  <p className="text-sm text-muted-foreground border-t border-border pt-4">
                    {String(es.readiness_assessment)}
                  </p>
                )}
              </section>

              <section className="rounded-2xl border border-border bg-card p-6">
                <h2 className="text-lg font-bold text-foreground mb-4">Key moments</h2>
                <ul className="space-y-4">
                  {(((report.key_moments as unknown[]) || []) as Record<string, unknown>[]).map((m, i) => (
                    <li key={i} className="border-l-2 border-primary/40 pl-4">
                      <p className="text-xs text-muted-foreground">{String(m.timestamp_label || '')}</p>
                      <p className="font-semibold text-foreground">{String(m.title || '')}</p>
                      <p className="text-sm text-muted-foreground mt-1 italic">&ldquo;{String(m.transcript_clip || '')}&rdquo;</p>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="rounded-2xl border border-border bg-card p-6">
                <h2 className="text-lg font-bold text-foreground mb-4">Phrase improvements</h2>
                <div className="space-y-4">
                  {(((report.phrase_corrections as unknown[]) || []) as Record<string, unknown>[]).map((p, i) => (
                    <div key={i} className="grid sm:grid-cols-2 gap-3 text-sm">
                      <div className="rounded-xl bg-muted/50 p-3">
                        <p className="text-xs font-bold text-warning mb-1">You said</p>
                        {String(p.original_phrase || '')}
                      </div>
                      <div className="rounded-xl bg-primary/5 p-3 border border-primary/20">
                        <p className="text-xs font-bold text-success mb-1">Better</p>
                        {String(p.improved_phrase || '')}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <div className="flex justify-center pb-8">
                <Button variant="outline" onClick={() => router.push('/training')}>
                  Back to training
                </Button>
              </div>
            </>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
