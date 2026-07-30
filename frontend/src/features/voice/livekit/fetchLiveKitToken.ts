import { api } from '@/lib/api/authFetch';

export type LiveKitTokenPayload = {
  session_id: string;
  room_name: string;
  livekit_url: string;
  token: string;
  persona_name?: string | null;
  call_direction?: string | null;
  training_case?: string | null;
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

/** Ask LiveKit again to assign the voice worker (after a join timeout). */
export async function redispatchLiveKitAgent(
  sessionId: string,
  options?: { deferGreeting?: boolean },
): Promise<void> {
  const defer = options?.deferGreeting ? 'true' : 'false';
  const res = await api.post<{ ok?: boolean }>(
    `/api/voice/livekit/sessions/${encodeURIComponent(sessionId)}/redispatch?defer_greeting=${defer}`,
    {},
  );
  if (res.error) {
    throw new Error(res.error || 'Could not redispatch voice agent');
  }
}
