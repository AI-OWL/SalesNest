/** Re-export workspace watch types; see also definitions below. */
export * from './shared'

// Persona Types
export interface Big5Traits {
  openness: number
  conscientiousness: number
  extraversion: number
  agreeableness: number
  neuroticism: number
}

export interface Persona {
  id: string
  name: string
  industry: string
  disc_type: 'D' | 'I' | 'S' | 'C'
  personality_type_16?: string // e.g., "ENTJ-A", "INFP-T"
  persona_cluster?: string // Persona cluster (e.g., Strategist, Explorer, Supporter, Doer, or any custom cluster)
  big5_traits?: Big5Traits
  source_lead_id?: string
  gender?: 'male' | 'female' | 'non-binary'
  age_range?: string
  tone?: string
  objection_patterns: string[]
  background?: string
  system_prompt?: string
  is_active?: boolean
  created_at: string
  updated_at: string
}

export interface CreatePersonaInput {
  name: string
  industry: string
  disc_type: 'D' | 'I' | 'S' | 'C'
  gender?: 'male' | 'female' | 'non-binary'
  age_range?: string
  tone?: string
  objection_patterns?: string[]
  background?: string
}

// Training Session Types
export interface TrainingSession {
  id: string
  user_id: string
  persona_id: string
  session_type: 'voice' | 'text'
  transcript: TranscriptEntry[]
  scores?: SessionScores
  duration_seconds?: number
  status: 'in_progress' | 'completed' | 'abandoned'
  started_at: string
  completed_at?: string
}

export interface TranscriptEntry {
  speaker: 'user' | 'ai'
  message: string
  timestamp: string
}

export interface SessionScores {
  tonality: number
  pacing: number
  objection_handling: number
  talk_listen_ratio: number
  overall: number
  /** Buyer emotional-state trajectory (optional — LiveKit emotion system). */
  emotional_handling?: number | null
}

export interface ObjectionDetail {
  objection: string
  overcome: boolean
  rep_response: string
  better_response?: string | null
  /** When present with `clip_end_ms`, UI may play this segment from the session recording. */
  clip_start_ms?: number | null
  clip_end_ms?: number | null
}

export interface ObjectionAnalysis {
  total_raised: number
  total_overcome: number
  details: ObjectionDetail[]
}

export interface DetailedSessionScore {
  session_id: string
  scores: SessionScores
  objections: ObjectionAnalysis
  strengths: string[]
  improvements: string[]
  next_steps: string[]
  metrics: Record<string, unknown>
}

export interface PracticeGrade {
  id: string
  session_id: string
  lead_id: string
  lead_name: string
  persona_id: string
  persona_name: string
  scores: SessionScores
  strengths: string[]
  improvements: string[]
  next_steps: string[]
  duration_seconds: number
  completed_at: string
}

export interface PracticeSessionDetail {
  session_id: string
  lead_id?: string | null
  lead_name?: string | null
  persona_id: string
  persona_name: string
  scores: SessionScores
  objections: ObjectionAnalysis
  strengths: string[]
  improvements: string[]
  next_steps: string[]
  transcript: TranscriptEntry[]
  duration_seconds: number
  completed_at?: string | null
  metrics: Record<string, unknown>
}

export interface CreateTrainingSessionInput {
  user_id: string
  persona_id?: string
  session_type: 'voice' | 'text'
  lead_id?: string
  /** Distinguishes AI Practice (synthetic lead) from CRM lead training */
  metadata?: Record<string, unknown>
}

// User Types
export interface User {
  id: string
  email: string
  full_name: string
  organization_id: string
  role: 'admin' | 'salesrep'
  created_at: string
  updated_at: string
}

// Lead Types
export type EnrichmentStatus = 'pending' | 'in_progress' | 'completed' | 'failed'
export type LeadSource = 'manual' | 'hubspot' | 'salesforce' | 'pipedrive' | 'zoho' | 'csv_import'
export type DISCType = 'D' | 'I' | 'S' | 'C'

export interface Lead {
  id: string
  user_id: string
  organization_id?: string
  first_name?: string
  last_name?: string
  full_name: string
  email?: string
  phone?: string
  company_name?: string
  job_title?: string
  linkedin_url?: string
  gender?: 'male' | 'female' | 'non-binary'
  source: LeadSource
  source_id?: string
  enrichment_status: EnrichmentStatus
  has_scouting_report: boolean
  created_at: string
  updated_at: string
}

export interface LeadCreate {
  first_name?: string
  last_name?: string
  email?: string
  phone?: string
  company_name?: string
  job_title?: string
  linkedin_url?: string
  source?: LeadSource
  source_id?: string
}

export interface LeadListResponse {
  leads: Lead[]
  total: number
  page: number
  per_page: number
}

// Scouting Report Types
export interface CareerEntry {
  title?: string
  company?: string
  start_date?: string
  end_date?: string
  description?: string
  source_url?: string
}

export interface EducationEntry {
  school?: string
  degree?: string
  field?: string
  year?: string
  description?: string
  source_url?: string
}

export interface ProfessionalBackground {
  current_role?: string
  current_company?: string
  years_experience?: number
  career_history: CareerEntry[]
  education: EducationEntry[]
  skills: string[]
  certifications: string[]
  confidence: number
}

export interface PersonalityProfile {
  predicted_disc_type?: string  // Full description like "Primary Conscientious (C) with Dominant traits"
  disc_confidence: number
  communication_style?: string
  decision_making_style?: string
  values: string[]
  interests: string[]
  evidence: string[]
}

export interface ConversationStarters {
  recent_news: string[]
  shared_interests: string[]
  pain_points: string[]
  topics_to_avoid: string[]
  ice_breakers: string[]
}

export interface ScoutingReport {
  id: string
  lead_id: string
  professional: ProfessionalBackground
  personality: PersonalityProfile
  conversation: ConversationStarters
  social_profiles: Record<string, string>
  executive_summary?: string
  recommended_approach?: string
  communication_tips: string[]
  confidence_score: number
  data_sources: string[]
  researched_at: string
  cost_cents: number
  research_duration_ms?: number
}

export interface BulkLeadResponse {
  created: number
  failed: number
  errors: Array<{ row: number; error: string }>
}

// CRM Integration Types
export type CRMProvider = 'hubspot' | 'salesforce' | 'followupboss'
export type CRMAuthType = 'oauth2' | 'api_key'
export type CRMConnectionStatus = 'disconnected' | 'connected' | 'error' | 'syncing'
export type CRMSyncStatus = 'success' | 'partial' | 'failed'

export interface CRMProviderInfo {
  id: CRMProvider
  name: string
  auth_type: CRMAuthType
  description: string
  logo_url?: string
}

export interface CRMConnection {
  id: string
  organization_id: string
  provider: CRMProvider
  status: CRMConnectionStatus
  last_sync_at?: string
  last_sync_status?: CRMSyncStatus
  last_sync_leads_count: number
  last_sync_deals_count?: number
  last_sync_objections_count?: number
  last_sync_error?: string
  created_at: string
  updated_at: string
  auto_sync_enabled?: boolean
  sync_frequency?: string
  /** Days of deal history to pull on sync (7–730). */
  sync_timeline_days?: number
}

export interface CRMConnectionListResponse {
  connections: CRMConnection[]
}

export interface CRMProvidersResponse {
  providers: CRMProviderInfo[]
}

export interface CRMOAuthURLResponse {
  url: string
  state: string
}

export interface CRMSyncProgress {
  type: 'start' | 'progress' | 'deal' | 'complete' | 'error'
  message?: string
  deals_fetched?: number
  deals_total?: number
  objections_found?: number
  lost_deals_count?: number
  contacts_fetched?: number
  contacts_total?: number
  contacts_created?: number
  contacts_updated?: number
  contacts_skipped?: number
}
