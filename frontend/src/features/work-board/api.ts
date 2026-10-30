/**
 * Work Board API — admin org-wide board + rep "my work" board.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
const BASE = `${API_BASE}/api/work-board`

export type WorkBoardKind =
  | 'manual'
  | 'course_unassigned'
  | 'scenario_unassigned'
  | 'course_assignment'
  | 'scenario_assignment'
export type WorkBoardStatus = 'todo' | 'in_progress' | 'check' | 'blocked' | 'done'
export type WorkBoardPriority = 'low' | 'normal' | 'high'

export type WorkBoardAssignee = {
  id: string
  full_name?: string | null
  email?: string | null
}

export type WorkBoardItem = {
  id: string
  kind: WorkBoardKind
  title: string
  description?: string | null
  status: WorkBoardStatus
  priority: WorkBoardPriority
  assignees: WorkBoardAssignee[]
  created_by: WorkBoardAssignee
  action_url?: string | null
  action_label?: string | null
  due_date?: string | null
  auto_generated: boolean
  completed_at?: string | null
  created_at: string
  updated_at: string
}

export type WorkBoardSummary = {
  open: number
  in_progress: number
  overdue: number
  no_owner: number
  done_this_week: number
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
  if (res.status === 204) return null
  return res.json()
}

export async function listWorkBoardItems(
  { token }: RequestOpts,
  opts?: { status?: WorkBoardStatus; mine?: boolean },
) {
  const params = new URLSearchParams()
  if (opts?.status) params.set('status', opts.status)
  if (opts?.mine) params.set('mine', 'true')
  const qs = params.toString()
  return authFetch(`/items${qs ? `?${qs}` : ''}`, token) as Promise<{ items: WorkBoardItem[] }>
}

export async function getWorkBoardSummary({ token }: RequestOpts) {
  return authFetch('/summary', token) as Promise<WorkBoardSummary>
}

export type CreateWorkBoardItemPayload = {
  title: string
  description?: string
  assignee_id?: string
  due_date?: string
  priority?: WorkBoardPriority
}

export async function createWorkBoardItem(
  payload: CreateWorkBoardItemPayload,
  { token }: RequestOpts,
) {
  return authFetch('/items', token, { method: 'POST', body: JSON.stringify(payload) }) as Promise<WorkBoardItem>
}

export type UpdateWorkBoardItemPayload = Partial<{
  title: string
  description: string
  status: WorkBoardStatus
  assignee_id: string
  due_date: string
  priority: WorkBoardPriority
}>

export async function updateWorkBoardItem(
  itemId: string,
  payload: UpdateWorkBoardItemPayload,
  { token }: RequestOpts,
) {
  return authFetch(`/items/${itemId}`, token, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  }) as Promise<WorkBoardItem>
}

export async function deleteWorkBoardItem(itemId: string, { token }: RequestOpts) {
  return authFetch(`/items/${itemId}`, token, { method: 'DELETE' })
}

export async function addWorkBoardAssignee(
  itemId: string,
  profileId: string,
  { token }: RequestOpts,
) {
  return authFetch(`/items/${itemId}/assignees`, token, {
    method: 'POST',
    body: JSON.stringify({ profile_id: profileId }),
  }) as Promise<WorkBoardItem>
}

export async function removeWorkBoardAssignee(
  itemId: string,
  profileId: string,
  { token }: RequestOpts,
) {
  return authFetch(`/items/${itemId}/assignees/${profileId}`, token, {
    method: 'DELETE',
  }) as Promise<WorkBoardItem>
}
