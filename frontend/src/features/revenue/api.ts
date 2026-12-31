'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { adminKey, needsMigration, qs, useAdminMutation, useIsLive } from '@/features/admin-portal/api';
import type { Option } from '@/features/admin-portal/types';
import { unwrap } from '@/features/call-review/api';
import { api, getAuthToken, isTokenExpired } from '@/lib/api/authFetch';
import { traceparent } from '@/lib/api/trace';
import { readActiveUnitId } from '@/lib/auth/roles';
import { useAuthStore } from '@/store/authStore';

export { qs, useAdminMutation as useAct };

type N<T> = T | null;
export type Skills = Record<string, N<number>>;

export type Ctx = {
  org_id: string; user_id: string; is_admin: boolean; sees_all: boolean; members: Option[]; skills: Option[]; languages: Option[];
  multi_party_enabled: boolean; screen_aware_enabled: boolean; concern_score: number; pass_score: number; ai_enabled: boolean; email_enabled: boolean;
};
export type Call = {
  id: string; source: 'real_call' | 'practice' | 'micro_drill'; rep_id: string; rep_name: string; title: N<string>; call_type: N<string>;
  occurred_at: string; duration_seconds: N<number>; captured: boolean; provider: N<string>; outcome: N<string>; score: N<number>; skills: Skills;
  passed: N<boolean>; evaluation_status: N<string>; evaluation_error: N<string>; scorecard_name: N<string>; deal_id?: N<string>; deal_title?: N<string>;
};
export type Grade = {
  score: N<number>; passed: N<boolean>; skills: Skills; summary: N<string>;
  criteria: { name: string; weight: number; skill_key: N<string>; score: N<number>; evidence: string; rationale: string; at_ms?: N<number> }[];
  evidence: Record<string, { quote: string; rationale: string; drill_focus: string; at_ms?: N<number> }>;
};
type Objection = { objection: string; overcome: N<boolean> };
export type CallDetail = Call & Grade & {
  evaluated_at: N<string>; objections: Objection[]; drills: { id: string; skill_id: string; status: string; duration_minutes: N<number>; scenario_id?: N<string> }[]; transcript: string;
  talk_ratio?: N<number>; competitors?: string[];
};
export type Kpis = {
  window_days: number; real_calls: number; practice_sessions: number; evaluated: number; avg_score: N<number>; pass_rate: N<number>;
  skills: Skills; weakest_skill: N<string>; concern_score: number; heatmap_by: 'rep' | 'week'; heatmap: { label: string; calls: number; skills: Skills }[];
  open_deals: number; pipeline: { currency: string; value: number }[]; pending_reviews: number; open_drills: number; completed_drills: number; recent: Call[];
};

export type Persona = { persona_name: string; job_title: string; company: string; tone: string; situation: string; goal: string; opening_line: string; objections: string[]; stakeholders: string[]; screen_context: string };
export type Bot = {
  id: string; name: string; description: N<string>; call_type: N<string>; difficulty: string; privacy_mode: string; language: string; persona_config: Persona;
  scenario_id: N<string>; created_by_name: N<string>; is_mine: boolean; sessions: number; avg_score: N<number>; participants: string[]; screen_aware: boolean; grounding_refs: string[]; from_deal: boolean;
};
export type Drill = {
  id: string; title: string; skill_id: N<string>; scenario_id: N<string>; source_type: string; status: string; note: N<string>; due_at: N<string>; completed_at: N<string>;
  evidence: N<{ skill?: string; score?: number; threshold?: number; quote?: string; rationale?: string; source_id?: string; source_type?: string }>; duration_minutes: N<number>;
};
export type Practice = { bots: Bot[]; drills: Drill[]; documents: { id: string; title: string }[] };

export type Deal = {
  id: string; title: string; company_name: N<string>; value: N<number>; currency: string; stage: N<string>; close_date: N<string>; probability: N<number>;
  forecast_category: N<string>; next_step: N<string>; status: string; owner_id: N<string>; owner_name: N<string>; provider: N<string>; crm_synced: boolean;
  custom_fields: Record<string, unknown>; forecast_verdict: N<string>; coach_at: N<string>;
};
export type DealRow = Deal & { stakeholders: number; touchpoints: number; last_touch_at: N<string>; pending_reviews: number };
export type Person = { id: string; name: string; title: N<string>; email: N<string>; role: string; sentiment: N<number> };
export type Touch = { id: string; kind: string; source: string; direction: N<string>; call_id: N<string>; subject: N<string>; body: N<string>; sentiment: N<number>; quotes: N<string[]>; occurred_at: string; score?: N<number>; outcome?: N<string>; objections?: Objection[] };
export type Proof = { quote: string; label?: N<string>; call_id?: N<string>; at?: string; point?: string };
export type Message = { id: string; role: 'user' | 'assistant'; content: string; sources: string[]; created_at: string };
export type Coach = {
  deal: Deal; stakeholders: Person[]; touchpoints: Touch[]; sentiment: { at: string; sentiment: number; label: N<string> }[];
  meetings: { id: string; title: string; start_time: string; end_time: string; meeting_url: N<string>; platform: N<string> }[];
  coach: N<{ summary: string; risks: Proof[]; strengths: Proof[]; next_steps: string[]; forecast: { verdict: string; reasoning: string; evidence: Proof[] } }>;
  coach_stale: boolean; coach_error: N<string>; forecast_flags: string[]; reviews: Review[]; messages: Message[]; ai_enabled: boolean;
};

export type Payload = { to?: string[]; subject?: string; body?: string; fields?: { field: string; value: string }[]; forecast_category?: string; probability?: N<number> };
export type Review = {
  id: string; deal_id: string; deal_title: string; kind: 'email' | 'crm_field' | 'forecast'; title: string; proposed_payload: Payload; status: 'pending' | 'approved' | 'rejected';
  source: string; delivery_status: N<string>; delivery_error: N<string>; decided_at: N<string>; created_at: string; evidence: Proof[]; delivering: boolean; editable: boolean; writes_to_crm: boolean;
};

export type Collateral = { id: string; title: string; description: string; url: string };
export type Whisper = { session_id: string; token: string; expires_at: string; min_gap_seconds: number; collateral: Collateral[] };
export type WhisperLine = { speaker: 'rep' | 'buyer'; text: string };
export type WhisperPrompt = { kind: string; prompt: string; collateral: N<Collateral>; at: string };

export type Turn = { role: 'buyer' | 'candidate'; text: string };
export type Assessment = {
  id: string; title: string; candidate_name: string; candidate_email: N<string>; max_turns: number; status: string; result: N<Grade>;
  expires_at: string; completed_at: N<string>; created_at: string; bot: N<string>; scorecard: N<string>; transcript: Turn[]; expired: boolean; url?: string;
};

export type Brief = { summary: string; deal_history: string[]; prior_misses: string[]; open_objections: string[]; hard_questions: string[]; rehearsal_scenario: string; rehearsal_path?: string };
export type Meeting = {
  id: string; rep_id: string; rep_name: string; title: string; meeting_url: N<string>; platform: N<string>; start_time: string; end_time: string;
  attendees: { email?: string; name?: string }[]; deal_id: N<string>; deal_title: N<string>; brief: N<Brief>; brief_sent_at: N<string>; recording_status: N<string>;
};

export type ConnField = { key: string; label: string; secret: boolean; required: boolean; hint: string };
export type DocPick = { id: string; title: string; sharing: string };
export type Config = {
  approval_mode?: string; field_mapping?: Record<string, string>; calendars?: string[]; briefs_enabled?: boolean; brief_delivery?: string; brief_channel_id?: N<string>;
  digest_channel_id?: N<string>; scorecard_id?: N<string>; auto_drills?: boolean; min_duration_seconds?: number; documents?: DocPick[];
};
export type Integration = {
  provider: string; name: string; category: string; description: string; auth_scope: string; can_manage: boolean; oauth_ready: boolean; key_ready: boolean;
  connect_fields: ConnField[]; key_fields: ConnField[]; key_help: string; options_label: string; syncs: boolean; status: string; last_synced_at: N<string>; error_message: N<string>;
  id?: string; account?: N<string>; last_count?: N<number>; config?: Config; webhook_mode?: N<string>; webhook_help?: string; webhook_url?: N<string>; webhook_active?: boolean;
};
export type Catalog = { integrations: Integration[]; crm_fields: Option[]; scorecards: Option[] };
export type Connected = { auth_url?: string; integration?: Integration; webhook_secret?: N<string>; return_to?: string };
export type HookEvent = { id: string; event_type: string; status: string; error_message: N<string>; received_at: string };
export type HookHealth = { total: number; processed: number; failed: number; pending: number };
export type SyncedDoc = { id: string; title: string; url: N<string>; provider: string; sharing: string; mine: boolean; chars: N<number> };
export type McpCall = { id: string; actor: N<string>; tool: string; outcome: N<string>; scope: N<string>; params: N<Record<string, unknown>>; created_at: string };
export type McpKey = { id: string; name: string; key_prefix: N<string>; scopes: string; role_scope: string; last_used_at: N<string>; created_at: string; key?: string };
export type Mcp = { enabled: boolean; oauth_enabled: boolean; url: string; role_scope: string; keys: McpKey[]; clients: McpKey[]; tools: { name: string; description: string; write: boolean }[] };

const AI = { timeoutMs: 120_000 };
type Headers = Record<string, string>;

export const rev = {
  get: <T>(path: string, signal?: AbortSignal) => unwrap(api.get<T>(`/api${path}`, { signal, ...AI })),
  post: <T = unknown>(path: string, body?: unknown, headers?: Headers) => unwrap(api.post<T>(`/api${path}`, body ?? {}, { ...AI, headers: { ...headers } })),
  put: <T = unknown>(path: string, body: unknown) => unwrap(api.put<T>(`/api${path}`, body)),
  patch: <T = unknown>(path: string, body: unknown) => unwrap(api.patch<T>(`/api${path}`, body, AI)),
  del: (path: string, headers?: Headers) => unwrap(api.delete(`/api${path}`, { headers: { ...headers } })),
};

/** Without Realtime, check back soon while a background sync runs. */
const syncing = (d: unknown) => Boolean((d as Partial<Catalog> | undefined)?.integrations?.some?.((i) => i.status === 'syncing'));

/** Keyed like admin queries, so useAdminRealtime and useAdminMutation refresh these too. */
export function useRev<T>(path: string | null, opts: { keep?: boolean; once?: boolean } = {}) {
  const userId = useAuthStore((s) => s.user?.id);
  const live = useIsLive();
  return useQuery({
    queryKey: adminKey(userId, path),
    queryFn: ({ signal }) => rev.get<T>(path!, signal),
    enabled: Boolean(userId && path),
    staleTime: opts.once ? 60_000 : 10_000,
    refetchOnMount: true,
    refetchOnWindowFocus: !opts.once,
    refetchInterval: (q) => (opts.once || needsMigration(q.state.error) ? false : live ? 120_000 : syncing(q.state.data) ? 4_000 : 30_000),
    placeholderData: opts.keep ? keepPreviousData : undefined,
    retry: (n, e) => n < 1 && !opts.once && !needsMigration(e),
  });
}

export const useCtx = () => useRev<Ctx>('/coaching/context');
export const useOverviewKpis = (days: number) => useRev<Kpis>(`/coaching/kpis?days=${days}`, { keep: true });
export const useDealCoach = (id: string | null) => useRev<Coach>(id && `/deals/${id}/coach`);
export const useDeals = (status?: string) => useRev<DealRow[]>(`/deals${qs({ status })}`, { keep: true });
export const useCatalog = () => useRev<Catalog>('/integrations');

/** One live-coaching prompt over server-sent events. */
export async function whisperPrompt(w: Whisper, lines: WhisperLine[], signal: AbortSignal): Promise<WhisperPrompt> {
  let token = await getAuthToken();
  if (token && isTokenExpired(token)) token = (await useAuthStore.getState().forceRefreshToken()) || token;
  if (!token) throw new Error('Your session expired. Sign in again.');
  const unit = readActiveUnitId();
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/whisper/sessions/${w.session_id}/stream`, {
    method: 'POST', signal, body: JSON.stringify({ lines: lines.slice(-30) }),
    headers: {
      Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'text/event-stream',
      'X-Whisper-Token': w.token, traceparent: traceparent(), ...(unit ? { 'X-SalesNest-Unit-Id': unit } : {}),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(typeof body?.detail === 'string' ? body.detail : "Couldn't reach live coaching.");
  }
  for (const block of (await res.text()).split('\n\n')) {
    const [, name, data] = /^event: (\w+)\ndata: (.+)$/.exec(block.trim()) ?? [];
    if (name === 'prompt') return JSON.parse(data);
    if (name === 'error') throw new Error(JSON.parse(data).detail);
  }
  throw new Error('Live coaching stopped before answering.');
}
