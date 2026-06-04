/**
 * Flow B workspace watch — aligns with future API responses.
 * Extend when workspace_watch endpoints ship.
 */

export type WorkspaceProvider =
  | 'slack'
  | 'google_gmail'
  | 'google_drive'
  | 'notion'
  | 'hubspot'
  | 'salesforce'

export type SyncMode = 'pull' | 'webhook' | 'hybrid'

export type AdminAlertStatus =
  | 'pending'
  | 'acknowledged'
  | 'dismissed'
  | 'generating'
  | 'published'
  | 'failed'

export type RecommendedAction = 'create_module' | 'create_course' | 'assign_existing'

export interface WorkspaceConnectionWire {
  id: string
  provider: WorkspaceProvider
  connection_kind: 'crm' | 'workspace' | 'email'
  status: string
  watch_enabled: boolean
  sync_mode: SyncMode
  mcp_server_id: string | null
  last_sync_at: string | null
}

export interface AdminAlertWire {
  id: string
  subject_profile_id: string
  skill_area: string
  pattern_key: string
  title: string
  summary: string | null
  severity_score: number
  status: AdminAlertStatus
  recommended_action: RecommendedAction
  suggested_training: {
    action?: string
    title?: string
    topics?: string[]
  }
  evidence: Array<{
    event_id?: string
    snippet?: string
    event_type?: string
    observed_at?: string
  }>
  created_at: string
}
