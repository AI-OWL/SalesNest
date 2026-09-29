export type ModuleStatus = 'draft' | 'in_review' | 'live' | 'archived'

export type ModuleCategory =
  | 'cold_call'
  | 'enterprise'
  | 'objections'
  | 'closing'
  | 'new_hire'
  | 'coaching'
  | 'custom'

export interface ModuleLesson {
  id: string
  title: string
  type: 'voice_drill' | 'ai_scored' | 'reading'
  duration_minutes: number
  order: number
}

export interface AssignedRep {
  id: string
  name: string
  initials: string
  completion_pct: number
}

/** A course bundles multiple modules (matches Hatch `course` → `modules`). */
export interface LibraryCourse {
  id: string
  title: string
  description: string
  /** Training module ids in display order */
  module_ids: string[]
  status: 'draft' | 'published' | 'archived'
  created_at: string
  updated_at: string
  /** `hatch` when loaded from Hatch API; omit for legacy mock rows. */
  course_source?: 'hatch' | 'mock'
  /** Hatch module id + title for list UI (ids may not match lab `TrainingModule` rows). */
  hatch_module_outline?: { id: string; title: string }[]
  /** Hatch `library_audience` tag (e.g. new_hire, experienced) for library cards and filters. */
  library_audience?: string | null
  /** Course has draft module(s) built before latest DNA/CRM refresh. */
  dna_stale?: boolean
  stale_module_count?: number
  /** Modules that still need generated / real lesson content. */
  incomplete_module_count?: number
  /** Background library generation job state for this course row. */
  generation_status?: 'queued' | 'running' | 'failed' | null
  generation_progress_pct?: number | null
  generation_step_label?: string | null
  generation_warning?: string | null
}

export interface TrainingModule {
  id: string
  title: string
  description: string
  type_label: string
  category: ModuleCategory
  status: ModuleStatus
  lesson_count: number
  estimated_minutes: number
  lessons: ModuleLesson[]
  assigned_reps: AssignedRep[]
  created_by: string
  created_at: string
  updated_at: string
  /** When set, this module belongs to a {@link LibraryCourse}. */
  course_id?: string | null
  track_id?: string
  /** ISO timestamp when module was generated from Company Information (library mock / future API). */
  built_from_dna_at?: string
  /** Draft module: DNA profile improved since generation — prompt to regenerate. */
  dna_stale?: boolean
}

export interface LearningTrack {
  id: string
  name: string
  description: string
  category: ModuleCategory
  modules: TrainingModule[]
  assigned_rep_count: number
  avg_completion_pct: number
}
