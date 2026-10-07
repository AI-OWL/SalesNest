'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, FileSearch, Loader2, X } from 'lucide-react';
import type { RagIngestState } from '@/features/onboarding/rag/useOnboardingRagIngest';
import { normalizeRagProgress } from '@/features/onboarding/normalizeRagProgress';

const STATUS_COPY: Record<string, string> = {
  pending: 'Preparing…',
  extracting: 'Reading docs…',
  indexing: 'Analyzing…',
  extracting_fields: 'Filling answers…',
  completed: 'Answers ready',
  failed: "Couldn't read docs",
};

const ACTIVE = new Set(['pending', 'extracting', 'indexing', 'extracting_fields']);

/**
 * Floating progress card for document-grounded autofill. Appears while the RAG pipeline
 * runs and briefly after it completes. Reads {@link RagIngestState} from
 * `useOnboardingRagIngest` — no network of its own.
 */
export function OnboardingRagProgress({ state }: { state: RagIngestState }) {
  const [dismissed, setDismissed] = useState(false);
  const [hideAfterDone, setHideAfterDone] = useState(false);

  const isActive = ACTIVE.has(state.status);
  const isDone = state.status === 'completed';
  const isFailed = state.status === 'failed';

  // Reset dismissal when a new run starts.
  useEffect(() => {
    if (isActive) {
      setDismissed(false);
      setHideAfterDone(false);
    }
  }, [isActive]);

  // Auto-hide a few seconds after completion.
  useEffect(() => {
    if (!isDone) return;
    const t = window.setTimeout(() => setHideAfterDone(true), 6000);
    return () => window.clearTimeout(t);
  }, [isDone]);

  if (state.status === 'idle' || dismissed) return null;
  if (isDone && hideAfterDone) return null;

  const label = STATUS_COPY[state.status] ?? 'Working…';
  const filled = state.filledCount;
  const unread = state.unreadableFiles.length;
  const baseLabel = filled > 0 && !isFailed ? `${label} · ${filled}` : label;
  const labelWithCount = unread > 0 ? `${baseLabel} · ${unread} not read` : baseLabel;
  const pct = Math.max(5, normalizeRagProgress(state.progress) || (isActive ? 10 : isDone ? 100 : 0));

  return (
    <div
      role="status"
      aria-live="polite"
      title={[
        filled > 0 ? `${filled} answer${filled === 1 ? '' : 's'} filled from your documents` : label,
        unread > 0 ? `${unread} file${unread === 1 ? '' : 's'} could not be read` : '',
      ]
        .filter(Boolean)
        .join(' · ')}
      className="fixed bottom-3 right-3 z-[60] flex w-[180px] max-w-[calc(100vw-1.5rem)] flex-col gap-1"
    >
      <div className="flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] py-1 pl-2 pr-1 shadow-md">
        <span className="shrink-0">
          {isDone ? (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden />
          ) : isFailed ? (
            <FileSearch className="h-3.5 w-3.5 text-red-400" aria-hidden />
          ) : (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[color:var(--onb-blue)]" aria-hidden />
          )}
        </span>
        <span className="min-w-0 flex-1 truncate text-sn-xs font-medium text-[color:var(--t1)]">
          {labelWithCount}
        </span>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="inline-flex size-4 shrink-0 items-center justify-center rounded-full text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
          aria-label="Dismiss"
        >
          <X className="size-3" />
        </button>
      </div>

      {!isFailed ? (
        <div className="mx-1 h-1 overflow-hidden rounded-full bg-[color:var(--s3)]">
          <div
            className="h-full rounded-full bg-[color:var(--onb-blue)] transition-all duration-500 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}
