/**
 * Call capture API — rep-scoped meeting connections.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
const BASE = `${API_BASE}/api/call-capture`

export type CallCaptureProviderId =
  | 'google_meet'
  | 'zoom'
  | 'webex'
  | 'twilio_voice'
  | 'whatsapp'

export type CallCaptureProvider = {
  id: CallCaptureProviderId
  name: string
  description: string
  auth_method: 'oauth2' | 'provision' | 'webhook'
  tech_stack: string
  phase: 'live' | 'beta' | 'coming_soon'
  bot_provider?: string | null
  logo_key: string
}

export type CallCaptureConnection = {
  id: string
  organization_id: string
  profile_id: string
  provider: CallCaptureProviderId
  status: string
  connection_kind: string
  bot_status: string
  config: Record<string, unknown>
  last_call_at?: string | null
  last_error?: string | null
}

type RequestOpts = { token: string }

async function authFetch(path: string, token: string, init?: RequestInit) {
  const method = init?.method ?? 'GET'
  const url = `${BASE}${path}`
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    const detail = (err as { detail?: string | unknown }).detail
    const message =
      typeof detail === 'string'
        ? detail
        : detail != null
          ? JSON.stringify(detail)
          : res.statusText
    console.error('[call-capture]', method, path, {
      status: res.status,
      statusText: res.statusText,
      detail,
      url,
    })
    throw new Error(message || res.statusText)
  }
  return res.json()
}

export async function listCallCaptureProviders({ token }: RequestOpts) {
  return authFetch('/providers', token) as Promise<{ providers: CallCaptureProvider[] }>
}

export async function listCallCaptureConnections({ token }: RequestOpts) {
  return authFetch('/connections', token) as Promise<{ connections: CallCaptureConnection[] }>
}

export async function getCallCaptureOAuthUrl(provider: CallCaptureProviderId, { token }: RequestOpts) {
  return authFetch(`/connections/${provider}/oauth/url`, token) as Promise<{ url: string; state: string }>
}

export async function completeCallCaptureOAuth(
  provider: CallCaptureProviderId,
  code: string,
  state: string,
  { token }: RequestOpts,
) {
  return authFetch(`/connections/${provider}/oauth/callback`, token, {
    method: 'POST',
    body: JSON.stringify({ code, state }),
  }) as Promise<CallCaptureConnection>
}

export async function provisionCallCapture(
  provider: CallCaptureProviderId,
  body: { phone_number?: string; notes?: string },
  { token }: RequestOpts,
) {
  return authFetch(`/connections/${provider}/provision`, token, {
    method: 'POST',
    body: JSON.stringify(body),
  }) as Promise<CallCaptureConnection>
}

export async function disconnectCallCapture(provider: CallCaptureProviderId, { token }: RequestOpts) {
  return authFetch(`/connections/${provider}/disconnect`, token, { method: 'POST' })
}

export async function updateCallCaptureSettings(
  provider: CallCaptureProviderId,
  body: { auto_join_google_meet?: boolean },
  { token }: RequestOpts,
) {
  return authFetch(`/connections/${provider}/settings`, token, {
    method: 'PATCH',
    body: JSON.stringify(body),
  }) as Promise<CallCaptureConnection>
}

export type UpcomingCalendarMeeting = {
  event_id: string
  title: string
  start_at: string
  end_at: string
  status: string
  meet_url?: string | null
  html_link?: string | null
  organizer_email?: string | null
  location?: string | null
  has_conflict: boolean
  conflicting_event_ids: string[]
}

export type UpcomingCalendarMeetingsResponse = {
  connected: boolean
  source?: string | null
  days: number
  synced_at: string
  meetings: UpcomingCalendarMeeting[]
  message?: string | null
}

export async function fetchUpcomingCalendarMeetings(
  { token }: RequestOpts,
  days = 7,
) {
  return authFetch(`/calendar/upcoming?days=${days}`, token) as Promise<UpcomingCalendarMeetingsResponse>
}

export type LiveCallSession = {
  session_id: string
  gateway_session_key: string
  gateway_ws_url: string
  state: string
}

export type ScheduleBotResult = {
  status: string
  bot_id?: string
  reason?: string
  error?: string
}

export type FinalizeRecallResult = {
  status: 'waiting' | 'ready' | 'processing' | 'failed' | 'not_found' | 'no_bot' | 'recall_not_configured'
  session_state?: string
  bot_status?: string
  error?: string
}

export type SyncRecallCallsResult = {
  results: Array<{ session_id: string } & FinalizeRecallResult>
}

/** Infer provider from a pasted meeting URL. */
export function detectMeetingProvider(url: string): CallCaptureProviderId | null {
  const lower = url.trim().toLowerCase()
  if (lower.includes('meet.google.com')) return 'google_meet'
  if (lower.includes('zoom.us') || lower.includes('zoom.com')) return 'zoom'
  if (lower.includes('webex.com')) return 'webex'
  return null
}

export async function createLiveCallSession(
  body: {
    channel?: 'video' | 'pstn' | 'whatsapp'
    provider?: CallCaptureProviderId
    meeting_url: string
    client_name?: string
    title?: string
  },
  { token }: RequestOpts,
) {
  return authFetch('/ingest/sessions', token, {
    method: 'POST',
    body: JSON.stringify({
      channel: body.channel ?? 'video',
      provider: body.provider,
      meeting_url: body.meeting_url,
      client_name: body.client_name,
    }),
  }) as Promise<LiveCallSession>
}

export async function scheduleCallCaptureBot(
  sessionId: string,
  body: {
    meeting_url: string
    provider: CallCaptureProviderId
    title?: string
    client_name?: string
  },
  { token }: RequestOpts,
) {
  return authFetch(`/ingest/sessions/${sessionId}/schedule-bot`, token, {
    method: 'POST',
    body: JSON.stringify(body),
  }) as Promise<ScheduleBotResult>
}

export async function finalizeCallFromRecall(sessionId: string, { token }: RequestOpts) {
  return authFetch(`/ingest/sessions/${sessionId}/finalize-from-recall`, token, {
    method: 'POST',
  }) as Promise<FinalizeRecallResult>
}

export async function syncMyRecallCalls({ token }: RequestOpts) {
  return authFetch('/ingest/sessions/sync-my-recall-calls', token, {
    method: 'POST',
  }) as Promise<SyncRecallCallsResult>
}

export async function listCapturedCalls({ token }: RequestOpts) {
  return authFetch('/calls', token) as Promise<{
    calls: Array<{
      id: string
      provider: string
      title?: string
      status: string
      transcript_status: string
      analysis_status: string
      admin_review_status: string
      started_at?: string
    }>
  }>
}

const RETURN_PREFIX = 'call_capture_oauth_return_to_'

export function saveCallCaptureOAuthReturn(state: string, returnPath: string) {
  try {
    sessionStorage.setItem(`${RETURN_PREFIX}${state}`, returnPath)
  } catch {
    /* ignore */
  }
}

export function getCallCaptureOAuthReturn(state: string | null): string {
  if (!state) return '/settings/integrations'
  try {
    return sessionStorage.getItem(`${RETURN_PREFIX}${state}`) || '/settings/integrations'
  } catch {
    return '/settings/integrations'
  }
}
