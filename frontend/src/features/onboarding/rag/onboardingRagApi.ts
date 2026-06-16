/**
 * Client for the onboarding RAG autofill API (/api/onboarding/rag/*).
 *
 * Unauthenticated (pre-org onboarding); all calls are scoped by session_id.
 */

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
export type RagAutofillPolicy = 'auto_apply' | 'suggest' | 'skip';

export type RagAutofillSource = {
  filename: string;
  page?: number | null;
  source_type: string;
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
};

export type RagIngestResult = {
  job_id: string;
  session_id: string;
  status: RagJobStatus;
  accepted_files: string[];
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
};

export type RagAutofillMap = {
  session_id: string;
  status: RagMapStatus;
  generated_at?: string | null;
  fields: Record<string, RagAutofillField>;
};

export type IngestInput = {
  sessionId: string;
  files: File[];
  notes?: string;
  websiteText?: string;
};

export async function ingestOnboardingDocuments(
  input: IngestInput,
): Promise<{ data: RagIngestResult | null; error: string | null }> {
  try {
    const form = new FormData();
    form.append('session_id', input.sessionId);
    if (input.notes?.trim()) form.append('notes', input.notes);
    if (input.websiteText?.trim()) form.append('website_text', input.websiteText);
    for (const file of input.files) form.append('files', file);

    const res = await fetch(`${BASE}/ingest`, { method: 'POST', body: form });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as Record<string, string>;
      return { data: null, error: body.detail || `Ingest failed (${res.status})` };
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
