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

export interface TrainingModule {
  id: string
  /** Hatch course UUID when this card maps to a module inside a real course (library proxy + publish). */
  hatch_course_id?: string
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
  track_id?: string
  /** ISO timestamp when module was generated from Company DNA (library mock / future API). */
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
