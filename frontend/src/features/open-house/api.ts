import { api, authFetch, type AuthFetchResult } from '@/lib/api/authFetch';
import type { DeskState, practiceBrief, SourcePull } from '@/features/open-house/desk/model';

export const NOT_VERIFIED = 'Not verified';

export type ListingField = {
  field_group: string;
  field_key: string;
  label: string;
  value: string;
  source: string;
  verified_at: string | null;
  visibility: string;
};

export type Listing = {
  id: string;
  address: string;
  mls_id: string | null;
  feed_source: string | null;
  status: string;
  open_house_authorized: boolean;
  last_verified_at: string | null;
  verification_source: string | null;
  verification_current: boolean;
  eligible_on_last_check: boolean;
  action_required: string | null;
  upcoming_open_house_at: string | null;
  fields: ListingField[];
};

export type Verification = {
  eligible: boolean;
  reason: string;
  action_required: string | null;
  status: string;
  open_house_authorized: boolean;
  verified_at: string;
  listing: Listing;
};

export type Brief = {
  id: string;
  listing_id: string;
  version: number;
  status: 'fresh' | 'stale';
  generated_at: string;
  property_overview: string;
  area_overview: string;
  buyer_needs: string;
  questions_to_verify: string[];
  fields: ListingField[];
  listing: Listing;
};

export type Scenario = {
  id: string;
  archetype: string;
  paired_archetype: string | null;
  focus_dimension: string | null;
  visitor_goal: string;
  surface_concern: string;
  factual_answer_boundaries: string[];
  acceptable_next_steps: string[];
};

export type PracticeSession = {
  session_id: string;
  mode: string;
  mode_label: string | null;
  archetype: string;
  brief_version_used: number | null;
  training_path: string;
};

export type DimensionScore = {
  dimension: string;
  score: number;
  evidence: string;
  improvement: string;
};

export type ScoreReport = {
  session_id: string;
  mode: string | null;
  mode_label: string | null;
  archetype: string;
  scores: DimensionScore[];
  weakest_dimension: string;
  retry_scenario_id: string;
  transcript: { speaker: string; text: string }[];
};

export type SessionSummary = {
  session_id: string;
  mode: string | null;
  mode_label: string | null;
  archetype: string;
  weakest_dimension: string | null;
  started_at: string;
  status: string;
};

export type VisitorNote = {
  id: string;
  visitor_priorities: string | null;
  liked_features: string | null;
  concerns: string | null;
  property_fit_assessment: string | null;
  questions_to_research: string | null;
  representation_status: string;
  preferred_contact_method: string;
  consented_to_next_step: boolean;
  consent_detail: string | null;
  created_at: string;
};

export const ARCHETYPES = [
  'price_vs_size',
  'payment_shock',
  'condition_worry',
  'aging_systems',
  'utility_cost',
  'one_bath_no_garage',
  'neighborhood_schools',
  'addition_potential',
  'rental_potential',
  'has_other_agent',
  'info_only_no_contact',
  'poor_fit_discovered',
  'status_changed_mid_event',
] as const;

export function archetypeLabel(value: string): string {
  return value.replace(/_/g, ' ');
}

export function displayFactValue(value: string | null | undefined, source?: string | null): string {
  if (source === 'not_verified') return NOT_VERIFIED;
  if (value == null || value.trim() === '') return NOT_VERIFIED;
  return value;
}

export function statusLabel(status: string): string {
  return status.replace(/_/g, ' ');
}

async function unwrap<T>(
  pending: Promise<AuthFetchResult<unknown>> | AuthFetchResult<unknown>,
): Promise<T> {
  const result = await pending;
  if (result.error || result.data == null) {
    throw new Error(result.error || 'Open house practice did not answer.');
  }
  return result.data as T;
}

export function listListings() {
  return unwrap<{ listings: Listing[] }>(api.get('/api/open-house/listings'));
}

export type ResearchBrief = {
  title: string;
  domain: string;
  overview: string;
  coaching: string;
  customer_use: string;
  context: string;
  status_detail: string;
  facts: { key: string; label: string; value: string; origin: string; detail: string }[];
  questions: string[];
  objections?: { question: string; answer: string; why?: string; source: string; archetype: string }[];
  practice: { archetype: string; label: string; surface: string; next_step: string }[];
  pulls: SourcePull[];
  pros?: { point: string; source: string; site: string; how_to_handle?: string }[];
  cons?: { point: string; source: string; site: string; how_to_handle?: string }[];
  insights?: { category: string; title: string; detail: string; source: string; site: string }[];
  audiences?: { segment: string; why: string; pitch: string }[];
  outreach?: {
    best_channel: string;
    best_time: string;
    opener: string;
    voicemail: string;
    text_message: string;
    email_subject: string;
    email_body: string;
    next_step: string;
    discovery_questions: string[];
    call_flow: string[];
  };
  sources?: { url: string; host: string }[];
  ai_status?: string;
  ai_detail?: string;
};

export type DeskPracticeBrief = ReturnType<typeof practiceBrief>;

export type DeskPracticeStart = { session_id: string; persona_name: string; training_path: string };

export type DeskPracticeResultOut = {
  session_id: string;
  status: string;
  overall_score: number | null;
  grade: string;
  headline: string;
  summary: string;
  strengths: string[];
  improvements: string[];
  next_steps: string[];
  duration_seconds: number | null;
  completed_at: string | null;
  results_path: string;
};

export type DeskScenarioSaved = {
  scenario_id: string;
  title: string;
  assigned_count: number;
  assignee_names: string[];
  hub_path: string;
};

/** Starts a Training Hub voice call built from the brief; scoring and History are the hub's own. */
export function startDeskPractice(brief: DeskPracticeBrief, callDirection: 'outbound' | 'inbound' = 'outbound') {
  return unwrap<DeskPracticeStart>(
    api.post('/api/open-house/desk/practice', { brief, call_direction: callDirection }, { timeoutMs: 60_000 }),
  );
}

export function getDeskPracticeResult(sessionId: string) {
  return unwrap<DeskPracticeResultOut>(api.get(`/api/open-house/desk/practice/${encodeURIComponent(sessionId)}`));
}

/** Reps save to their own hub. Owners and admins can pass teammates to assign in the same call. */
export function saveDeskScenario(brief: DeskPracticeBrief, assigneeIds: string[] = []) {
  return unwrap<DeskScenarioSaved>(
    api.post('/api/open-house/desk/scenarios', { brief, assignee_ids: assigneeIds }, { timeoutMs: 30_000 }),
  );
}

export function researchDesk(body: {
  prompt: string;
  link: string;
  domain: string;
  file_text?: string;
  file_name?: string;
  chat_id?: string;
  library_id?: string;
}) {
  return unwrap<ResearchBrief>(api.post('/api/open-house/desk/research', body, { timeoutMs: 120_000 }));
}

/** The signed-in account's saved desk; `state` is null until it saves one. */
export function getDeskState() {
  return unwrap<{ state: DeskState | null; updated_at: string | null }>(api.get('/api/open-house/desk/state'));
}

export function putDeskState(state: DeskState) {
  return unwrap<{ updated_at: string }>(api.put('/api/open-house/desk/state', { state }, { timeoutMs: 30_000 }));
}

export type DeskFileScope = 'chat' | 'library';

export type UploadedDeskFile = {
  id: string;
  file_name: string;
  chars: number;
  chunks: number;
  status: 'ready' | 'keyword_only';
};

/** Reads, chunks, and embeds the file on the server so later turns can retrieve from it. */
export async function uploadDeskFile(file: File, scope: DeskFileScope, scopeId: string) {
  const body = new FormData();
  body.append('file', file);
  body.append('scope_kind', scope);
  body.append('scope_id', scopeId);
  const result = await authFetch<UploadedDeskFile>('/api/open-house/desk/files', {
    method: 'POST',
    body,
    timeoutMs: 180_000,
  });
  if (result.error || !result.data) throw new Error(result.error || 'Could not read that file.');
  return result.data;
}

export async function deleteDeskFile(fileId: string, scope: DeskFileScope, scopeId: string) {
  const qs = new URLSearchParams({ scope_kind: scope, scope_id: scopeId });
  const result = await api.delete(`/api/open-house/desk/files/${fileId}?${qs.toString()}`);
  if (result.error) throw new Error(result.error);
}

export async function purgeDeskScope(scope: DeskFileScope, scopeId: string) {
  const result = await api.delete(`/api/open-house/desk/scopes/${scope}/${encodeURIComponent(scopeId)}`);
  if (result.error) throw new Error(result.error);
}

export async function extractDeskFile(file: File) {
  const body = new FormData();
  body.append('file', file);
  const result = await authFetch<{ file_name: string; text: string }>('/api/open-house/desk/extract', {
    method: 'POST',
    body,
    timeoutMs: 60_000,
  });
  if (result.error || !result.data) throw new Error(result.error || 'Could not read that file.');
  return result.data;
}

export function createListing(body: {
  address: string;
  mls_id?: string;
  feed_source?: string;
  upcoming_open_house_at?: string;
}) {
  return unwrap<Verification>(api.post('/api/open-house/listings', body));
}

export function getListing(listingId: string) {
  return unwrap<Listing>(api.get(`/api/open-house/listings/${listingId}`));
}

export function verifyListing(listingId: string) {
  return unwrap<Verification>(api.get(`/api/open-house/listings/${listingId}/verify`));
}

export function getBrief(listingId: string) {
  return unwrap<Brief>(api.get(`/api/open-house/listings/${listingId}/brief?event_ready=true`));
}

export function regenerateBrief(listingId: string) {
  return unwrap<Brief>(api.post(`/api/open-house/listings/${listingId}/brief/regenerate`));
}

export function addFact(
  listingId: string,
  body: { field_group: string; field_key: string; field_value: string; source: 'agent_note' | 'agent_upload'; visibility: string },
) {
  return unwrap<Listing>(api.post(`/api/open-house/listings/${listingId}/facts`, body));
}

export function startPractice(listingId: string, archetype: string, mode: 'live_open_house' | 'historical_practice') {
  return unwrap<PracticeSession>(
    api.post('/api/open-house/practice-sessions', { listing_id: listingId, archetype, mode }),
  );
}

export function listSessions(listingId: string) {
  return unwrap<{ sessions: SessionSummary[] }>(api.get(`/api/open-house/listings/${listingId}/sessions`));
}

export function scoreSession(sessionId: string) {
  return unwrap<ScoreReport>(api.post(`/api/open-house/practice-sessions/${sessionId}/score`));
}

export function listVisitorNotes(listingId: string) {
  return unwrap<{ notes: VisitorNote[] }>(api.get(`/api/open-house/listings/${listingId}/visitor-notes`));
}

export function addVisitorNote(listingId: string, body: Record<string, unknown>) {
  return unwrap<VisitorNote>(api.post(`/api/open-house/listings/${listingId}/visitor-notes`, body));
}

export function requestNextStep(listingId: string, noteId: string, action: string) {
  return unwrap<{ id: string }>(
    api.post(`/api/open-house/listings/${listingId}/visitor-notes/${noteId}/next-step`, { action }),
  );
}
