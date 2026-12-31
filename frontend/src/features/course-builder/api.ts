import { authFetch, authSSE } from '@/lib/api/authFetch'
import type { CourseScope, GroundingConfig, MediaConfig } from '@/features/course-builder/schemas'

export type CourseDraft = {
  id: string
  title: string
  status: string
  grounding_mode: GroundingConfig['grounding_mode']
  scope: CourseScope
  media: MediaConfig & { grounding?: GroundingConfig }
  brand: Record<string, unknown>
  citation_coverage: number
  indexed_chunk_count: number
  ready_source_count: number
  failed_source_count: number
}

export type CourseSource = {
  id: string
  course_draft_id: string
  source_type: string
  provider?: string | null
  title: string
  mime_type?: string | null
  ingestion_status: 'queued' | 'chunking' | 'embedding' | 'ready' | 'failed'
  chunk_count: number
  checksum?: string | null
  error_message?: string | null
}

export type ConnectorAccount = {
  provider: string
  status: 'connected' | 'expired' | 'disconnected'
  last_synced_at?: string | null
  live_oauth: boolean
  message?: string | null
}

export type ConnectorItem = {
  external_id: string
  title: string
  mime_type?: string | null
  modified_at?: string | null
  url?: string | null
}

export type CourseModule = {
  id: string
  course_id: string
  order_index: number
  title: string
  sections: { heading?: string; body?: string }[]
  key_talking_points: string[]
  objection_drills: { objection: string; response: string }[]
  quiz_items: { prompt: string; choices: string[]; correct_index?: number; explanation?: string }[]
  citations: { chunk_id: string; source_title: string; quote: string; locator: string }[]
  approval_status: 'pending' | 'approved' | 'needs_edit'
  grounding_score: number
}

export async function createDraft(scope: CourseScope) {
  return authFetch<CourseDraft>('/api/v1/courses/drafts', {
    method: 'POST',
    body: JSON.stringify(scope),
  })
}

export async function patchDraft(
  courseId: string,
  body: { scope?: CourseScope; grounding?: GroundingConfig; media?: MediaConfig },
) {
  return authFetch<CourseDraft>(`/api/v1/courses/${courseId}/draft`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  })
}

export async function getDraft(courseId: string) {
  return authFetch<CourseDraft>(`/api/v1/courses/${courseId}/draft`)
}

export async function listSources(courseId: string) {
  return authFetch<CourseSource[]>(`/api/v1/courses/${courseId}/sources`)
}

export async function uploadSource(courseId: string, file: File) {
  const form = new FormData()
  form.append('course_draft_id', courseId)
  form.append('file', file)
  return authFetch<CourseSource>('/api/v1/sources/upload', {
    method: 'POST',
    body: form,
    timeoutMs: 120_000,
  })
}

export async function ingestUrl(
  courseId: string,
  url: string,
  allowed: string[],
  blocked: string[],
) {
  return authFetch<CourseSource>('/api/v1/sources/url', {
    method: 'POST',
    body: JSON.stringify({
      course_draft_id: courseId,
      url,
      allowed_domains: allowed,
      blocked_domains: blocked,
    }),
    timeoutMs: 45_000,
  })
}

export async function listConnectors() {
  return authFetch<ConnectorAccount[]>('/api/v1/connectors')
}

export async function startConnectorOauth(provider: string) {
  return authFetch<{ provider: string; url?: string | null; status: string; message?: string | null }>(
    `/api/v1/connectors/${provider}/oauth/start`,
    { method: 'POST', body: JSON.stringify({}) },
  )
}

export async function disconnectConnector(provider: string) {
  return authFetch(`/api/v1/connectors/${provider}/disconnect`, { method: 'POST', body: JSON.stringify({}) })
}

export async function browseConnector(provider: string, q = '') {
  const query = q ? `?q=${encodeURIComponent(q)}` : ''
  return authFetch<{ items: ConnectorItem[] }>(`/api/v1/connectors/${provider}/items${query}`)
}

export async function importConnector(provider: string, courseId: string, items: ConnectorItem[], cancelled = false) {
  return authFetch<{ imported: CourseSource[]; cancelled: boolean }>(`/api/v1/connectors/${provider}/import`, {
    method: 'POST',
    body: JSON.stringify({ course_draft_id: courseId, items, cancelled }),
    timeoutMs: 120_000,
  })
}

export async function getReadiness(courseId: string) {
  return authFetch<{
    indexed_chunk_count: number
    ready_source_count: number
    failed_source_count: number
    citation_coverage: number
    connector_health: ConnectorAccount[]
    can_generate: boolean
    block_reason?: string | null
  }>(`/api/v1/courses/${courseId}/readiness`)
}

export async function streamGenerate(
  courseId: string,
  onMessage: (event: Record<string, unknown>) => void,
  onError?: (message: string) => void,
) {
  return authSSE(`/api/v1/courses/${courseId}/generate/stream`, {
    method: 'POST',
    body: {},
    onMessage: (raw) => onMessage(raw as Record<string, unknown>),
    onError,
  })
}

export async function listModules(courseId: string) {
  return authFetch<CourseModule[]>(`/api/v1/courses/${courseId}/modules`)
}

export async function patchModule(
  courseId: string,
  moduleId: string,
  body: Record<string, unknown>,
) {
  return authFetch<CourseModule>(`/api/v1/courses/${courseId}/modules/${moduleId}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  })
}

export async function getChunk(courseId: string, chunkId: string) {
  return authFetch<{ chunk_id: string; source_title: string; quote: string; locator: string; content: string }>(
    `/api/v1/courses/${courseId}/chunks/${chunkId}`,
  )
}

export async function previewAssign(courseId: string, teamIds: string[], userIds: string[]) {
  return authFetch<{ effective_learners_count: number; per_target: { target_type: string; target_id: string; name?: string; member_count: number }[] }>(
    `/api/v1/courses/${courseId}/assignments/preview`,
    { method: 'POST', body: JSON.stringify({ team_ids: teamIds, user_ids: userIds, notify_channels: ['in_app'] }) },
  )
}

export async function publishAndAssign(
  courseId: string,
  body: { team_ids: string[]; user_ids: string[]; due_at?: string | null; notify_channels: string[] },
) {
  return authFetch<{
    course_id: string
    status: string
    team_assignment_count: number
    user_assignment_count: number
    effective_learners_count: number
  }>(`/api/v1/courses/${courseId}/publish-and-assign`, {
    method: 'POST',
    body: JSON.stringify(body),
    timeoutMs: 60_000,
  })
}
