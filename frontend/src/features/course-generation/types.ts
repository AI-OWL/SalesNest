export type AudienceLevel = 'beginner' | 'intermediate' | 'advanced'
export type SourceMode = 'closed_book' | 'hybrid' | 'open_web'
export type RecencyMode = 'evergreen' | 'current_year'
export type VisualStyle = 'clean_technical' | 'minimal_editorial' | 'corporate_branded' | 'illustrated'
export type AssessmentMode = 'quiz' | 'none'

export type CourseMediaToggles = {
  diagrams: boolean
  images: boolean
  interactive_quizzes: boolean
  code_blocks: boolean
}

export type CourseConfig = {
  title: string
  goal: string
  audience: AudienceLevel
  audience_custom: string
  prerequisites: string[]
  must_include: string[]
  out_of_scope: string[]
  duration_minutes: number
  module_count: number
  source_mode: SourceMode
  source_urls: string[]
  source_docs: string[]
  allowed_domains: string[]
  blocked_domains: string[]
  recency: RecencyMode
  require_citations: boolean
  visual_style: VisualStyle
  media: CourseMediaToggles
  brand_name: string
  brand_notes: string
  assessment: AssessmentMode
  require_syllabus_approval: boolean
  vehicle_query: string
  demo: boolean
}

export type SyllabusModule = {
  id: string
  title: string
  summary: string
  learning_objectives: string[]
  planned_media: string[]
}

export type SyllabusOutline = {
  title: string
  goal: string
  modules: SyllabusModule[]
}

export type GenerationSource = {
  url: string
  domain: string
  title?: string
}

export type GenerationEvent = {
  type: string
  stage: string
  status: 'running' | 'complete' | 'error'
  message: string
  source_count?: number
  sources?: GenerationSource[]
  module_id?: string | null
  module_title?: string | null
  job_id?: string | null
  course_id?: string | null
}

export const DEFAULT_COURSE_CONFIG: CourseConfig = {
  title: '2026 Honda Accord sales training',
  goal: 'By the end, the learner will be able to quote verified Accord facts and confirm every claim on the VIN.',
  audience: 'intermediate',
  audience_custom: '',
  prerequisites: [],
  must_include: ['Walkaround', 'Trims and powertrains', 'Buyer fit', 'Pricing policy', 'Objections'],
  out_of_scope: ['Invented APR', 'Unverified incentives'],
  duration_minutes: 60,
  module_count: 5,
  source_mode: 'hybrid',
  source_urls: [],
  source_docs: [],
  allowed_domains: ['honda.com', 'hondanews.com'],
  blocked_domains: [],
  recency: 'current_year',
  require_citations: true,
  visual_style: 'clean_technical',
  media: {
    diagrams: true,
    images: true,
    interactive_quizzes: true,
    code_blocks: false,
  },
  brand_name: '',
  brand_notes: '',
  assessment: 'quiz',
  require_syllabus_approval: true,
  vehicle_query: '2026 Honda Accord',
  demo: true,
}
