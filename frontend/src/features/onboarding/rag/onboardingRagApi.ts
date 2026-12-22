/**
 * Client for the onboarding RAG autofill API (/api/onboarding/rag/*).
 *
 * Most calls are unauthenticated (pre-org onboarding); scoped by session_id.
 * GET /documents requires auth — session must belong to the signed-in user/org.
 */

import { api } from '@/lib/api/authFetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
const BASE = `${API_URL}/api/onboarding/rag`;

export type RagJobStatus =
  | 'pending'
  | 'extracting'
  | 'indexing'
  | 'extracting_fields'
  | 'completed'
  | 'failed';

export type RagMapStatus = 'pending' | 'partial' | 'completed' | 'failed';
/** conflict: source files disagree; value is empty and must never be auto-filled. */
export type RagAutofillPolicy = 'auto_apply' | 'suggest' | 'skip' | 'conflict';

export type RagAutofillSource = {
  filename: string;
  page?: number | null;
  source_type: string;
  document_date?: string | null;
};

export type RagAutofillField = {
  field_key: string;
  step_key: string;
  question_key: string;
  group: string;
  value: string | string[] | null;
  confidence: number;
  autofill: RagAutofillPolicy;
  sources: RagAutofillSource[];
  extracted_at?: string | null;
  source_document_date?: string | null;
  freshness_topic?: string | null;
  conflict_candidates?: Array<{
    value: string;
    sources: RagAutofillSource[];
    confidence?: number | null;
  }>;
  human_resolved?: boolean;
};

/** Only these policies may put a value into a form field without a human choosing it. */
export function ragFieldMayAutofill(field: Pick<RagAutofillField, 'autofill'>): boolean {
  return field.autofill === 'auto_apply' || field.autofill === 'suggest';
}

/** unreadable_environment: needs Docling, which is not active. read_failed: reader produced no text. */
export type RagUnreadableReason = 'unreadable_environment' | 'read_failed';

export type RagUnreadableFile = {
  filename: string;
  section_id?: string | null;
  status: RagUnreadableReason;
  reason: string;
};

export type RagIngestResult = {
  job_id: string;
  session_id: string;
  status: RagJobStatus;
  accepted_files: string[];
  unreadable_files?: RagUnreadableFile[];
};

export type RagJobStatusResult = {
  job_id: string;
  session_id: string;
  status: RagJobStatus;
  tier?: string | null;
  progress: number;
  error?: string | null;
  documents: Array<{
    filename: string;
    source_type: string;
    num_pages: number;
    char_count: number;
    extraction_backend?: string | null;
  }>;
  stats: Record<string, unknown>;
  unreadable_files?: RagUnreadableFile[];
};

export type RagSectionGapStatus = 'complete' | 'incomplete';

export type RagFreshness = 'fresh' | 'unknown_age' | 'likely_stale' | 'manually_flagged';

export type RagFieldHealth = {
  freshness: RagFreshness;
  confidence: number;
  topic: string;
  source_document_date?: string | null;
};

/** Non-blocking signals. Completeness (`dna_pct`) remains the only gate. */
export type RagCompanyHealth = {
  fields_evaluated: number;
  freshness_pct: number | null;
  confidence_avg: number | null;
  freshness_counts: Partial<Record<RagFreshness, number>>;
  fields: Record<string, RagFieldHealth>;
};

export type RagGapReportSection = {
  section_id: string;
  label: string;
  status: RagSectionGapStatus;
  missing_fields: string[];
};

export type RagGapReport = {
  session_id: string;
  job_id?: string | null;
  evaluated_at: string;
  overall: 'complete' | 'gaps_found';
  sections: RagGapReportSection[];
  dna_pct?: number | null;
  scoring_mode?: string | null;
  health?: RagCompanyHealth | null;
};

export type RagAutofillMap = {
  session_id: string;
  status: RagMapStatus;
  generated_at?: string | null;
  fields: Record<string, RagAutofillField>;
  gap_report?: RagGapReport | null;
};

export type IngestInput = {
  sessionId: string;
  files: File[];
  notes?: string;
  websiteText?: string;
  fileSections?: Record<string, string>;
  sectionNotes?: Record<string, string>;
  /** Structured per-topic answers; each becomes its own dated source on the server. */
  quickAnswers?: { prompt_id: string; answer: string }[];
};

export type RagSessionDocument = {
  id: string;
  filename: string;
  source_type: string;
  num_pages: number;
  char_count: number;
  section_id?: string | null;
  extraction_backend?: string | null;
};

type IngestErrorBody = {
  detail?: string | { message?: string; unreadable_files?: RagUnreadableFile[] };
};

export async function ingestOnboardingDocuments(
  input: IngestInput,
): Promise<{
  data: RagIngestResult | null;
  error: string | null;
  /** Set when the server rejected the batch because no file could be read here. */
  unreadableFiles?: RagUnreadableFile[];
}> {
  try {
    const form = new FormData();
    form.append('session_id', input.sessionId);
    if (input.notes?.trim()) form.append('notes', input.notes);
    if (input.websiteText?.trim()) form.append('website_text', input.websiteText);
    if (input.fileSections && Object.keys(input.fileSections).length) {
      form.append('file_sections', JSON.stringify(input.fileSections));
    }
    if (input.sectionNotes && Object.keys(input.sectionNotes).length) {
      form.append('section_notes', JSON.stringify(input.sectionNotes));
    }
    if (input.quickAnswers?.length) {
      form.append('quick_answers', JSON.stringify(input.quickAnswers));
    }
    for (const file of input.files) form.append('files', file);

    const postIngest = () =>
      fetch(`${BASE}/ingest`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(180_000),
      });
    let res = await postIngest();
    for (const delayMs of [800, 2000]) {
      if (res.ok || ![502, 503, 504].includes(res.status)) break;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      res = await postIngest();
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as IngestErrorBody;
      const detail = body.detail;
      if (detail && typeof detail === 'object') {
        return {
          data: null,
          error: detail.message || `Ingest failed (${res.status})`,
          unreadableFiles: detail.unreadable_files ?? [],
        };
      }
      return { data: null, error: detail || `Ingest failed (${res.status})` };
    }
    return { data: (await res.json()) as RagIngestResult, error: null };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : 'Ingest failed' };
  }
}

export async function getRagJobStatus(jobId: string): Promise<RagJobStatusResult | null> {
  try {
    const res = await fetch(`${BASE}/status/${encodeURIComponent(jobId)}`);
    if (!res.ok) return null;
    return (await res.json()) as RagJobStatusResult;
  } catch {
    return null;
  }
}

export async function getRagAutofillMap(sessionId: string): Promise<RagAutofillMap | null> {
  try {
    const res = await fetch(`${BASE}/autofill-map?session_id=${encodeURIComponent(sessionId)}`);
    if (!res.ok) return null;
    return (await res.json()) as RagAutofillMap;
  } catch {
    return null;
  }
}

export async function getRagSessionDocuments(
  sessionId: string,
): Promise<RagSessionDocument[]> {
  try {
    const { data, error } = await api.get<{
      session_id: string;
      documents: RagSessionDocument[];
    }>(`/api/onboarding/rag/documents?session_id=${encodeURIComponent(sessionId)}`);
    if (error || !data?.documents) return [];
    return data.documents;
  } catch {
    return [];
  }
}

export async function getRagGapReport(sessionId: string): Promise<RagGapReport | null> {
  try {
    const res = await fetch(`${BASE}/gap-report?session_id=${encodeURIComponent(sessionId)}`);
    if (!res.ok) return null;
    return (await res.json()) as RagGapReport;
  } catch {
    return null;
  }
}

/** Re-score gap report from persisted Company Information (after inline gap fill or review edits). */
export async function refreshRagGapReport(sessionId: string): Promise<RagGapReport | null> {
  const { data, error } = await api.post<RagGapReport>(
    `/api/onboarding/rag/refresh-gap-report?session_id=${encodeURIComponent(sessionId)}`,
    {},
    { timeoutMs: 120_000 },
  );
  if (error || !data) return null;
  return data;
}

export async function refreshRagField(
  sessionId: string,
  fieldKey: string,
): Promise<RagAutofillField | null> {
  try {
    const res = await fetch(`${BASE}/refresh-field`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sessionId, field_key: fieldKey }),
    });
    if (!res.ok) return null;
    return (await res.json()) as RagAutofillField;
  } catch {
    return null;
  }
}
