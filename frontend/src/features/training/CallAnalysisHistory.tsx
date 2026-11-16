'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronRight, Pencil } from 'lucide-react';
import { authFetch } from '@/lib/api/authFetch';
import { isPracticeHistoryRow } from '@/features/training/fetchTrainingSessionsList';
import { recentSessionListTitle } from '@/features/training/recentSessionListTitle';
import { Button } from '@/components/ui/button';
import { HATCH_ERROR_ALERT_BANNER_CLASS } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';

export type CallAnalysisRow = {
  id: string;
  title: string;
  customer: string;
  dateLabel: string;
  dateMs: number;
  score: number | null;
};

function isUploadedCall(row: Record<string, unknown>): boolean {
  const meta = row.metadata;
  return Boolean(meta && typeof meta === 'object' && (meta as Record<string, unknown>).mode === 'uploaded_call');
}

function toRow(row: Record<string, unknown>): CallAnalysisRow | null {
  const id = String(row.id ?? '');
  if (!id || !isUploadedCall(row)) return null;
  const meta = (row.metadata ?? {}) as Record<string, unknown>;
  const dateRaw = String(row.completed_at ?? row.started_at ?? row.created_at ?? '');
  const dt = dateRaw ? new Date(dateRaw) : null;
  const scoreRaw = row.overall_score ?? row.score;
  const score =
    typeof scoreRaw === 'number'
      ? Math.round(scoreRaw)
      : typeof scoreRaw === 'string' && Number.isFinite(Number(scoreRaw))
        ? Math.round(Number(scoreRaw))
        : null;
  const customer = typeof meta.prospect_name === 'string' ? meta.prospect_name.trim() : '';
  return {
    id,
    title: recentSessionListTitle({
      metadata: meta,
      persona_name: typeof row.persona_name === 'string' ? row.persona_name : null,
      lead_id: typeof row.lead_id === 'string' ? row.lead_id : null,
    }),
    customer,
    dateMs: dt && !Number.isNaN(dt.getTime()) ? dt.getTime() : 0,
    dateLabel:
      dt && !Number.isNaN(dt.getTime())
        ? dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        : '—',
    score,
  };
}

export function CallAnalysisHistory({
  returnTo,
  onStartNew,
  userId,
}: {
  returnTo: string;
  onStartNew?: () => void;
  /** When set (admin coaching a teammate), load that user’s uploaded calls. */
  userId?: string | null;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<CallAnalysisRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams({ limit: '100' });
    if (userId) qs.set('user_id', userId);
    const res = await authFetch<unknown>(`/api/training/sessions?${qs.toString()}`);
    if (res.error || res.data == null) {
      setError(res.error || 'Could not load call history.');
      setRows([]);
      setLoading(false);
      return;
    }
    const list = Array.isArray(res.data)
      ? (res.data as Record<string, unknown>[])
      : Array.isArray((res.data as Record<string, unknown>).sessions)
        ? ((res.data as Record<string, unknown>).sessions as Record<string, unknown>[])
        : [];
    setRows(
      list
        .filter(isPracticeHistoryRow)
        .map(toRow)
        .filter((row): row is CallAnalysisRow => Boolean(row))
        .sort((a, b) => b.dateMs - a.dateMs),
    );
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const openReview = (id: string) => {
    router.push(`/training/${id}/results?return_to=${encodeURIComponent(returnTo)}`);
  };

  const saveName = async (row: CallAnalysisRow) => {
    const title = draft.trim();
    if (!title || title === row.title) {
      setEditingId(null);
      return;
    }
    setSavingId(row.id);
    const res = await authFetch<{ title: string }>(`/api/training/sessions/${row.id}/call-label`, {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    });
    setSavingId(null);
    if (res.error) {
      setError(res.error);
      return;
    }
    setRows((current) => current.map((item) => (item.id === row.id ? { ...item, title } : item)));
    setEditingId(null);
  };

  if (loading) {
    return (
      <div className="space-y-2 rounded-2xl bg-[color:var(--s2)]/70 p-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-16 animate-pulse rounded-xl bg-[color:var(--s3)]" />
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl bg-[color:var(--s2)]/70 px-6 py-12 text-center">
        <p className="sn-empty-title text-[color:var(--t1)]">No call reviews yet</p>
        <p className="mx-auto mt-1 max-w-sm text-sn-sm leading-relaxed text-[color:var(--t2)]">
          Upload a transcript and the finished review will show up here, with scores, coaching, and the transcript.
        </p>
        {onStartNew ? (
          <Button type="button" className="mt-4" onClick={onStartNew}>
            Analyze a call
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]">
      <div className="border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
        <h2 className="text-sn-base font-bold tracking-[-0.02em] text-[color:var(--t1)]">Call reviews</h2>
        <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
          Open a review for the full analysis. Rename a call if the title needs a change.
        </p>
      </div>
      {error ? (
        <p className={cn(HATCH_ERROR_ALERT_BANNER_CLASS, 'm-4')} role="alert">
          {error}
        </p>
      ) : null}
      <ul>
        {rows.map((row) => {
          const editing = editingId === row.id;
          const meta = [row.customer, row.dateLabel].filter(Boolean).join(' · ');
          return (
            <li key={row.id} className="border-b border-[color:var(--line2)] last:border-b-0">
              <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
                <div className="min-w-0 flex-1">
                  {editing ? (
                    <input
                      value={draft}
                      autoFocus
                      aria-label="Call name"
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') void saveName(row);
                        if (event.key === 'Escape') setEditingId(null);
                      }}
                      className="h-9 w-full rounded-lg bg-[color:var(--bg)] px-3 text-sn-base font-semibold text-[color:var(--t1)] outline-none ring-1 ring-[color:var(--blue)]"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => openReview(row.id)}
                      className="block w-full truncate text-left text-sn-base font-semibold text-[color:var(--t1)] hover:text-[color:var(--blue)]"
                    >
                      {row.title}
                    </button>
                  )}
                  <p className="mt-0.5 truncate text-sn-xs text-[color:var(--t3)]">{meta}</p>
                </div>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-2.5 py-1 text-sn-xs font-semibold tabular-nums',
                    row.score == null
                      ? 'bg-[color:var(--s3)] text-[color:var(--t2)]'
                      : row.score >= 80
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)]',
                  )}
                >
                  {row.score == null ? 'Pending' : row.score}
                </span>
                {editing ? (
                  <button
                    type="button"
                    aria-label="Save call name"
                    disabled={savingId === row.id}
                    onClick={() => void saveName(row)}
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--blue)] hover:bg-[color:var(--s3)]"
                  >
                    <Check className="size-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label={`Rename ${row.title}`}
                    onClick={() => {
                      setEditingId(row.id);
                      setDraft(row.title);
                    }}
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--t3)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                  >
                    <Pencil className="size-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Open ${row.title}`}
                  onClick={() => openReview(row.id)}
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--t3)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
