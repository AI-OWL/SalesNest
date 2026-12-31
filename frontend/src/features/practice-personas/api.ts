import { api } from '@/lib/api/authFetch';

export type PracticePersona = {
  id: string;
  source: string;
  name: string;
  job_title: string;
  company: string;
  gender: string | null;
  disc_type: string | null;
  tone: string;
  concern: string;
  call_type: string | null;
  difficulty: string;
  situation: string;
  goal: string;
  opening_line: string;
  objections: string[];
  voice_id: string | null;
  voice_label: string;
  portrait_url: string;
  custom: boolean;
  bot_id: string | null;
};

export type PersonaCall = {
  id: string;
  started_at: string | null;
  duration_seconds: number | null;
  score: number | null;
  status: string;
  persona_name: string;
};

export type PersonaCreate = {
  name: string;
  job_title: string;
  company: string;
  gender: 'male' | 'female';
  call_type: string;
  tone: string;
  situation: string;
  goal: string;
  opening_line: string;
  objections: string[];
  disc_type: 'D' | 'I' | 'S' | 'C';
  voice_id: string;
};

export type PersonaVoice = { id: string; name: string; gender: 'male' | 'female' };

async function unwrap<T>(p: Promise<{ data: T | null; error: string | null }>): Promise<T> {
  const res = await p;
  if (res.error || res.data == null) throw new Error(res.error || 'Request failed');
  return res.data;
}

export function listPersonas(callType?: string | null, q?: string) {
  const qs = new URLSearchParams();
  if (callType) qs.set('call_type', callType);
  if (q) qs.set('q', q);
  const suffix = qs.toString() ? `?${qs}` : '';
  return unwrap(api.get<{ personas: PracticePersona[]; counts: Record<string, number> }>(`/api/practice/personas${suffix}`));
}

export function listPersonaCalls(id: string) {
  return unwrap(api.get<PersonaCall[]>(`/api/practice/personas/${encodeURIComponent(id)}/calls`));
}

export function startPersonaSession(id: string) {
  return unwrap(api.post<{ session_id: string; persona_name: string }>(`/api/practice/personas/${encodeURIComponent(id)}/sessions`, {}));
}

export function createPersona(body: PersonaCreate) {
  return unwrap(api.post<PracticePersona>('/api/practice/personas', body));
}

export function materializePersona(id: string) {
  return unwrap(api.post<{ bot_id: string }>(`/api/practice/personas/${encodeURIComponent(id)}/assign-bot`, {}));
}

export function voiceStatus() {
  return unwrap(api.get<{ provider: string; configured: boolean; detail: string }>('/api/practice/personas/voice'));
}

export function listVoices() {
  return unwrap(api.get<{ voices: PersonaVoice[] }>('/api/practice/personas/voices'));
}

export function loadGuidelines() {
  return unwrap(api.get<{ guidelines: string[] }>('/api/playground/guidelines'));
}
