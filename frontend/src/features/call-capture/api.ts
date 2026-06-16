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
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { detail?: string }).detail || res.statusText)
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
  if (!state) return '/home/call-connect'
  try {
    return sessionStorage.getItem(`${RETURN_PREFIX}${state}`) || '/home/call-connect'
  } catch {
    return '/home/call-connect'
  }
}
