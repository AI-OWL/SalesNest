export type WorkplaceProviderId =
  | 'slack'
  | 'gmail'
  | 'google_workspace'
  | 'outlook'
  | 'teams'

export interface WorkplaceProviderInfo {
  id: WorkplaceProviderId
  name: string
  oauth_supported: boolean
  configured: boolean
}

export interface WorkplaceConnection {
  id: string
  organization_id: string
  provider: WorkplaceProviderId
  status: string
  scopes: string[]
  config_json: Record<string, unknown>
  cursor_json: Record<string, unknown>
  last_sync_at: string | null
  last_error: string | null
  created_at: string
  updated_at: string
}

export interface WorkplaceIngestionJob {
  id: string
  organization_id: string
  connection_id: string
  status: string
  mode: string
  events_created: number
  events_updated: number
  error_detail: string | null
  intelligence_job_enqueued?: boolean
}

export interface WorkplaceProvidersResponse {
  providers: WorkplaceProviderInfo[]
}

export interface WorkplaceConnectionListResponse {
  connections: WorkplaceConnection[]
}

export interface WorkplaceOAuthURLResponse {
  url: string
  state: string
}

export type WorkplaceIntelligenceRunStatus =
  | 'pending'
  | 'processing'
  | 'pending_review'
  | 'awaiting_review'
  | 'completed'
  | 'failed'
  | 'discarded'

export interface CurriculumProposalDraft {
  module_title: string
  target_skill_gap?: string
  outline_points?: string[]
  required_context_dna?: string
  /**
   * Evidence ids that back this proposal (may include both workplace event ids and
   * document chunk ids, depending on what was available in the context-pack).
   */
  evidence_event_ids?: string[]
}

export interface WorkplaceIntelligenceRun {
  id: string
  organization_id: string
  ingestion_job_id: string | null
  status: WorkplaceIntelligenceRunStatus
  summary_signals: Record<string, unknown>
  coaching_patterns: {
    proposals?: CurriculumProposalDraft[]
    admin_decision?: string
    refusal_message?: string
    verification_report?: Record<string, unknown>
    skipped?: boolean
  }
  error_log: string | null
  time_window_start: string | null
  time_window_end: string | null
  langgraph_thread_id: string | null
  created_at: string
  updated_at: string
}

export interface WorkplaceIntelligenceRunListResponse {
  total: number
  runs: WorkplaceIntelligenceRun[]
}

export interface IntelligenceResumeResponse {
  thread_id: string
  status: string
  final_state: Record<string, unknown>
}
