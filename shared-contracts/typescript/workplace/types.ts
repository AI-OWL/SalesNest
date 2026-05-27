/**
 * Workplace contracts (mirror shared-contracts/python).
 * Copy into frontend when splitting repos.
 */

export interface WorkplaceContextPackEvent {
  event_id: string
  provider: string
  channel_name: string
  author_id: string
  body_redacted: string
  occurred_at?: string
  thread_id?: string
}

export interface WorkplaceContextPack {
  org_id: string
  metadata: {
    window_start?: string
    window_end?: string
    event_count: number
    content_policy: 'redacted_only'
  }
  events: WorkplaceContextPackEvent[]
}

export interface WorkplaceIntelligenceRun {
  id: string
  organization_id: string
  status: string
  summary_signals: Record<string, unknown>
  coaching_patterns: Record<string, unknown>
  langgraph_thread_id?: string
  created_at: string
  updated_at: string
}
