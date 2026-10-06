'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';
import { archetypeLabel, listSessions, scoreSession, type ScoreReport, type SessionSummary } from '@/features/open-house/api';

export function ResultsView({ listingId }: { listingId: string }) {
  const params = useSearchParams();
  const requested = params.get('session');
  const [report, setReport] = useState<ScoreReport | null>(null);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const page = await listSessions(listingId);
        if (cancelled) return;
        setSessions(page.sessions);
        const sessionId = requested || page.sessions[0]?.session_id;
        if (!sessionId) return;
        const scored = await scoreSession(sessionId);
        if (!cancelled) setReport(scored);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not score this call.');
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [listingId, requested]);

  const weakest = report?.scores.find((row) => row.dimension === report.weakest_dimension);

  return (
    <div className="flex flex-col gap-4">
      {report?.mode_label ? <p className="text-sm font-medium text-[color:var(--t1)]">{report.mode_label}</p> : null}
      {error ? <p className="text-sm text-[color:var(--t1)]">{error}</p> : null}
      {!report && !error ? <p className="text-sm text-[color:var(--t2)]">Scoring the call…</p> : null}
      {report ? (
        <>
          <p className="text-sm capitalize text-[color:var(--t2)]">{archetypeLabel(report.archetype)}</p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {report.scores.map((row) => (
              <li key={row.dimension} className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 text-sm')}>
                <p className="capitalize text-[color:var(--t2)]">{row.dimension.replace(/_/g, ' ')}</p>
                <p className="mt-1 text-2xl font-semibold text-[color:var(--t1)]">{row.score}</p>
                {row.evidence ? <p className="mt-2 text-[color:var(--t1)]">“{row.evidence}”</p> : null}
                <p className="mt-2 text-[color:var(--t2)]">{row.improvement}</p>
              </li>
            ))}
          </ul>
          {weakest ? (
            <Link
              href={`/open-house/${listingId}/practice`}
              className="w-fit rounded-lg border border-[color:var(--blue)] bg-[color:var(--s2)] px-3 py-2 text-sm font-medium text-[color:var(--t1)]"
            >
              Retry {weakest.dimension.replace(/_/g, ' ')}
            </Link>
          ) : null}
          <div className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col gap-3 p-4 text-sm')}>
            {report.transcript.map((line, index) => {
              const hit = report.scores.some((row) => row.evidence && line.text.includes(row.evidence));
              return (
                <p key={`${line.speaker}-${index}`} className={hit ? 'bg-[color:var(--s2)] px-2 py-1' : ''}>
                  <span className="font-medium capitalize text-[color:var(--t2)]">{line.speaker}: </span>
                  {line.text}
                </p>
              );
            })}
          </div>
        </>
      ) : null}
      {sessions.length > 1 ? (
        <ul className="flex flex-wrap gap-2 text-sm">
          {sessions.map((session) => (
            <li key={session.session_id}>
              <Link className="underline-offset-2 hover:underline" href={`/open-house/${listingId}/results?session=${session.session_id}`}>
                {new Date(session.started_at).toLocaleString()}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
