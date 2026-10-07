import { api, authFetch, type AuthFetchResult } from '@/lib/api/authFetch';
import type { Brief, ListingField, PracticeSession, Scenario, ScoreReport } from '@/features/open-house/api';

const BASE = '/api/practice-desk';

export type InputType = 'url' | 'text' | 'file_ref';
export type FieldGroupHint = 'identity' | 'property' | 'area' | 'agent_notes';
export type SessionStatus = 'draft' | 'verifying' | 'ready' | 'stale' | 'historical' | 'archived';
export type StatusPill = 'Draft' | 'Active' | 'Stale' | 'Historical' | 'Unverified';

export type DeskSession = {
  id: string;
  title: string;
  title_source: 'auto' | 'user';
  domain_type: string;
  status: SessionStatus;
  status_pill: StatusPill;
  status_detail: string | null;
  folder_id: string | null;
  linked_domain_entity_id: string | null;
  owner_id: string;
  owner_name: string | null;
  is_owner: boolean;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type DeskFolder = { id: string; name: string; created_at: string };

export type Library = { sessions: DeskSession[]; shared: DeskSession[]; folders: DeskFolder[] };

export type IngestStep = { key: string; label: string; status: string; detail: string };
export type IngestState = { running: boolean; error: string | null; steps: IngestStep[] };
export type Nudge = { message: string; pct: number; action: 'mls_id' | 'url' | 'file' | 'text' };

export type ListingSummary = {
  id: string;
  address: string;
  mls_id: string | null;
  status: string;
  open_house_authorized: boolean;
  eligible: boolean;
  last_verified_at: string | null;
  verification_source: string | null;
};

export type DeskMessage = {
  id: string;
  role: 'user_input' | 'system_stage_result';
  stage: 'library' | 'facts' | 'verify' | 'practice' | 'history';
  content: Record<string, unknown>;
  created_at: string;
};

export type SessionDetail = {
  session: DeskSession;
  listing: ListingSummary | null;
  ingest: IngestState;
  nudge: Nudge | null;
  messages: DeskMessage[];
  permissions: { can_edit: boolean; can_assign: boolean; can_override: boolean };
  verify_message: string | null;
};

export type DeskField = ListingField & { source_detail: string | null };

export type Facts = {
  session_id: string;
  listing_id: string | null;
  groups: { field_group: string; label: string; fields: DeskField[] }[];
  supporting_notes: { field_key: string; value: string; source_detail: string | null }[];
  ingest: IngestState;
  nudge: Nudge | null;
};

export type DeskVerify = {
  listing: ListingSummary;
  eligible: boolean;
  reason: string;
  message: string | null;
  session_status: SessionStatus;
  status_pill: StatusPill;
};

export type DeskBrief = {
  brief: Brief;
  versions: { version: number; status: string; generated_at: string }[];
};

export type Archetype = { archetype: string; label: string; surface_concern: string; respects_decline: boolean };

export type DeskScenarios = {
  archetypes: Archetype[];
  scenarios: Scenario[];
  live_allowed: boolean;
  mode_message: string | null;
};

export type HistoryItem = {
  session_id: string;
  started_at: string;
  status: string;
  archetype: string | null;
  mode: string | null;
  mode_label: string | null;
  overall_score: number | null;
  scores: Record<string, number>;
  weakest_dimension: string | null;
  status_changed_during_session: boolean;
};

export type DeskScore = {
  report: ScoreReport;
  overall_score: number;
  status_changed_during_session: boolean;
  status_note: string | null;
};

export type Completion = {
  rep_id: string;
  rep_name: string;
  status: 'not_started' | 'in_progress' | 'completed';
  best_score: number | null;
  completed_at: string | null;
  rep_session_id: string | null;
  rep_session_archived: boolean;
};

export type Assignment = {
  id: string;
  session_id: string;
  session_title: string;
  group_id: string;
  group_name: string;
  assigned_by: string;
  assigned_by_name: string | null;
  due_at: string | null;
  overdue: boolean;
  created_at: string;
  listing: ListingSummary | null;
  practice_mode_note: string | null;
  completions: Completion[];
};

export type RepGroup = { id: string; name: string; member_ids: string[] };
export type RosterMember = { id: string; name: string; role: string };

async function unwrap<T>(
  pending: Promise<AuthFetchResult<unknown>> | AuthFetchResult<unknown>,
): Promise<T> {
  const result = await pending;
  if (result.error || result.data == null) {
    throw new Error(result.error || 'The practice desk did not answer.');
  }
  return result.data as T;
}

export type SessionInputBody = {
  raw_input: string;
  input_type: InputType;
  attached_file_id?: string;
  hinted_field_group?: FieldGroupHint;
};

export function createSession(body: SessionInputBody) {
  return unwrap<DeskSession>(api.post(`${BASE}/practice-sessions`, body));
}

export function addSessionInput(sessionId: string, body: SessionInputBody) {
  return unwrap<DeskSession>(api.post(`${BASE}/practice-sessions/${sessionId}/inputs`, body));
}

export function listSessions(params: { folderId?: string; search?: string; archived?: boolean } = {}) {
  const qs = new URLSearchParams();
  if (params.folderId) qs.set('folder_id', params.folderId);
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (params.archived) qs.set('archived', 'true');
  const q = qs.toString();
  return unwrap<Library>(api.get(`${BASE}/practice-sessions${q ? `?${q}` : ''}`));
}

export function getSession(sessionId: string) {
  return unwrap<SessionDetail>(api.get(`${BASE}/practice-sessions/${sessionId}`));
}

export function renameSession(sessionId: string, title: string) {
  return unwrap<DeskSession>(api.patch(`${BASE}/practice-sessions/${sessionId}`, { title }));
}

export function moveSession(sessionId: string, folderId: string | null) {
  return unwrap<DeskSession>(api.patch(`${BASE}/practice-sessions/${sessionId}`, { folder_id: folderId }));
}

export function archiveSession(sessionId: string) {
  return unwrap<DeskSession>(api.delete(`${BASE}/practice-sessions/${sessionId}`));
}

export function restoreSession(sessionId: string) {
  return unwrap<DeskSession>(api.post(`${BASE}/practice-sessions/${sessionId}/restore`));
}

export function shareWithTeammates(sessionId: string, targetIds: string[]) {
  return unwrap<{ mode: string; link: string | null; shared_with: string[] }>(
    api.post(`${BASE}/practice-sessions/${sessionId}/share`, { mode: 'teammate', target_ids: targetIds }),
  );
}

export function assignSession(sessionId: string, groupId: string, dueAt?: string | null) {
  return unwrap<Assignment>(
    api.post(`${BASE}/practice-sessions/${sessionId}/assign`, { group_id: groupId, due_at: dueAt || null }),
  );
}

export function forkSession(sessionId: string) {
  return unwrap<DeskSession>(api.post(`${BASE}/practice-sessions/${sessionId}/fork`));
}

export function getFacts(sessionId: string) {
  return unwrap<Facts>(api.get(`${BASE}/practice-sessions/${sessionId}/facts`));
}

export function verifySession(sessionId: string) {
  return unwrap<DeskVerify>(api.post(`${BASE}/practice-sessions/${sessionId}/verify`, {}));
}

export const OVERRIDE_STATUSES = [
  'active',
  'coming_soon',
  'pending',
  'contingent',
  'closed',
  'withdrawn',
  'expired',
] as const;

export async function adminOverrideListing(
  listingId: string,
  body: { status: string; open_house_authorized: boolean; reason: string },
) {
  const result = await api.post(`/api/open-house/listings/${listingId}/admin-override`, body);
  if (result.error) throw new Error(result.error);
}

export function acknowledgeStale(sessionId: string) {
  return unwrap<DeskSession>(api.post(`${BASE}/practice-sessions/${sessionId}/acknowledge-stale`, {}));
}

export function getDeskBrief(sessionId: string) {
  return unwrap<DeskBrief>(api.get(`${BASE}/practice-sessions/${sessionId}/brief`, { timeoutMs: 60_000 }));
}

export function regenerateDeskBrief(sessionId: string) {
  return unwrap<DeskBrief>(
    api.post(`${BASE}/practice-sessions/${sessionId}/brief/regenerate`, {}, { timeoutMs: 60_000 }),
  );
}

export function getScenarios(sessionId: string) {
  return unwrap<DeskScenarios>(api.get(`${BASE}/practice-sessions/${sessionId}/scenarios`));
}

export function startVoiceSession(
  sessionId: string,
  archetype: string,
  mode: 'live_open_house' | 'historical_practice',
) {
  return unwrap<PracticeSession>(
    api.post(`${BASE}/practice-sessions/${sessionId}/voice-session`, { archetype, mode }, { timeoutMs: 60_000 }),
  );
}

export function getHistory(sessionId: string) {
  return unwrap<{ items: HistoryItem[] }>(api.get(`${BASE}/practice-sessions/${sessionId}/history`));
}

export function scorePractice(sessionId: string, trainingId: string) {
  return unwrap<DeskScore>(
    api.post(`${BASE}/practice-sessions/${sessionId}/history/${trainingId}/score`, {}, { timeoutMs: 90_000 }),
  );
}

export function createFolder(name: string) {
  return unwrap<DeskFolder>(api.post(`${BASE}/folders`, { name }));
}

export function renameFolder(folderId: string, name: string) {
  return unwrap<DeskFolder>(api.patch(`${BASE}/folders/${folderId}`, { name }));
}

export async function deleteFolder(folderId: string) {
  const result = await api.delete(`${BASE}/folders/${folderId}`);
  if (result.error) throw new Error(result.error);
}

export async function uploadDeskFile(file: File) {
  const body = new FormData();
  body.append('file', file);
  const result = await authFetch<{ id: string; file_name: string; chars: number }>(`${BASE}/files`, {
    method: 'POST',
    body,
    timeoutMs: 60_000,
  });
  return unwrap(result);
}

export function listAssignments() {
  return unwrap<{ managed: Assignment[]; mine: Completion[] }>(api.get(`${BASE}/assignments`));
}

export function getAssignment(assignmentId: string) {
  return unwrap<Assignment>(api.get(`${BASE}/assignments/${assignmentId}`));
}

export function listGroups() {
  return unwrap<{ groups: RepGroup[]; roster: RosterMember[] }>(api.get(`${BASE}/rep-groups`));
}

export function createGroup(name: string, memberIds: string[]) {
  return unwrap<RepGroup>(api.post(`${BASE}/rep-groups`, { name, member_ids: memberIds }));
}

export function setGroupMembers(groupId: string, memberIds: string[]) {
  return unwrap<RepGroup>(api.put(`${BASE}/rep-groups/${groupId}/members`, { member_ids: memberIds }));
}
