import type { NewHireScopeMode } from '@/lib/library/newHireCourseWizard'

export const COURSE_WIZARD_DRAFT_KEY = 'salesnest:library-course-wizard-draft'

export type CourseWizardDraftStep = 0 | 1 | 2 | 3 | 4

export type CourseWizardDraftState = {
  audienceType: string
  audienceCustom: string
  team: string
  teamCustom: string
  courseName: string
  courseGoal: string
  expectations: string
  difficulty: 'foundational' | 'standard' | 'advanced'
  numModules: number
  lessonsPerModule: number
  durationPerLesson: number
  learningFocus: string[]
  extraNotes: string
  sellingSituations: string[]
  skillFocus: string[]
  successWeak: string
  successStrong: string
  generateFormat: 'quiz' | 'roleplay' | 'drill' | 'all'
  ctxProduct: string
  ctxProspect: string
  ctxObjections: string
  ctxPhrases: string
}

export type CourseWizardDraft = {
  step: CourseWizardDraftStep
  state: CourseWizardDraftState
  customAudienceText: string
  showCustomAudience: boolean
  newHireScopeMode: NewHireScopeMode
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null
}

function isDraftStep(v: unknown): v is CourseWizardDraftStep {
  return typeof v === 'number' && v >= 0 && v <= 4 && Number.isInteger(v)
}

export function loadCourseWizardDraft(): CourseWizardDraft | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(COURSE_WIZARD_DRAFT_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || !isDraftStep(parsed.step) || !isRecord(parsed.state)) return null
    return {
      step: parsed.step,
      state: parsed.state as CourseWizardDraftState,
      customAudienceText: typeof parsed.customAudienceText === 'string' ? parsed.customAudienceText : '',
      showCustomAudience: Boolean(parsed.showCustomAudience),
      newHireScopeMode: parsed.newHireScopeMode === 'custom' ? 'custom' : 'standard',
    }
  } catch {
    return null
  }
}

export function saveCourseWizardDraft(draft: CourseWizardDraft): void {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.setItem(COURSE_WIZARD_DRAFT_KEY, JSON.stringify(draft))
  } catch {
    // Quota or private mode , wizard still works without persistence.
  }
}

export function clearCourseWizardDraft(): void {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.removeItem(COURSE_WIZARD_DRAFT_KEY)
  } catch {
    // ignore
  }
}
