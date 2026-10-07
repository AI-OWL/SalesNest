import { authFetch } from '@/lib/api/authFetch'

const BASE = '/api/company-information'

export type ConflictStatus = 'unresolved' | 'resolved' | 'deferred'

export type CitedSource = {
  filename: string
  page?: number | null
  source_type?: string
  document_date?: string | null
}

export type ConflictCandidate = {
  value: string
  sources: CitedSource[]
  confidence?: number | null
}

export type CompanyInfoConflict = {
  id: string
  field_key: string
  field_label: string
  candidates: ConflictCandidate[]
  status: ConflictStatus
  resolved_value?: string | null
  resolution_source?: 'candidate' | 'custom' | null
  resolved_at?: string | null
  deferred_at?: string | null
  created_at?: string | null
}

export type ConflictList = {
  conflicts: CompanyInfoConflict[]
  unresolved_count: number
  deferred_count: number
}

export type ResolveConflictBody = { candidate_index: number } | { custom_value: string }

export async function fetchConflicts() {
  return authFetch<ConflictList>(`${BASE}/conflicts`)
}

export async function resolveConflict(conflictId: string, body: ResolveConflictBody) {
  return authFetch<CompanyInfoConflict>(
    `${BASE}/conflicts/${encodeURIComponent(conflictId)}/resolve`,
    { method: 'POST', body: JSON.stringify(body) },
  )
}

export async function deferConflict(conflictId: string) {
  return authFetch<ConflictList>(`${BASE}/conflicts/${encodeURIComponent(conflictId)}/defer`, {
    method: 'POST',
  })
}

export async function deferAllConflicts() {
  return authFetch<ConflictList>(`${BASE}/conflicts/defer-all`, { method: 'POST' })
}

export type FieldFreshness = 'fresh' | 'unknown_age' | 'likely_stale' | 'manually_flagged'
export type FlagOrigin = 'practice_feedback' | 'company_information'
export type FlagStatus = 'open' | 'confirmed_current' | 'corrected'

export type CompanyFieldOption = { field_key: string; field_label: string; topic: string }

export type FieldFlag = {
  id: string
  field_key: string
  field_label: string
  reason: string
  suggested_correction?: string | null
  origin: FlagOrigin
  scenario_id?: string | null
  status: FlagStatus
  flagged_by_name?: string | null
  created_at?: string | null
  resolved_at?: string | null
  resolution_note?: string | null
}

export type FlagOutdatedBody = {
  reason: string
  suggested_correction?: string
  origin: FlagOrigin
  scenario_id?: string
}

export type FlagOutdatedResult = { flag: FieldFlag; created: boolean; admins_notified: boolean }

export type OrgFieldHealth = {
  field_key: string
  field_label: string
  freshness: FieldFreshness
  confidence: number
  topic: string
  source_document_date?: string | null
  value_source: string
  open_flags: number
  latest_flag_reason?: string | null
}

export type OrgCompanyHealth = {
  fields: Record<string, OrgFieldHealth>
  fields_evaluated: number
  freshness_pct: number | null
  confidence_avg: number | null
  freshness_counts: Record<string, number>
  unresolved_conflicts: number
  deferred_conflicts: number
}

export type FlagResolution = 'confirmed_current' | 'corrected'

export async function fetchCompanyFields() {
  return authFetch<{ fields: CompanyFieldOption[] }>(`${BASE}/fields`)
}

export async function flagFieldOutdated(fieldKey: string, body: FlagOutdatedBody) {
  return authFetch<FlagOutdatedResult>(`${BASE}/fields/${encodeURIComponent(fieldKey)}/flag-outdated`, {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function fetchFieldHealth() {
  return authFetch<OrgCompanyHealth>(`${BASE}/fields/health`)
}

export async function fetchFieldFlags(fieldKey?: string) {
  const qs = fieldKey ? `?field_key=${encodeURIComponent(fieldKey)}` : ''
  return authFetch<{ flags: FieldFlag[] }>(`${BASE}/fields/flags${qs}`)
}

export async function resolveFieldFlags(fieldKey: string, resolution: FlagResolution, note?: string) {
  return authFetch<{ field_key: string; closed_flags: number }>(
    `${BASE}/fields/${encodeURIComponent(fieldKey)}/flags/resolve`,
    { method: 'POST', body: JSON.stringify({ resolution, ...(note ? { note } : {}) }) },
  )
}
