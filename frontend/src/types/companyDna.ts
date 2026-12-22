export type ObjectionFrequency = 'very_common' | 'common' | 'occasional'

export type SourceFileType = 'pdf' | 'doc' | 'call' | 'text' | 'url'
export type SourceFileOrigin = 'upload' | 'hubspot' | 'salesforce' | 'web'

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
  /** Present for scraped website rows */
  url?: string | null
  source_url?: string | null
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

export type ProfileStrengthDimension = 'product' | 'objections' | 'icp' | 'competitors' | 'pricing'

export interface ProfileStrengthGapItemWire {
  dimension: ProfileStrengthDimension
  label: string
  score: number
  weight_pct: number
  potential_gain: number
  missing: string[]
}

export interface ProfileStrengthGapsWire {
  overall: number
  remaining: number
  health_scores: HealthScores
  gaps: ProfileStrengthGapItemWire[]
  coach_tips: string[]
}

export interface ProfileStrengthStepMessageWire {
  role: 'user' | 'assistant'
  content: string
}

export interface ProfileStrengthStepRequestWire {
  messages: ProfileStrengthStepMessageWire[]
  focus_dimension?: ProfileStrengthDimension
}

export interface ProfileStrengthStepResponseWire {
  complete: boolean
  headline: string
  subline: string
  question: string
  ui_kind: 'free_text' | 'single_select' | 'multi_select'
  suggested_replies: string[]
  placeholder: string
  assistant_message: string
  applied_summary: string
  overall: number
  remaining: number
  focus_dimension: ProfileStrengthDimension
  company_dna?: CompanyDnaWire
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
  /** Draft Hatch modules flagged after DNA/CRM refresh — regenerate in library. */
  modules_stale_count?: number
  /** Org settings: `pending` | `complete` | `failed` while/from CRM DNA refresh. */
  crm_refresh_status?: string | null
  /** LLM / heuristic admin card copy (fingerprint-cached server-side). */
  admin_tagline?: string | null
  admin_highlights?: string[]
  admin_gaps?: string[]
  /** Markdown-ish narrative from team onboarding (structured sections). */
  company_playbook?: string | null
  sales_methodology?: string | null
  /** Blocks copied from onboarding and uploaded documents. */
  onboarding_blocks?: Record<string, Record<string, unknown>>
  onboarding_closing_notes?: string | null
}

export interface ModuleSuggestion {
  title: string
  reason: string
  category: string
  ready: boolean
  blocker?: string | null
}

/** Response from POST /api/company-dna/generate-library-course */
export interface LibraryCourseLessonOutlineWire {
  title: string
  type: 'voice_drill' | 'ai_scored' | 'reading'
  duration_minutes: number
  order: number
}

export interface LibraryCourseModuleOutlineWire {
  title: string
  description: string
  lessons: LibraryCourseLessonOutlineWire[]
}

export interface LibraryCourseGenResponseWire {
  course_title: string
  course_description: string
  modules: LibraryCourseModuleOutlineWire[]
}

/** Poll GET /api/company-dna/generate-library-course/jobs/{job_id} */
export interface LibraryCourseJobStatusWire {
  status: 'queued' | 'running' | 'complete' | 'failed'
  progress_pct: number
  current_step: number
  step_label?: string | null
  error?: string | null
  course_id?: string | null
  module_count?: number | null
  modules_with_lessons?: number | null
  content_warning?: string | null
}

export type LibraryHatchWizardModeWire = 'goals' | 'document'

export interface LibraryHatchWizardMessageWire {
  role: 'user' | 'assistant'
  content: string
}

export interface LibraryHatchWizardStepRequestWire {
  messages: LibraryHatchWizardMessageWire[]
  document_excerpt?: string
  mode: LibraryHatchWizardModeWire
  module_length: 'short' | 'standard' | 'deep'
}

export type HatchUiKindWire = 'free_text' | 'single_select' | 'multi_select' | 'subtopics' | 'scale' | 'interstitial'

export interface LibraryHatchWizardOptionWire {
  id: string
  title: string
  subtitle: string
  recommended: boolean
}

export interface LibraryHatchWizardStepResponseWire {
  sufficient: boolean
  question: string
  placeholder: string
  suggested_replies: string[]
  assistant_message: string
  generation_brief: string
  headline?: string
  subline?: string
  ui_kind?: HatchUiKindWire
  options?: LibraryHatchWizardOptionWire[]
  min_selections?: number
  max_selections?: number
  scale_max?: number
}

export interface LibraryHatchWizardExtractResponseWire {
  excerpt: string
  char_count: number
  file_name: string
  truncated: boolean
}
