'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { seedRagSuggestion } from '@/features/onboarding/onboardingSuggestionCache';
import {
  getRagAutofillMap,
  getRagGapReport,
  getRagJobStatus,
  ingestOnboardingDocuments,
  ragFieldMayAutofill,
  type RagAutofillField,
  type RagAutofillMap,
  type RagGapReport,
  type RagJobStatus,
  type RagUnreadableFile,
} from '@/features/onboarding/rag/onboardingRagApi';
import { getOnboardingRagSessionId } from '@/features/onboarding/rag/onboardingRagSession';
import { mergeUnreadableFiles } from '@/features/onboarding/rag/unreadableFiles';
import { normalizeRagProgress } from '@/features/onboarding/normalizeRagProgress';

export type RagIngestState = {
  status: 'idle' | RagJobStatus;
  progress: number;
  filledCount: number;
  error: string | null;
  sessionId: string | null;
  jobId: string | null;
  /** Latest extracted fields from the AutofillMap (updates as the pipeline progresses). */
  fields: RagAutofillField[];
  gapReport: RagGapReport | null;
  /** Uploaded files that contributed no content. Never counted as processed. */
  unreadableFiles: RagUnreadableFile[];
};

const TERMINAL: RagJobStatus[] = ['completed', 'failed'];

function valueToSuggestion(field: RagAutofillField): string {
  if (Array.isArray(field.value)) return field.value.filter(Boolean).join('\n');
  return (field.value ?? '').toString();
}

/**
 * Seed the onboarding suggestion cache from a RAG AutofillMap. Only auto_apply/suggest
 * fields are seeded; the existing silent auto-apply effect fills empty fields with them.
 * Returns the set of field_keys seeded so callers can avoid reseeding.
 */
function seedFromMap(map: RagAutofillMap, alreadySeeded: Set<string>): number {
  let added = 0;
  for (const field of Object.values(map.fields)) {
    if (!ragFieldMayAutofill(field)) continue;
    if (alreadySeeded.has(field.field_key)) continue;
    const suggestion = valueToSuggestion(field);
    if (!suggestion.trim()) continue;
    seedRagSuggestion(field.step_key, field.question_key, [suggestion]);
    alreadySeeded.add(field.field_key);
    added += 1;
  }
  return added;
}

/**
 * Ingest uploaded onboarding documents through the RAG pipeline and progressively seed
 * the suggestion cache as the AutofillMap fills in. Latency-first: the wizard reads the
 * cache; this hook never blocks navigation.
 */
export function useOnboardingRagIngest() {
  const [state, setState] = useState<RagIngestState>({
    status: 'idle',
    progress: 0,
    filledCount: 0,
    error: null,
    sessionId: null,
    jobId: null,
    fields: [],
    gapReport: null,
    unreadableFiles: [],
  });

  const pollRef = useRef<number | null>(null);
  const pollInFlightRef = useRef(false);
  const seededRef = useRef<Set<string>>(new Set());
  const activeRef = useRef(true);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, []);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const pollOnce = useCallback(
    async (jobId: string, sessionId: string) => {
      if (pollInFlightRef.current) return;
      pollInFlightRef.current = true;
      try {
        const [status, map] = await Promise.all([
          getRagJobStatus(jobId),
          getRagAutofillMap(sessionId),
        ]);
        if (!activeRef.current) return;

        const terminal = Boolean(status && TERMINAL.includes(status.status));
        let gapReport = map?.gap_report ?? null;
        if (terminal && !gapReport) {
          gapReport = await getRagGapReport(sessionId);
        }

        if (map && map.fields) {
          seedFromMap(map, seededRef.current);
          const fields = Object.values(map.fields);
          setState((s) => ({
            ...s,
            filledCount: seededRef.current.size,
            fields,
            gapReport: gapReport ?? s.gapReport,
          }));
        } else if (gapReport) {
          setState((s) => ({ ...s, gapReport }));
        }

        if (status) {
          setState((s) => ({
            ...s,
            status: status.status,
            progress: normalizeRagProgress(status.progress),
            error: status.error ?? null,
            unreadableFiles: mergeUnreadableFiles(s.unreadableFiles, status.unreadable_files),
          }));
          if (terminal) stopPolling();
        }
      } finally {
        pollInFlightRef.current = false;
      }
    },
    [stopPolling],
  );

  const startIngest = useCallback(
    async (
      files: File[],
      opts?: {
        notes?: string;
        websiteText?: string;
        sessionId?: string;
        fileSections?: Record<string, string>;
        sectionNotes?: Record<string, string>;
        quickAnswers?: { prompt_id: string; answer: string }[];
        /** When true, caller waits on the job (e.g. waitForRagAutofill) — avoid a second poll loop. */
        skipPoll?: boolean;
      },
    ) => {
      if (!files.length && !opts?.notes && !opts?.websiteText && !opts?.quickAnswers?.length) return null;

      const sessionId = opts?.sessionId || getOnboardingRagSessionId();
      seededRef.current = new Set();
      stopPolling();
      setState({
        status: 'pending', progress: 0, filledCount: 0, error: null,
        sessionId, jobId: null, fields: [], gapReport: null, unreadableFiles: [],
      });

      const { data, error, unreadableFiles } = await ingestOnboardingDocuments({
        sessionId,
        files,
        notes: opts?.notes,
        websiteText: opts?.websiteText,
        fileSections: opts?.fileSections,
        sectionNotes: opts?.sectionNotes,
        quickAnswers: opts?.quickAnswers,
      });

      if (error || !data) {
        if (activeRef.current) {
          setState((s) => ({
            ...s,
            status: 'failed',
            error: error ?? 'Ingest failed',
            unreadableFiles: mergeUnreadableFiles(s.unreadableFiles, unreadableFiles),
          }));
        }
        return null;
      }

      const jobId = data.job_id;
      setState((s) => ({
        ...s,
        jobId,
        unreadableFiles: mergeUnreadableFiles(s.unreadableFiles, data.unreadable_files),
      }));
      if (!opts?.skipPoll) {
        void pollOnce(jobId, sessionId);
        pollRef.current = window.setInterval(() => {
          void pollOnce(jobId, sessionId);
        }, 2500);
      }

      return { jobId, sessionId };
    },
    [pollOnce, stopPolling],
  );

  /** Stop polling and sync UI when the orchestrator finishes waiting on RAG. */
  const settleIngest = useCallback(
    (patch: Partial<RagIngestState> & { status?: RagIngestState['status'] }) => {
      stopPolling();
      setState((s) => ({
        ...s,
        ...patch,
        status: patch.status ?? 'completed',
        progress: patch.progress ?? 100,
        unreadableFiles: mergeUnreadableFiles(s.unreadableFiles, patch.unreadableFiles),
      }));
    },
    [stopPolling],
  );

  return { state, startIngest, settleIngest } as const;
}
