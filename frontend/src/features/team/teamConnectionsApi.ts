/**
 * Team workspace connection status — admin roster view + rep reminders.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
const BASE = `${API_BASE}/api/workspace`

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

export interface TeamMemberProviderStatus {
  status: string
  last_sync_at?: string | null
  label: string
}

export interface TeamMemberConnectionStatus {
  profile_id: string
  full_name: string
  email: string
  role: string
  providers: Record<string, TeamMemberProviderStatus>
  connected_count: number
  missing_count: number
  missing_providers: string[]
  is_fully_connected: boolean
  connection_bucket: string
}

export interface TeamConnectionStatusResponse {
  required_providers: string[]
  required_provider_labels: string[]
  members: TeamMemberConnectionStatus[]
  summary: {
    total_reps: number
    fully_connected: number
    partial: number
    none_connected: number
    required_count: number
  }
}

export interface RepWorkspaceConnectDraft {
  profile_id: string
  rep_name: string
  rep_email: string
  missing_providers: string[]
  missing_provider_labels: string[]
  title: string
  body: string
  action_url: string
  action_label: string
}

export async function getTeamWorkspaceConnectionStatus({ token }: RequestOpts) {
  return authFetch('/team-connection-status', token) as Promise<TeamConnectionStatusResponse>
}

export async function getRepWorkspaceConnectDraft({
  token,
  profileId,
}: RequestOpts & { profileId: string }) {
  return authFetch(
    `/notify-rep-connect/${encodeURIComponent(profileId)}/draft`,
    token,
  ) as Promise<RepWorkspaceConnectDraft>
}

export async function notifyRepWorkspaceConnect({
  token,
  profileId,
  title,
  body,
}: RequestOpts & { profileId: string; title?: string; body?: string }) {
  return authFetch(`/notify-rep-connect/${encodeURIComponent(profileId)}`, token, {
    method: 'POST',
    body: JSON.stringify({ title, body }),
  }) as Promise<{ ok: boolean; message: string; missing_providers: string[] }>
}
