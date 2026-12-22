import { api } from '@/lib/api/authFetch';

export type LiveKitTokenPayload = {
  session_id: string;
  room_name: string;
  livekit_url: string;
  token: string;
  persona_name?: string | null;
  call_direction?: string | null;
  training_case?: string | null;
  scenario_title?: string | null;
  ambient_setting?: string | null;
  situation?: string | null;
  difficulty?: string | null;
  customer_personality?: string | null;
  customer_gender?: string | null;
  customer_mood?: string | null;
  call_scope?: string | null;
  ambient_enabled?: boolean;
  ambient_layers?: string[];
  ringtone_enabled?: boolean;
  call_setup?: Record<string, unknown> | null;
  setup_hash?: string | null;
  defer_greeting?: boolean;
};

export async function fetchLiveKitToken(
  sessionId: string,
  options?: { deferGreeting?: boolean },
): Promise<LiveKitTokenPayload> {
  const defer = options?.deferGreeting ? 'true' : 'false';
  const res = await api.post<LiveKitTokenPayload>(
    `/api/voice/livekit/sessions/${encodeURIComponent(sessionId)}/token?defer_greeting=${defer}`,
    {},
  );
  if (res.error || !res.data) {
    throw new Error(res.error || 'Could not start voice session');
  }
  return res.data;
}
