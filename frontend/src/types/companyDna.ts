export type ObjectionFrequency = 'very_common' | 'common' | 'occasional'

export type SourceFileType = 'pdf' | 'doc' | 'call' | 'text'
export type SourceFileOrigin = 'upload' | 'hubspot' | 'salesforce'

export interface IcpProfile {
  description: string
  company_size: string
  buyer_role: string
  pain_points: string[]
  goals: string[]
}

export interface ObjectionItem {
  text: string
  frequency: ObjectionFrequency
  ai_response: string
}

export interface CompetitorItem {
  name: string
  positioning: string
  our_differentiator: string
  intel_score: number
}

export interface SourceFileItem {
  id: string
  name: string
  type: SourceFileType
  source: SourceFileOrigin
  page_count: number
  added_at?: string | null
}

/** Matches backend `recalculate_health_scores`: overall weights product·objections·icp at 22% each, competitors 18%, pricing 16%. */
export interface HealthScores {
  overall: number
  product: number
  objections: number
  competitors: number
  icp: number
  pricing: number
}

export interface CompanyDnaWire {
  id: string
  workspace_id: string
  company_name: string
  industry?: string | null
  product_description?: string | null
  value_propositions: string[]
  icp: IcpProfile
  objections: ObjectionItem[]
  competitors: CompetitorItem[]
  pricing_context?: string | null
  deal_size_avg?: number | null
  sales_cycle_days?: number | null
  winning_patterns?: string | null
  call_recordings_summary?: string | null
  health_scores: HealthScores
  source_files: Record<string, unknown>[]
  last_updated_at: string
  created_at: string
  dna_built_at?: string | null
  stale_draft_hint?: boolean
}

export interface ModuleSuggestion {
  title: string
  reason: string
  category: string
  ready: boolean
  blocker?: string | null
}
